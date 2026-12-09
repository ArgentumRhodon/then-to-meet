import { describe, expect, it } from 'vitest';
import { MAX_GROUP_NAME, MAX_GROUPS, MAX_STORED_GROUPS, readGroups, rolesFor } from './groups';

describe('readGroups', () => {
	it('keeps well-formed groups, each with its roles', () => {
		expect(
			readGroups([
				{ id: 'a', name: 'Leads', members: [1, 2], roles: { 2: 'optional' } },
				{ id: 'b', name: 'Design', members: [3] }
			])
		).toEqual([
			{ id: 'a', name: 'Leads', members: [1, 2], roles: { 2: 'optional' } },
			{ id: 'b', name: 'Design', members: [3], roles: {} }
		]);
	});

	it('drops what is not a group, and anything in one that does not belong', () => {
		expect(
			readGroups([
				7,
				null,
				{ id: '', name: 'No ID', members: [] },
				{ id: 'x', name: '   ', members: [] },
				{ id: 'y', name: 'No members' },
				{
					id: 'ok',
					name: '  Spaced   out ',
					members: [1, 1, '2', 2.5, 3],
					roles: { 1: 'skip', 3: 'required', 9: 'optional', nope: 'skip', 2: 'boss' },
					extra: true
				},
				{ id: 'ok', name: 'Same ID again', members: [] }
			])
		).toEqual([{ id: 'ok', name: 'Spaced out', members: [1, 3], roles: { 1: 'skip' } }]);
	});

	it('is empty for anything but a list', () => {
		expect(readGroups(undefined)).toEqual([]);
		expect(readGroups({ id: 'a', name: 'A', members: [] })).toEqual([]);
	});

	it('holds names and the list to their limits', () => {
		const many = Array.from({ length: MAX_STORED_GROUPS + 5 }, (_, i) => ({
			id: `g${i}`,
			name: 'n'.repeat(MAX_GROUP_NAME + 10),
			members: []
		}));
		const groups = readGroups(many);
		expect(groups).toHaveLength(MAX_STORED_GROUPS);
		expect(groups[0].name).toHaveLength(MAX_GROUP_NAME);
	});

	it('keeps more groups than can be made, from before the limit came down', () => {
		const old = Array.from({ length: MAX_GROUPS + 10 }, (_, i) => ({
			id: `g${i}`,
			name: `G${i}`,
			members: []
		}));
		expect(readGroups(old)).toHaveLength(MAX_GROUPS + 10);
	});
});

describe('a group’s roles', () => {
	it('keeps only the members’ roles that aren’t required', () => {
		expect(rolesFor([1, 2, 3], { 1: 'optional', 2: 'required', 4: 'skip' })).toEqual({
			1: 'optional'
		});
	});
});
