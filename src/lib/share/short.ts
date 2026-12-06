/*
 * Short links. `/s/<code>` stands for a share link's whole query string, which Firestore keeps
 * under the code (see ./shortStore.ts, and the `links` rules in firestore.rules).
 *
 * The code is the start of the query's SHA-256, so the query decides its own code. That makes a
 * code good for one query only: nobody can point one somewhere else, and sharing the same setup
 * twice finds the link already there instead of storing another.
 */

/** Characters in a code: 48 bits of the hash, as URL-safe base64. */
export const CODE_LENGTH = 8;
/** The longest query a short link holds. Past this, the link is shared as it is. */
export const MAX_QUERY = 4000;

const CODE = /^[A-Za-z0-9_-]{8}$/;
/**
 * What `shareSearch` writes, and nothing else: an event, then short lowercase keys with values in
 * the characters a query string keeps. firestore.rules holds the same pattern.
 */
const QUERY = /^\?e=[A-Za-z0-9-]{1,40}(&[a-z]{1,4}=[A-Za-z0-9*._+%,/-]*)*$/;

export const isShortCode = (value: string): boolean => CODE.test(value);

/** Whether a query string is one a short link can stand for. */
export const canShorten = (query: string): boolean =>
	query.length <= MAX_QUERY && QUERY.test(query);

/** The code a query string is kept under. */
export const shortCode = async (query: string): Promise<string> => {
	const hash = new Uint8Array(
		await crypto.subtle.digest('SHA-256', new TextEncoder().encode(query))
	);
	return btoa(String.fromCharCode(...hash))
		.replaceAll('+', '-')
		.replaceAll('/', '_')
		.slice(0, CODE_LENGTH);
};

export const shortPath = (code: string): string => `/s/${code}`;
