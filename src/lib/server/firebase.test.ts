import * as firebaseApp from 'firebase/app';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const privateEnv = vi.hoisted(() => ({}) as Record<string, string | undefined>);
vi.mock('$env/dynamic/private', () => ({ env: privateEnv }));
vi.mock('$lib/firebase/config', () => ({
	firebaseConfig: () => ({ apiKey: 'key-1', projectId: 'proj-1', appId: '1:2:web:3' }),
	appCheckSettings: () => null,
	useEmulators: () => false
}));

import {
	exchangeServerToken,
	noteOrigin,
	resetServerAppCheck,
	RETRY_AFTER_MS,
	serverDb
} from './firebase';

const SECRET = 'server-token-1234';
const answer = (body: unknown, status = 200) =>
	vi.fn(async () => new Response(JSON.stringify(body), { status })) as unknown as typeof fetch;
const called = (fetcher: typeof fetch) =>
	(fetcher as unknown as ReturnType<typeof vi.fn>).mock.calls as [string, RequestInit][];

let logged: ReturnType<typeof vi.spyOn>;
beforeEach(() => {
	resetServerAppCheck();
	logged = vi.spyOn(console, 'error').mockImplementation(() => {});
});
afterEach(() => logged.mockRestore());

describe('exchangeServerToken', () => {
	it('swaps the server’s token for an App Check token, as this site', async () => {
		noteOrigin('https://thentomeet.example');
		const fetcher = answer({ token: 'app-check-jwt', ttl: '3600s' });
		const token = await exchangeServerToken(SECRET, fetcher, () => 1_000);
		expect(token).toEqual({ token: 'app-check-jwt', expireTimeMillis: 1_000 + 3_600_000 });

		const [[url, init]] = called(fetcher);
		expect(url).toBe(
			'https://firebaseappcheck.googleapis.com/v1/projects/proj-1/apps/1:2:web:3:exchangeDebugToken?key=key-1'
		);
		expect(init.method).toBe('POST');
		expect(JSON.parse(init.body as string)).toEqual({ debugToken: SECRET });
		expect(init.headers).toMatchObject({ referer: 'https://thentomeet.example/' });
	});

	it('fails without ever logging the token', async () => {
		for (const fetcher of [
			answer({ error: { message: `bad ${SECRET}` } }, 403),
			answer({ token: '', ttl: '3600s' }),
			answer({ token: 'jwt', ttl: 'soon' }),
			vi.fn(async () => {
				throw new Error('offline');
			}) as unknown as typeof fetch
		]) {
			resetServerAppCheck();
			await expect(exchangeServerToken(SECRET, fetcher)).rejects.toThrow();
		}
		expect(logged).toHaveBeenCalledTimes(4);
		for (const [message] of logged.mock.calls) expect(String(message)).not.toContain(SECRET);
	});

	it('waits before trying again after a failure, then does', async () => {
		let now = 5_000;
		const refused = answer({}, 429);
		await expect(exchangeServerToken(SECRET, refused, () => now)).rejects.toThrow(/429/);

		const fine = answer({ token: 'jwt', ttl: '1800s' });
		now += RETRY_AFTER_MS - 1;
		await expect(exchangeServerToken(SECRET, fine, () => now)).rejects.toThrow(/not trying again/);
		expect(called(fine)).toHaveLength(0);

		now += 1;
		await expect(exchangeServerToken(SECRET, fine, () => now)).resolves.toMatchObject({
			token: 'jwt'
		});
	});
});

describe('serverDb', () => {
	it('gives Firestore the server’s token to send, with no browser involved', async () => {
		privateEnv.FIREBASE_APPCHECK_SERVER_TOKEN = ` ${SECRET} `;
		const real = globalThis.fetch;
		const fetcher = answer({ token: 'app-check-jwt', ttl: '3600s' });
		globalThis.fetch = fetcher;
		try {
			serverDb();
			// What Firestore itself asks for a token to put on its requests. The SDK's own way to
			// reach it isn't in its public types.
			const { _getProvider, getApp } = firebaseApp as unknown as {
				getApp: () => unknown;
				_getProvider: (
					app: unknown,
					name: string
				) => { getImmediate: () => { getToken: () => Promise<{ token: string }> } };
			};
			const appCheck = _getProvider(getApp(), 'app-check-internal').getImmediate();
			expect(await appCheck.getToken()).toEqual({ token: 'app-check-jwt' });
			expect(JSON.parse(called(fetcher)[0][1].body as string)).toEqual({ debugToken: SECRET });
			// Kept until it runs out, not fetched for every read.
			await appCheck.getToken();
			expect(called(fetcher)).toHaveLength(1);
		} finally {
			globalThis.fetch = real;
		}
	});
});
