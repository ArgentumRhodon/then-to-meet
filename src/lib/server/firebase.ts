import type { AppCheckToken } from 'firebase/app-check';
import type { Firestore } from 'firebase/firestore';
import { env } from '$env/dynamic/private';
import { getClientDb, provideServerAppCheck } from '$lib/firebase/client';
import { firebaseConfig } from '$lib/firebase/config';

/*
 * The server's way through App Check.
 *
 * The server reads Firestore as a signed-out visitor, for link previews and short links. Once the
 * Firebase console enforces App Check, a read has to carry proof of where it comes from, and the
 * browser's proof (reCAPTCHA) needs a page the server doesn't have. So the server has a token of
 * its own instead: one made in the console (App Check > Apps > Manage debug tokens) and kept in
 * `FIREBASE_APPCHECK_SERVER_TOKEN`, a private setting on the host, never a PUBLIC_ one. It's
 * swapped for a short-lived App Check token, which then rides along with the server's reads.
 *
 * That token is a secret: whoever has it gets past App Check (though not past firestore.rules,
 * which still decide what any request may do). Unset, the server reads as it always has, which
 * is fine for as long as App Check isn't enforced. Firebase means these tokens for development
 * and CI; this is the one way to do it without a service account.
 */

const EXCHANGE = 'https://firebaseappcheck.googleapis.com/v1';
const TIMEOUT_MS = 5000;
/** After a failed exchange, how long before another is tried: the method has a tight quota. */
export const RETRY_AFTER_MS = 60_000;

/** The site's own address, sent as the referrer in case the API key is limited to it. */
let origin: string | undefined;
export const noteOrigin = (seen: string): void => {
	origin = seen;
};

let failedAt = 0;
/** Forgets a failed exchange, for tests. */
export const resetServerAppCheck = (): void => {
	failedAt = 0;
};

/**
 * Swaps the server's token for an App Check token. Failures are logged without the token and
 * thrown; App Check then sends the read without one, which an enforcing project turns down.
 */
export const exchangeServerToken = async (
	secret: string,
	fetcher: typeof fetch = fetch,
	now: () => number = Date.now
): Promise<AppCheckToken> => {
	if (failedAt && now() - failedAt < RETRY_AFTER_MS) {
		throw new Error('App Check: not trying again yet after a failed exchange');
	}
	try {
		const { apiKey, projectId, appId } = firebaseConfig();
		const response = await fetcher(
			`${EXCHANGE}/projects/${projectId}/apps/${appId}:exchangeDebugToken?key=${apiKey}`,
			{
				method: 'POST',
				headers: {
					'content-type': 'application/json',
					...(origin ? { referer: `${origin}/` } : {})
				},
				body: JSON.stringify({ debugToken: secret }),
				signal: AbortSignal.timeout(TIMEOUT_MS)
			}
		);
		if (!response.ok) throw new Error(`the exchange answered ${response.status}`);
		const body = (await response.json()) as { token?: unknown; ttl?: unknown };
		const seconds = typeof body.ttl === 'string' ? Number(/^([\d.]+)s$/.exec(body.ttl)?.[1]) : NaN;
		if (typeof body.token !== 'string' || !body.token || !(seconds > 0)) {
			throw new Error('the exchange answered with something unexpected');
		}
		failedAt = 0;
		return { token: body.token, expireTimeMillis: now() + seconds * 1000 };
	} catch (e) {
		failedAt = now();
		// Shows up in the host's function logs. Never the token itself.
		console.error(
			`App Check: the server could not get a token (${e instanceof Error ? e.message : 'unknown error'}). ` +
				'Check FIREBASE_APPCHECK_SERVER_TOKEN against the debug tokens in the Firebase console.'
		);
		throw e;
	}
};

let provided = false;

/** Firestore for the server's reads, carrying the server's App Check token when one is set. */
export const serverDb = (): Firestore => {
	if (!provided) {
		provided = true;
		const secret = env.FIREBASE_APPCHECK_SERVER_TOKEN?.trim();
		if (secret) provideServerAppCheck(() => exchangeServerToken(secret));
	}
	return getClientDb();
};
