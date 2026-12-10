import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const ORIGIN = 'https://thentomeet.example';
const LONG = `${ORIGIN}/?e=AbCdEfGhIjKlMnOpQrSt&d=60&at=1`;
const SHORT = `${ORIGIN}/s/Ab3dE9xQ`;
const PICKS = [{ start: 1, end: 2 }];

const state = { signedIn: false, offer: true, signInWorks: true, clipboardWorks: true };
const copied: string[] = [];

vi.mock('$lib/state/app.svelte', () => ({
	app: {
		selection: [],
		shortShareLink: async () => (state.signedIn ? SHORT : LONG),
		shorterLinkOffer: () => (state.offer && !state.signedIn ? { short: 35, long: 60 } : null)
	}
}));
vi.mock('$lib/state/accounts.svelte', () => ({
	accounts: {
		signIn: async () => {
			if (state.signInWorks) state.signedIn = true;
			return state.signInWorks;
		}
	}
}));

/** A fresh visit each test: the offer is made once a visit. */
const load = async () => {
	vi.resetModules();
	const [{ copyShareLink }, { toast }] = await Promise.all([
		import('./copyShareLink'),
		import('./toast.svelte')
	]);
	return { copyShareLink, toast };
};

beforeEach(() => {
	Object.assign(state, { signedIn: false, offer: true, signInWorks: true, clipboardWorks: true });
	copied.length = 0;
	vi.stubGlobal('navigator', {
		clipboard: {
			writeText: async (text: string) => {
				if (!state.clipboardWorks) throw new Error('blocked');
				copied.push(text);
			}
		}
	});
});
afterEach(() => vi.unstubAllGlobals());

describe('copyShareLink', () => {
	it('copies the long link signed out, with a button to sign in for the short one', async () => {
		const { copyShareLink, toast } = await load();
		await copyShareLink(ORIGIN, 'Link to this time copied', PICKS);
		expect(copied).toEqual([LONG]);
		expect(toast.message).toBe('Link copied');
		expect(toast.action?.label).toBe('Sign in to shorten');
		toast.hide();
	});

	it('offers it once a visit', async () => {
		const { copyShareLink, toast } = await load();
		await copyShareLink(ORIGIN, 'Link to this time copied', PICKS);
		await copyShareLink(ORIGIN, 'Link to this time copied', PICKS);
		expect(copied).toEqual([LONG, LONG]);
		expect(toast.message).toBe('Link to this time copied');
		expect(toast.action).toBeNull();
		toast.hide();
	});

	it('still offers it after a copy the browser refused', async () => {
		const { copyShareLink, toast } = await load();
		state.clipboardWorks = false;
		await copyShareLink(ORIGIN, 'Link to this time copied', PICKS);
		expect(toast.error).toBe(true);
		state.clipboardWorks = true;
		await copyShareLink(ORIGIN, 'Link to this time copied', PICKS);
		expect(toast.action?.label).toBe('Sign in to shorten');
		toast.hide();
	});

	it('copies the short link and offers nothing to someone signed in', async () => {
		state.signedIn = true;
		const { copyShareLink, toast } = await load();
		await copyShareLink(ORIGIN, 'Link to this time copied', PICKS);
		expect(copied).toEqual([SHORT]);
		expect(toast.action).toBeNull();
		toast.hide();
	});

	it('offers nothing where signing in would not shorten the link', async () => {
		state.offer = false;
		const { copyShareLink, toast } = await load();
		await copyShareLink(ORIGIN, 'Link to this time copied', PICKS);
		expect(toast.action).toBeNull();
		toast.hide();
	});

	it('swaps in the short link once they sign in from the toast', async () => {
		const { copyShareLink, toast } = await load();
		await copyShareLink(ORIGIN, 'Link to this time copied', PICKS);
		toast.action!.run();
		await vi.waitFor(() => expect(toast.message).toBe('Short link copied'));
		expect(copied).toEqual([LONG, SHORT]);
		toast.hide();
	});

	it('asks for another copy when the browser refuses one after sign-in', async () => {
		const { copyShareLink, toast } = await load();
		await copyShareLink(ORIGIN, 'Link to this time copied', PICKS);
		state.clipboardWorks = false;
		toast.action!.run();
		await vi.waitFor(() =>
			expect(toast.message).toBe('Signed in. Copy the link again for the short one.')
		);
		expect(copied).toEqual([LONG]);
		toast.hide();
	});

	it('leaves things as they were when sign-in is cancelled', async () => {
		state.signInWorks = false;
		const { copyShareLink, toast } = await load();
		await copyShareLink(ORIGIN, 'Link to this time copied', PICKS);
		toast.action!.run();
		await new Promise((r) => setTimeout(r, 10));
		expect(copied).toEqual([LONG]);
		toast.hide();
	});
});
