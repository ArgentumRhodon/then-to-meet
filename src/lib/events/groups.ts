import type { PeopleGroup, Role, Roles } from '$lib/types';

/*
 * An event's groups of people. They belong to the event (`groups` on its document), so everyone
 * with the link sees the same ones and anyone can change them, signed in or not, the same way
 * anyone can add or edit times.
 *
 * They're kept as one piece of JSON text rather than as a list. firestore.rules can't loop over a
 * list to check what's inside it, so a list could be filled with anything by anyone with the
 * link; a string's length is something the rules can hold down (`MAX_GROUPS_TEXT`, the same
 * there).
 */

/** Most groups one event can be given: no new group past this many. */
export const MAX_GROUPS = 20;
/**
 * Most groups read or saved. The limit was 50 before it came down to 20, and an event that has
 * more than 20 keeps them all (it just can't gain another until it's under 20). Reading only 20
 * would drop the rest at its next save.
 */
export const MAX_STORED_GROUPS = 50;
/** Longest the groups' JSON text may be, in characters. Far more than fifty real groups come to. */
export const MAX_GROUPS_TEXT = 200_000;
export const MAX_GROUP_NAME = 40;

const isRecord = (value: unknown): value is Record<string, unknown> =>
	typeof value === 'object' && value !== null && !Array.isArray(value);

/** The roles that aren't required, for just these people. */
export const rolesFor = (members: number[], roles: Roles): Roles => {
	const out: Roles = {};
	for (const id of members) {
		if (roles[id] && roles[id] !== 'required') out[id] = roles[id];
	}
	return out;
};

const readRoles = (raw: unknown): Roles => {
	const roles: Roles = {};
	if (!isRecord(raw)) return roles;
	for (const [id, role] of Object.entries(raw)) {
		if (Number.isInteger(Number(id)) && (role === 'optional' || role === 'skip')) {
			roles[Number(id)] = role as Role;
		}
	}
	return roles;
};

/**
 * An event's groups as stored, keeping only what has the right shape: the document is written by
 * browsers, so nothing in it is taken on trust. Every group comes back with its roles, for its
 * members only.
 */
export const readGroups = (raw: unknown): PeopleGroup[] => {
	if (typeof raw === 'string') {
		try {
			raw = JSON.parse(raw);
		} catch {
			return [];
		}
	}
	if (!Array.isArray(raw)) return [];
	const seen = new Set<string>();
	const groups: PeopleGroup[] = [];
	for (const g of raw) {
		if (!isRecord(g) || typeof g.id !== 'string' || !g.id || seen.has(g.id)) continue;
		const name =
			typeof g.name === 'string' ? g.name.replace(/\s+/g, ' ').trim().slice(0, MAX_GROUP_NAME) : '';
		if (!name || !Array.isArray(g.members)) continue;
		const members = [...new Set(g.members.filter((m): m is number => Number.isInteger(m)))];
		seen.add(g.id);
		groups.push({ id: g.id, name, members, roles: rolesFor(members, readRoles(g.roles)) });
		if (groups.length === MAX_STORED_GROUPS) break;
	}
	return groups;
};

/** An event's groups as the text that's stored, with only what `readGroups` would keep. */
export const writeGroups = (groups: PeopleGroup[]): string => JSON.stringify(readGroups(groups));
