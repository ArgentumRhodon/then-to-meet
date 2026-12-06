import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { EventSummary } from '$lib/events/model';

const mocks = vi.hoisted(() => ({
	accounts: {
		events: vi.fn(),
		peekEvents: vi.fn(),
		user: null as { uid: string } | null
	},
	userData: { loadRecent: vi.fn(), queueEvent: vi.fn() }
}));

vi.mock('./accounts.svelte', () => ({ accounts: mocks.accounts }));
vi.mock('./userData', () => ({ userData: mocks.userData, RECENT_MAX: 12 }));

import { dashboard } from './dashboard.svelte';
import { recent } from './recent.svelte';

/** ThenToMeet event IDs: 20 letters and digits. */
const KEPT = 'kept0000000000000000';
const DELETED = 'deleted0000000000000';

const summary = (id: string): EventSummary => ({
	id,
	title: id,
	weekly: false,
	start: 0,
	end: 900,
	responseCount: 2,
	updatedAt: 1,
	role: 'owner'
});

beforeEach(() => {
	recent.clear();
	mocks.accounts.user = { uid: 'u-ana' };
	mocks.accounts.events.mockReset();
	mocks.accounts.peekEvents.mockReset();
	mocks.accounts.peekEvents.mockResolvedValue({ found: [], missing: [] });
});

describe('the account’s events on the home page', () => {
	it('leaves out one deleted since they were read, without reading them again', async () => {
		mocks.accounts.events.mockResolvedValue([summary(KEPT), summary(DELETED)]);
		await dashboard.refresh();
		expect(dashboard.yours.map((e) => e.id)).toEqual([KEPT, DELETED]);

		// Deleted from its own page, then back to the home page moments later.
		recent.drop(DELETED);
		await dashboard.refresh();
		expect(dashboard.yours.map((e) => e.id)).toEqual([KEPT]);
		expect(mocks.accounts.events).toHaveBeenCalledTimes(1);
	});

	it('keeps one that was only taken off the recent list', async () => {
		mocks.accounts.user = { uid: 'u-ben' };
		mocks.accounts.events.mockResolvedValue([summary(KEPT)]);
		await dashboard.refresh();
		recent.forget(KEPT);
		expect(dashboard.yours.map((e) => e.id)).toEqual([KEPT]);
	});
});
