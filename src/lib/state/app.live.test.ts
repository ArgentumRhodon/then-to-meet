import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { W2MEvent } from '$lib/types';

const NATIVE = 'aB3dE5gH7jK9mN1pQ3sT';

const mocks = vi.hoisted(() => ({
	/** What the listener delivers first (or fails with), standing in for Firestore. */
	snapshot: vi.fn(),
	accounts: {
		enabled: true,
		user: null as { uid: string } | null,
		init: vi.fn(),
		loadEvent: vi.fn(),
		watchEvent: vi.fn(),
		resyncWhen2Meet: vi.fn(),
		saveGroups: vi.fn()
	},
	userData: {
		flush: vi.fn(),
		loadEvent: vi.fn(),
		queueEvent: vi.fn()
	},
	toast: vi.fn()
}));

vi.mock('./accounts.svelte', () => ({ accounts: mocks.accounts }));
vi.mock('./userData', () => ({ userData: mocks.userData, RECENT_MAX: 12 }));
vi.mock('$lib/ui/toast.svelte', () => ({ toast: { show: mocks.toast } }));

import { app } from './app.svelte';
import { groups } from './groups.svelte';
import { recent } from './recent.svelte';

const make = (people: { id: number; name: string }[], free: Record<number, number[]> = {}) =>
	({
		id: NATIVE,
		title: 'Lunch',
		weekly: false,
		slotSeconds: 900,
		slots: [0, 900, 1800].map((time, i) => ({
			time: 1_800_000_000 + time,
			available: people.filter((p) => (free[p.id] ?? []).includes(i)).map((p) => p.id)
		})),
		people,
		noTimes: [],
		fetchedAt: 1,
		source: 'thentomeet'
	}) as W2MEvent;

/** What the event is, both to the listener's first snapshot and to a plain read. */
const serve = (event: W2MEvent) => {
	mocks.snapshot.mockResolvedValue(event);
	mocks.accounts.loadEvent.mockResolvedValue(event);
};
const refuse = (error: Error) => {
	mocks.snapshot.mockRejectedValue(error);
	mocks.accounts.loadEvent.mockRejectedValue(error);
};

const ada = { id: 1, name: 'Ada' };
const bo = { id: 2, name: 'Bo' };

/** The callbacks the app handed to watchEvent, and the stop function it got back. */
let watch: {
	onEvent: (e: W2MEvent) => void;
	onError: (e: Error) => void;
	stop: ReturnType<typeof vi.fn>;
};

const open = async () => {
	await app.load(NATIVE);
	// The listener is started in the background after the load finishes.
	await vi.waitFor(() => expect(mocks.accounts.watchEvent).toHaveBeenCalled());
	await Promise.resolve();
};

beforeEach(() => {
	app.reset();
	for (const fn of [
		mocks.accounts.init,
		mocks.snapshot,
		mocks.accounts.loadEvent,
		mocks.accounts.watchEvent,
		mocks.accounts.resyncWhen2Meet,
		mocks.accounts.saveGroups,
		mocks.userData.flush,
		mocks.userData.loadEvent,
		mocks.userData.queueEvent,
		mocks.toast
	]) {
		fn.mockReset();
	}
	mocks.userData.loadEvent.mockResolvedValue(null);
	mocks.accounts.saveGroups.mockResolvedValue(undefined);
	serve(make([ada], { 1: [0] }));
	mocks.accounts.user = null;
	watch = { onEvent: () => {}, onError: () => {}, stop: vi.fn() };
	mocks.accounts.watchEvent.mockImplementation(async (_id, onEvent, onError) => {
		watch.onEvent = onEvent;
		watch.onError = onError;
		// The first snapshot, or the reason there isn't one, arrives after the listener is set up.
		void mocks.snapshot(_id).then(onEvent, onError);
		return watch.stop;
	});
});

describe('following an event live', () => {
	it('opens a ThenToMeet event by following it, so the first snapshot is the only read', async () => {
		await open();
		expect(mocks.accounts.watchEvent).toHaveBeenCalledWith(
			NATIVE,
			expect.any(Function),
			expect.any(Function)
		);
		expect(mocks.accounts.loadEvent).not.toHaveBeenCalled();
		expect(app.status).toBe('ready');
		expect(app.event!.people).toHaveLength(1);
		expect(app.live).toBe(true);
	});

	it('follows a copy the server handed over, without reading the event itself', async () => {
		const handed = make([ada, bo], { 1: [0], 2: [1] });
		serve(handed);
		await app.load(NATIVE, { event: handed });
		await vi.waitFor(() => expect(mocks.accounts.watchEvent).toHaveBeenCalledTimes(1));
		expect(mocks.accounts.loadEvent).not.toHaveBeenCalled();
		expect(app.event).toBe(handed);
	});

	it('picks up a change that arrives while the saved setup is still loading', async () => {
		let release!: (value: null) => void;
		mocks.userData.loadEvent.mockReturnValue(new Promise((resolve) => (release = resolve)));
		const loading = app.load(NATIVE);
		await vi.waitFor(() => expect(mocks.snapshot).toHaveBeenCalled());
		await Promise.resolve();
		watch.onEvent(make([ada, bo], { 1: [0], 2: [1] }));
		release(null);
		await loading;
		expect(app.event!.people).toHaveLength(2);
	});

	it('reads the plain way when the listener cannot start', async () => {
		mocks.accounts.watchEvent.mockRejectedValue(new Error('no firebase'));
		await app.load(NATIVE);
		expect(mocks.accounts.loadEvent).toHaveBeenCalledTimes(1);
		expect(app.status).toBe('ready');
		expect(app.live).toBe(false);
	});

	it('does not read the event again to refresh while it is live', async () => {
		await open();
		await expect(app.refresh()).resolves.toEqual({ added: [], updated: [] });
		expect(mocks.accounts.loadEvent).not.toHaveBeenCalled();
		watch.onError(new Error('unavailable'));
		await app.refresh();
		expect(mocks.accounts.loadEvent).toHaveBeenCalledTimes(1);
	});

	it('does not open a When2Meet poll as it is: it has to be imported', async () => {
		const fetchMock = vi.fn();
		vi.stubGlobal('fetch', fetchMock);
		await app.load('123-abc');
		expect(app.event).toBeNull();
		expect(app.status).toBe('error');
		expect(app.error).toMatch(/import/i);
		expect(fetchMock).not.toHaveBeenCalled();
		expect(mocks.accounts.watchEvent).not.toHaveBeenCalled();
		vi.unstubAllGlobals();
	});

	it('opens the demo through the server, without following or saving anything to it', async () => {
		const demo = { ...make([ada, bo], { 1: [0], 2: [0] }), id: 'demo', source: undefined };
		const fetchMock = vi.fn(async () => new Response(JSON.stringify(demo)));
		vi.stubGlobal('fetch', fetchMock);
		await app.load('demo');
		expect(fetchMock).toHaveBeenCalledWith('/api/event/demo');
		expect(app.status).toBe('ready');
		expect(mocks.accounts.watchEvent).not.toHaveBeenCalled();
		app.newGroup();
		expect(groups.items).toHaveLength(1);
		app.reset();
		expect(mocks.accounts.saveGroups).not.toHaveBeenCalled();
		vi.unstubAllGlobals();
	});

	it('shows a new response when someone else adds one, and says so', async () => {
		await open();
		watch.onEvent(make([ada, bo], { 1: [0], 2: [1] }));
		expect(app.event!.people).toHaveLength(2);
		expect(app.changes.added).toEqual([2]);
		expect(mocks.toast).toHaveBeenCalledWith('1 new response');
	});

	it('says so when someone changes their times', async () => {
		await open();
		watch.onEvent(make([ada], { 1: [0, 1] }));
		expect(app.changes.updated).toEqual([1]);
		expect(mocks.toast).toHaveBeenCalledWith('1 updated');
	});

	it('does not announce this browser’s own change back to it', async () => {
		await open();
		app.noteOwn(2);
		watch.onEvent(make([ada, bo], { 1: [0], 2: [1] }));
		expect(app.event!.people).toHaveLength(2);
		expect(app.changes.added).toEqual([]);
		expect(mocks.toast).not.toHaveBeenCalled();
	});

	it('leaves everything alone for a snapshot that changes nothing', async () => {
		await open();
		const before = app.event;
		watch.onEvent({ ...make([ada], { 1: [0] }), fetchedAt: 999 });
		expect(app.event).toBe(before);
		expect(mocks.toast).not.toHaveBeenCalled();
	});

	it('stops following when another event opens, and when the event closes', async () => {
		await open();
		await app.load(NATIVE);
		expect(watch.stop).toHaveBeenCalledTimes(1);
		await vi.waitFor(() => expect(mocks.accounts.watchEvent).toHaveBeenCalledTimes(2));
		app.reset();
		expect(watch.stop).toHaveBeenCalledTimes(2);
		expect(app.live).toBe(false);
	});

	it('ignores a late change for an event that is no longer open', async () => {
		await open();
		const stale = watch.onEvent;
		app.reset();
		stale(make([ada, bo], { 1: [0], 2: [1] }));
		expect(app.event).toBeNull();
	});

	it('falls back to polling quietly if the connection drops', async () => {
		await open();
		watch.onEvent(make([ada], { 1: [0] }));
		expect(app.live).toBe(true);
		watch.onError(new Error('unavailable'));
		expect(app.live).toBe(false);
		expect(app.error).toBeNull();
	});

	it('says so if the event is deleted while it is open', async () => {
		await open();
		const gone = new Error('No ThenToMeet event found at that link.');
		gone.name = 'NativeEventNotFound';
		watch.onError(gone);
		expect(app.live).toBe(false);
		expect(app.error).toBe('This event was deleted.');
		expect(app.event).not.toBeNull();
		// Nothing is left to open, so it leaves the recent list too.
		expect(mocks.userData.queueEvent).toHaveBeenCalledWith(NATIVE, { openedAt: 0 });
	});

	it('takes a deleted event off the recent list when its link is opened', async () => {
		await open();
		expect(recent.items.some((e) => e.id === NATIVE)).toBe(true);
		const gone = new Error('No ThenToMeet event found at that link.');
		gone.name = 'NativeEventNotFound';
		refuse(gone);
		await app.load(NATIVE);
		expect(app.error).toBe('No ThenToMeet event found at that link.');
		expect(recent.items.some((e) => e.id === NATIVE)).toBe(false);
	});

	it('keeps a recent event when it just could not be loaded', async () => {
		await open();
		refuse(new Error('Check your connection.'));
		await app.load(NATIVE);
		expect(recent.items.some((e) => e.id === NATIVE)).toBe(true);
	});

	it('keeps working if starting the listener fails', async () => {
		mocks.accounts.watchEvent.mockRejectedValue(new Error('no firebase'));
		await app.load(NATIVE);
		await Promise.resolve();
		expect(app.status).toBe('ready');
		expect(app.live).toBe(false);
	});
});

describe('the event’s groups', () => {
	const leads = { id: 'g1', name: 'Leads', members: [1], roles: {} };
	const both = () => make([ada, bo], { 1: [0], 2: [1] });

	it('opens with the groups the event holds, whoever is looking', async () => {
		serve({ ...both(), groups: [leads] });
		await open();
		expect(groups.items).toEqual([leads]);
		expect(app.groupId).toBeNull();
	});

	it('shows a group someone else just made, without announcing it as a response', async () => {
		serve(both());
		await open();
		watch.onEvent({ ...both(), groups: [leads] });
		expect(groups.items).toEqual([leads]);
		expect(mocks.toast).not.toHaveBeenCalled();
		watch.onEvent(both());
		expect(groups.items).toEqual([]);
	});

	it('saves a new group to the event, signed out included', async () => {
		serve(both());
		await open();
		app.newGroup();
		const made = groups.items[0];
		expect(made).toMatchObject({ name: 'Group 1', members: [] });
		// Leaving the event sends what was still waiting.
		app.reset();
		expect(mocks.accounts.saveGroups).toHaveBeenCalledWith(NATIVE, [made]);
		expect(mocks.userData.queueEvent).not.toHaveBeenCalledWith(
			NATIVE,
			expect.objectContaining({ groups: expect.anything() })
		);
	});

	it('opens a link to one of the event’s groups as that group', async () => {
		serve({ ...both(), groups: [leads] });
		// The link names who's in, as a short link to a small group does.
		await app.load(NATIVE, { roles: {}, members: [1], group: 'leads' });
		expect(app.groupId).toBe('g1');
		expect(app.sharedGroup).toBeNull();
		expect(app.roles).toEqual({});
		expect(app.effectiveRoleOf(2)).toBe('skip');
	});

	it('keeps a link’s group as a label when the event has no such group, or it has changed', async () => {
		serve({ ...both(), groups: [leads] });
		await app.load(NATIVE, { roles: { 1: 'skip' }, group: 'Leads' });
		expect(app.groupId).toBeNull();
		expect(app.sharedGroup).toBe('Leads');
		expect(app.roles).toEqual({ 1: 'skip' });
	});
});

describe('updating an import from When2Meet', () => {
	const IMPORTED = { ...make([ada], { 1: [0] }), importedFrom: '123-abc' };
	const report = { added: 1, updated: 1, kept: 0, slotsAdded: 0, touched: [1, 2] };

	it('fetches the poll fresh, hands it over, and does not announce its own changes', async () => {
		serve(IMPORTED);
		const poll = { ...make([ada, bo]), id: '123-abc', source: undefined };
		const fetchMock = vi.fn(async () => new Response(JSON.stringify(poll)));
		vi.stubGlobal('fetch', fetchMock);
		mocks.accounts.resyncWhen2Meet.mockResolvedValue(report);
		await open();

		await expect(app.resyncImport()).resolves.toEqual(report);
		expect(fetchMock).toHaveBeenCalledWith('/api/event/123-abc?fresh=1');
		expect(mocks.accounts.resyncWhen2Meet).toHaveBeenCalledWith(NATIVE, poll);

		// The live update that follows shows the changes without a toast of its own.
		watch.onEvent(make([ada, bo], { 1: [0], 2: [1] }));
		expect(app.event!.people).toHaveLength(2);
		expect(mocks.toast).not.toHaveBeenCalled();
		vi.unstubAllGlobals();
	});

	it('fails for an event that was not imported', async () => {
		await open();
		await expect(app.resyncImport()).rejects.toThrow(/imported/);
		expect(mocks.accounts.resyncWhen2Meet).not.toHaveBeenCalled();
	});

	it('passes on the poll’s error when it can’t be fetched', async () => {
		serve(IMPORTED);
		vi.stubGlobal(
			'fetch',
			vi.fn(async () => new Response(JSON.stringify({ message: 'No such poll.' }), { status: 404 }))
		);
		await open();
		await expect(app.resyncImport()).rejects.toThrow('No such poll.');
		expect(mocks.accounts.resyncWhen2Meet).not.toHaveBeenCalled();
		vi.unstubAllGlobals();
	});
});
