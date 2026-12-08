import { beforeEach, describe, expect, it, vi } from 'vitest';
import { shortCode } from './short';

const saveLink = vi.fn<(db: unknown, query: string) => Promise<string | null>>();
let enabled = true;

vi.mock('$lib/firebase/config', () => ({ accountsEnabled: () => enabled }));
vi.mock('$lib/firebase/client', () => ({ getClientDb: () => ({}) }));
vi.mock('./shortStore', () => ({ saveLink: (db: unknown, q: string) => saveLink(db, q) }));

const ORIGIN = 'https://thentomeet.example';
const QUERY = '?e=AbCdEfGhIjKlMnOpQrSt&d=60&opt=3&tz=America/New_York';
const LONG = `${ORIGIN}/${QUERY}`;

/** A fresh copy each test, so links made in one aren't remembered in the next. */
const load = async () => {
	vi.resetModules();
	return import('./shorten');
};

beforeEach(() => {
	enabled = true;
	saveLink.mockReset();
	saveLink.mockImplementation(async (_, q) => shortCode(q));
});

describe('shortLink', () => {
	it('gives someone who is signed in the short link', async () => {
		const { shortLink } = await load();
		expect(await shortLink(ORIGIN, QUERY, () => true)).toBe(
			`${ORIGIN}/s/${await shortCode(QUERY)}`
		);
		expect(saveLink).toHaveBeenCalledTimes(1);
	});

	it('gives a visitor who is not signed in the long link, and stores nothing', async () => {
		const { shortLink } = await load();
		expect(await shortLink(ORIGIN, QUERY, () => false)).toBe(LONG);
		expect(await shortLink(ORIGIN, QUERY, async () => false)).toBe(LONG);
		expect(saveLink).not.toHaveBeenCalled();
	});

	it('shortens once they sign in, after a long link while signed out', async () => {
		const { shortLink } = await load();
		let signedIn = false;
		expect(await shortLink(ORIGIN, QUERY, () => signedIn)).toBe(LONG);
		signedIn = true;
		expect(await shortLink(ORIGIN, QUERY, () => signedIn)).toMatch(/\/s\/[\w-]{8}$/);
	});

	it('stores a link once however often it is copied', async () => {
		const { shortLink } = await load();
		await shortLink(ORIGIN, QUERY, () => true);
		await shortLink(ORIGIN, QUERY, () => true);
		expect(saveLink).toHaveBeenCalledTimes(1);
	});

	it('settles for the long link when the short one fails or sign-in can’t be told', async () => {
		const { shortLink } = await load();
		saveLink.mockRejectedValue(new Error('offline'));
		expect(await shortLink(ORIGIN, QUERY, () => true)).toBe(LONG);
		expect(
			await shortLink(ORIGIN, QUERY, () => {
				throw new Error('no auth');
			})
		).toBe(LONG);
	});

	it('leaves the link long with no Firebase, or when it can’t be shortened', async () => {
		const { shortLink } = await load();
		expect(await shortLink(ORIGIN, '?next=//elsewhere.example', () => true)).toBe(
			`${ORIGIN}/?next=//elsewhere.example`
		);
		enabled = false;
		expect(await shortLink(ORIGIN, QUERY, () => true)).toBe(LONG);
		expect(saveLink).not.toHaveBeenCalled();
	});

	it('knows a short link’s length without making one', async () => {
		const { shortLink, shortLinkLength } = await load();
		expect(shortLinkLength(ORIGIN)).toBe((await shortLink(ORIGIN, QUERY, () => true)).length);
	});
});
