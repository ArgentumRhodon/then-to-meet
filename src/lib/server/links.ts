import { accountsEnabled } from '$lib/firebase/config';
import { getClientDb } from '$lib/firebase/client';
import { isShortCode } from '$lib/share/short';
import { readLink } from '$lib/share/shortStore';

/** Longest to wait on Firestore, which otherwise retries for the better part of a minute. */
const TIMEOUT_MS = 10_000;
const MAX_CACHED = 500;
/**
 * Links already read. A link never changes, so one that was found is kept for as long as there's
 * room: a shared link is opened by an unfurler and then by everyone it was sent to.
 */
const cache = new Map<string, string>();

/** Forgets what was read, for tests. */
export const clearLinkCache = () => cache.clear();

/** Thrown when Firestore couldn't be asked, as opposed to answering that there's no such link. */
export class LinkLookupError extends Error {}

/**
 * The query string a short link's code stands for, or null when there's no such link. The server
 * reads Firestore as a signed-out visitor, which the rules allow for anyone with the code.
 */
export const lookUpLink = async (code: string): Promise<string | null> => {
	if (!isShortCode(code) || !accountsEnabled()) return null;
	const hit = cache.get(code);
	if (hit) return hit;

	let timer: ReturnType<typeof setTimeout> | undefined;
	const deadline = new Promise<never>((_, reject) => {
		timer = setTimeout(() => reject(new LinkLookupError('Timed out')), TIMEOUT_MS);
	});
	const read = readLink(getClientDb(), code).catch((e) => {
		throw new LinkLookupError(e instanceof Error ? e.message : String(e));
	});
	// The abandoned read may still fail later; that's expected, not worth an unhandled rejection.
	read.catch(() => {});
	const query = await Promise.race([read, deadline]).finally(() => clearTimeout(timer));
	if (query) {
		cache.set(code, query);
		while (cache.size > MAX_CACHED) cache.delete(cache.keys().next().value!);
	}
	return query;
};
