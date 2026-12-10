import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { MAX_GROUPS } from '$lib/events/groups';
import type { PeopleGroup } from '$lib/types';

const mocks = vi.hoisted(() => ({
	saveGroups: vi.fn(),
	toast: { show: vi.fn(), fail: vi.fn() }
}));

vi.mock('./accounts.svelte', () => ({ accounts: { saveGroups: mocks.saveGroups } }));
vi.mock('$lib/ui/toast.svelte', () => ({ toast: mocks.toast }));

import { groups, membersIn } from './groups.svelte';

const people = [
	{ id: 1, name: 'Alex' },
	{ id: 2, name: 'Sam' },
	{ id: 3, name: 'Mei' }
];

const group = (name: string, members: number[] = []): PeopleGroup => ({
	id: name.toLowerCase(),
	name,
	members,
	roles: {}
});
const names = () => groups.items.map((g) => g.name);
/** What the last write sent, by name. */
const sent = () => (mocks.saveGroups.mock.lastCall![1] as PeopleGroup[]).map((g) => g.name);

beforeEach(() => {
	groups.load(null);
	mocks.saveGroups.mockReset();
	mocks.saveGroups.mockResolvedValue(undefined);
	mocks.toast.fail.mockReset();
});

describe('groups', () => {
	beforeEach(() => groups.load('event-a'));

	it('creates groups and finds their members by ID', () => {
		const leads = groups.create('  Leads ', [3, 1, 1]);
		expect(leads.name).toBe('Leads');
		expect(membersIn(leads, people).map((p) => p.name)).toEqual(['Alex', 'Mei']);
	});

	it('adds to an existing group instead of duplicating a name', () => {
		groups.create('Leads', [1]);
		groups.create('leads', [2]);
		expect(groups.items).toHaveLength(1);
		expect(groups.items[0].members).toEqual([1, 2]);
		expect(groups.hasName('LEADS')).toBe(true);
	});

	it('edits and removes members', () => {
		const { id } = groups.create('Design', [1, 2]);
		groups.addMembers(id, [3]);
		groups.removeMembers(id, [1]);
		expect(groups.get(id)!.members).toEqual([2, 3]);
		groups.setMembers(id, [1]);
		groups.rename(id, 'Design team');
		expect(groups.get(id)).toMatchObject({ name: 'Design team', members: [1] });
		groups.remove(id);
		expect(groups.items).toEqual([]);
	});

	it('keeps roles per group, only for members', () => {
		const leads = groups.create('Leads', [1, 2]);
		const design = groups.create('Design', [2, 3]);
		expect(leads.roles).toEqual({});
		groups.setRoles(leads.id, { 1: 'optional', 2: 'skip', 3: 'optional' });
		expect(groups.get(leads.id)!.roles).toEqual({ 1: 'optional', 2: 'skip' });
		expect(groups.get(design.id)!.roles).toEqual({});
		groups.removeMembers(leads.id, [2]);
		groups.addMembers(leads.id, [2]);
		expect(groups.get(leads.id)!.roles).toEqual({ 1: 'optional' });
	});

	it('puts a deleted group back where it was', () => {
		groups.create('A', [1]);
		const { id } = groups.create('B', [2]);
		groups.create('C', [3]);
		const undo = groups.remove(id);
		expect(names()).toEqual(['A', 'C']);
		undo();
		undo();
		expect(names()).toEqual(['A', 'B', 'C']);
	});

	it('suggests a placeholder name that isn’t taken', () => {
		expect(groups.nextName()).toBe('Group 1');
		groups.create('Group 2', [1]);
		expect(groups.nextName()).toBe('Group 3');
	});

	it('keeps each event’s groups separate', () => {
		groups.create('Leads', [1]);
		groups.load('event-b');
		expect(groups.items).toEqual([]);
		groups.load(null);
		expect(groups.items).toEqual([]);
	});

	it('writes nothing for an event that isn’t stored, like the demo', async () => {
		vi.useFakeTimers();
		groups.create('Leads', [1]);
		// Nor does a refresh of such an event take its groups away.
		groups.sync([]);
		await vi.runAllTimersAsync();
		vi.useRealTimers();
		expect(names()).toEqual(['Leads']);
		expect(mocks.saveGroups).not.toHaveBeenCalled();
	});
});

describe('groups saved to the event', () => {
	beforeEach(() => vi.useFakeTimers());
	afterEach(() => vi.useRealTimers());

	const open = (stored: PeopleGroup[] = []) => groups.load('event-a', stored, { shared: true });

	it('opens with the groups the event holds', () => {
		open([group('Leads', [1])]);
		expect(names()).toEqual(['Leads']);
		expect(mocks.saveGroups).not.toHaveBeenCalled();
	});

	it('writes changes together, a moment after the last one', async () => {
		open();
		const { id } = groups.create('Group 1', [1]);
		groups.rename(id, 'L');
		groups.rename(id, 'Leads');
		groups.addMembers(id, [2]);
		expect(mocks.saveGroups).not.toHaveBeenCalled();
		await vi.runAllTimersAsync();
		expect(mocks.saveGroups).toHaveBeenCalledTimes(1);
		expect(mocks.saveGroups).toHaveBeenCalledWith('event-a', [
			{ id, name: 'Leads', members: [1, 2], roles: {} }
		]);
	});

	it('takes the event’s groups as they change', () => {
		open([group('Leads')]);
		groups.sync([group('Leads', [1, 2]), group('Design')]);
		expect(groups.items).toEqual([group('Leads', [1, 2]), group('Design')]);
		groups.sync(undefined);
		expect(groups.items).toEqual([]);
	});

	it('keeps someone else’s new group that arrives while a change of its own waits', async () => {
		open([group('A')]);
		groups.create('Mine', [1]);
		groups.sync([group('A'), group('Theirs')]);
		expect(names()).toEqual(['A', 'Theirs', 'Mine']);
		await vi.runAllTimersAsync();
		expect(sent()).toEqual(['A', 'Theirs', 'Mine']);
	});

	it('keeps a change of its own over an older copy of the same group', async () => {
		open([group('A'), group('B')]);
		groups.rename('a', 'A2');
		groups.remove('b');
		groups.sync([group('A', [3]), group('B')]);
		expect(names()).toEqual(['A2']);
		await vi.runAllTimersAsync();
		expect(sent()).toEqual(['A2']);
	});

	it('leaves the screen alone when its own write comes back', async () => {
		open();
		groups.create('Leads', [1]);
		await vi.runAllTimersAsync();
		const before = groups.items;
		groups.sync(mocks.saveGroups.mock.lastCall![1]);
		expect(groups.items).toBe(before);
	});

	it('puts a deleted group back where it was, before and after the deletion is saved', async () => {
		open([group('A'), group('B'), group('C')]);
		const early = groups.remove('b');
		early();
		expect(names()).toEqual(['A', 'B', 'C']);

		const late = groups.remove('b');
		await vi.runAllTimersAsync();
		expect(sent()).toEqual(['A', 'C']);
		groups.sync([group('A'), group('C')]);
		late();
		groups.rename('b', 'B2');
		expect(names()).toEqual(['A', 'B2', 'C']);
		await vi.runAllTimersAsync();
		expect(sent()).toEqual(['A', 'B2', 'C']);
	});

	it('forgets a group that was made and deleted before it was ever saved', async () => {
		open([group('A')]);
		const { id } = groups.create('Oops', []);
		groups.remove(id);
		await vi.runAllTimersAsync();
		expect(mocks.saveGroups).not.toHaveBeenCalled();
	});

	it('sends what is waiting before another event opens', () => {
		open();
		groups.create('Leads', [1]);
		groups.load('event-b', [], { shared: true });
		expect(mocks.saveGroups).toHaveBeenCalledTimes(1);
		expect(mocks.saveGroups.mock.lastCall![0]).toBe('event-a');
		expect(groups.items).toEqual([]);
	});

	it('says so, once, when a save does not go through', async () => {
		mocks.saveGroups.mockRejectedValue(new Error('offline'));
		const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
		open();
		groups.create('A', []);
		await vi.runAllTimersAsync();
		groups.create('B', []);
		await vi.runAllTimersAsync();
		expect(mocks.toast.fail).toHaveBeenCalledTimes(1);
		warn.mockRestore();
	});

	it('is full once the event holds as many groups as it can', () => {
		open(Array.from({ length: MAX_GROUPS - 1 }, (_, i) => group(`G${i}`)));
		expect(groups.full).toBe(false);
		groups.create('One more', []);
		expect(groups.full).toBe(true);
	});
});
