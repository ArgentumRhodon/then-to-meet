import { accountsEnabled } from '$lib/firebase/config';
import { canShorten, CODE_LENGTH, shortPath } from './short';

/** Longest a copy waits for a short link before it settles for the long one. */
const WAIT_MS = 2500;

/** The codes of links made this visit, by query string, so each is only stored once. */
const made = new Map<string, Promise<string | null>>();

// Firebase and Firestore are loaded on first use, so they stay out of the main bundle.
const store = async (query: string): Promise<string | null> => {
	const [client, links] = await Promise.all([
		import('$lib/firebase/client'),
		import('./shortStore')
	]);
	return links.saveLink(client.getClientDb(), query);
};

const codeFor = (query: string): Promise<string | null> => {
	let code = made.get(query);
	if (!code) {
		code = store(query).catch(() => null);
		made.set(query, code);
		// One that didn't work isn't kept, so the next copy tries again.
		const attempt = code;
		void attempt.then((result) => {
			if (result === null && made.get(query) === attempt) made.delete(query);
		});
	}
	return code;
};

/** How long the short form of a link is, without making one: every code is the same length. */
export const shortLinkLength = (origin: string): number =>
	origin.length + shortPath('x'.repeat(CODE_LENGTH)).length;

/**
 * The short form of a share link, `origin/s/<code>` for `origin/?<query>`. Short links are for
 * people who are signed in (firestore.rules refuse one from anyone else); `signedIn` says whether
 * this visitor is, once that's known. Whenever there's no short one to give (signed out, no
 * Firebase, a link too long to keep, Firestore unreachable or slow), it's the long link, which
 * always works on its own.
 */
export const shortLink = async (
	origin: string,
	query: string,
	signedIn: () => boolean | Promise<boolean>
): Promise<string> => {
	const long = `${origin}/${query}`;
	if (!accountsEnabled() || !canShorten(query)) return long;
	let timer: ReturnType<typeof setTimeout> | undefined;
	const waited = new Promise<null>((resolve) => {
		timer = setTimeout(() => resolve(null), WAIT_MS);
	});
	const wanted = Promise.resolve()
		.then(signedIn)
		.then((yes) => (yes ? codeFor(query) : null))
		.catch(() => null);
	const code = await Promise.race([wanted, waited]).finally(() => clearTimeout(timer));
	return code ? `${origin}${shortPath(code)}` : long;
};
