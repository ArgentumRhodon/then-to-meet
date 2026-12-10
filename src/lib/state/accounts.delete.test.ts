import { beforeEach, describe, expect, it, vi } from 'vitest';

const steps: string[] = [];
const fail = vi.hoisted(() => ({ reauth: null as string | null, data: false, auth: false }));
const current = { uid: 'u1', displayName: 'Ada', email: 'ada@thentomeet.example', photoURL: null };

vi.mock('$app/environment', () => ({ browser: true, dev: false }));
vi.mock('$lib/firebase/config', () => ({ accountsEnabled: () => true }));
vi.mock('$lib/ui/toast.svelte', () => ({ toast: { fail: vi.fn(), show: vi.fn() } }));
vi.mock('firebase/auth', () => ({
	GoogleAuthProvider: class {},
	onAuthStateChanged: (_: unknown, tell: (u: typeof current) => void) => tell(current),
	reauthenticateWithPopup: async () => {
		steps.push('reauth');
		if (fail.reauth) throw Object.assign(new Error('x'), { code: fail.reauth });
	},
	deleteUser: async () => {
		steps.push('deleteUser');
		if (fail.auth) throw new Error('x');
	}
}));
vi.mock('$lib/firebase/client', () => ({
	getClientAuth: () => ({ currentUser: current }),
	getClientDb: () => ({})
}));
vi.mock('$lib/events/account', () => ({
	deleteAccountData: async () => {
		steps.push('data');
		if (fail.data) throw new Error('x');
		return { events: 2, left: 1, kept: 0 };
	}
}));

/** A fresh, signed-in account state each test. */
const signedIn = async () => {
	vi.resetModules();
	const { accounts } = await import('./accounts.svelte');
	await accounts.init();
	expect(accounts.user?.uid).toBe('u1');
	return accounts;
};

beforeEach(() => {
	steps.length = 0;
	Object.assign(fail, { reauth: null, data: false, auth: false });
});

describe('accounts.deleteAccount', () => {
	it('confirms who it is, then deletes the data, then the sign-in', async () => {
		const accounts = await signedIn();
		expect(await accounts.deleteAccount()).toEqual({ events: 2, left: 1, kept: 0 });
		expect(steps).toEqual(['reauth', 'data', 'deleteUser']);
		expect(accounts.user).toBeNull();
		expect(accounts.busy).toBe(false);
		expect(accounts.closing).toBe(false);
	});

	it('deletes nothing when Google’s window is closed', async () => {
		const accounts = await signedIn();
		fail.reauth = 'auth/popup-closed-by-user';
		expect(await accounts.deleteAccount()).toBeNull();
		expect(steps).toEqual(['reauth']);
		expect(accounts.user?.uid).toBe('u1');
	});

	it.each([
		['auth/user-mismatch', /different Google account/],
		['auth/popup-blocked', /blocked Google’s window/],
		['auth/network-request-failed', /Couldn’t confirm it’s you/]
	])('deletes nothing and says why on %s', async (code, message) => {
		const accounts = await signedIn();
		fail.reauth = code;
		await expect(accounts.deleteAccount()).rejects.toThrow(message);
		expect(steps).toEqual(['reauth']);
		expect(accounts.user?.uid).toBe('u1');
		expect(accounts.busy).toBe(false);
	});

	it('keeps the sign-in when the data couldn’t all be deleted, so it can be tried again', async () => {
		const accounts = await signedIn();
		fail.data = true;
		await expect(accounts.deleteAccount()).rejects.toThrow(/carries on from where it stopped/);
		expect(steps).toEqual(['reauth', 'data']);
		expect(accounts.user?.uid).toBe('u1');
		expect(accounts.closing).toBe(false);
	});

	it('says so when only the sign-in is left', async () => {
		const accounts = await signedIn();
		fail.auth = true;
		await expect(accounts.deleteAccount()).rejects.toThrow(/sign-in couldn’t be/);
		expect(steps).toEqual(['reauth', 'data', 'deleteUser']);
	});

	it('does nothing signed out', async () => {
		vi.resetModules();
		const { accounts } = await import('./accounts.svelte');
		expect(await accounts.deleteAccount()).toBeNull();
		expect(steps).toEqual([]);
	});
});
