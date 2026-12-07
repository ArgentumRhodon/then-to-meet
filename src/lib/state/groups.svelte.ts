import { browser } from '$app/environment';
import { MAX_GROUP_NAME, MAX_GROUPS, rolesFor } from '$lib/events/groups';
import type { PeopleGroup, Person, Roles } from '$lib/types';
import { toast } from '$lib/ui/toast.svelte';
import { accounts } from './accounts.svelte';

/** How long a change waits for more before it's written, so typing a name is one write. */
const SAVE_DELAY_MS = 800;

const cleanName = (name: string) => name.trim().replace(/\s+/g, ' ').slice(0, MAX_GROUP_NAME);
const sameName = (a: string, b: string) =>
	cleanName(a).toLocaleLowerCase() === cleanName(b).toLocaleLowerCase();

const newId = () =>
	typeof crypto !== 'undefined' && 'randomUUID' in crypto
		? crypto.randomUUID()
		: Math.random().toString(36).slice(2);

/** The group with new members, and roles for only those still in it. */
const withMembers = (group: PeopleGroup, members: number[]): PeopleGroup => ({
	...group,
	members,
	roles: rolesFor(members, group.roles ?? {})
});

/** The people in this event who belong to the group, in the event's order. */
export const membersIn = (group: PeopleGroup, people: Person[]): Person[] => {
	const ids = new Set(group.members);
	return people.filter((p) => ids.has(p.id));
};

/**
 * A change made here that the event doesn't hold yet: the group as it is now (and where it goes,
 * if the event has no such group), or null for one that was deleted.
 */
type Edit = { group: PeopleGroup; at?: number } | null;

/** The event's groups with this browser's unsaved changes on top. */
const withEdits = (saved: PeopleGroup[], edits: Map<string, Edit>): PeopleGroup[] => {
	if (!edits.size) return saved;
	const out = saved.flatMap((g) => {
		const edit = edits.get(g.id);
		return edit === undefined ? [g] : edit ? [edit.group] : [];
	});
	const known = new Set(saved.map((g) => g.id));
	for (const [id, edit] of edits) {
		if (!edit || known.has(id)) continue;
		out.splice(Math.min(edit.at ?? out.length, out.length), 0, edit.group);
	}
	return out;
};

/**
 * The open event's groups of people. They're the event's own: kept on its document, the same for
 * everyone who opens it, and changed by anyone with the link, signed in or not. (The demo isn't
 * stored anywhere, so its groups last for the visit.)
 *
 * What's on screen is the event's groups as last heard, with this browser's changes on top. The
 * changes go out together after a moment, applied to whatever the event holds by then, so
 * someone else's group made in the meantime isn't written over.
 */
class Groups {
	items = $state.raw<PeopleGroup[]>([]);
	#eventId: string | null = null;
	/** Whether the groups are saved to the event, rather than kept for the visit. */
	#shared = false;
	/** The event's groups as last heard from it, or as last sent to it. */
	#saved: PeopleGroup[] = [];
	#edits = new Map<string, Edit>();
	#timer: ReturnType<typeof setTimeout> | undefined;
	#warned = false;

	/**
	 * Switches to an event's groups, or clears them for `null`. Changes still waiting for the
	 * event being left go out first.
	 */
	load(eventId: string | null, stored: PeopleGroup[] = [], { shared = false } = {}) {
		this.flush();
		this.#eventId = eventId;
		this.#shared = shared && eventId !== null;
		this.#saved = stored;
		this.#edits.clear();
		this.items = stored;
	}

	/** Takes the event's groups as they are now, keeping this browser's unsaved changes on top. */
	sync(stored: PeopleGroup[] = []) {
		if (!this.#shared) return;
		this.#saved = stored;
		const next = withEdits(stored, this.#edits);
		if (JSON.stringify(next) !== JSON.stringify(this.items)) this.items = next;
	}

	get(id: string | null): PeopleGroup | undefined {
		return id ? this.items.find((g) => g.id === id) : undefined;
	}

	named(name: string): PeopleGroup | undefined {
		return this.items.find((g) => sameName(g.name, name));
	}

	hasName(name: string): boolean {
		return !!this.named(name);
	}

	/** Whether the event has as many groups as it can hold. */
	get full(): boolean {
		return this.items.length >= MAX_GROUPS;
	}

	/** A placeholder name no group uses yet: "Group 1", "Group 2", and so on. */
	nextName(): string {
		let n = this.items.length + 1;
		while (this.hasName(`Group ${n}`)) n++;
		return `Group ${n}`;
	}

	/** Creates a group, or adds to the existing one if the name is already taken. */
	create(name: string, members: Iterable<number>): PeopleGroup {
		const existing = this.named(name);
		if (existing) {
			this.addMembers(existing.id, members);
			return this.get(existing.id)!;
		}
		const group = { id: newId(), name: cleanName(name), members: [...new Set(members)], roles: {} };
		this.#put(group);
		return group;
	}

	rename(id: string, name: string) {
		if (cleanName(name)) this.#update(id, (g) => ({ ...g, name: cleanName(name) }));
	}

	/** Replaces the group's roles, keeping only its members'. */
	setRoles(id: string, roles: Roles) {
		this.#update(id, (g) => ({ ...g, roles: rolesFor(g.members, roles) }));
	}

	setMembers(id: string, members: Iterable<number>) {
		this.#update(id, (g) => withMembers(g, [...new Set(members)]));
	}

	/** New members start out required. */
	addMembers(id: string, members: Iterable<number>) {
		this.#update(id, (g) => withMembers(g, [...new Set([...g.members, ...members])]));
	}

	removeMembers(id: string, members: Iterable<number>) {
		const drop = new Set(members);
		this.#update(id, (g) =>
			withMembers(
				g,
				g.members.filter((m) => !drop.has(m))
			)
		);
	}

	/** Deletes a group and returns a function that puts it back where it was. */
	remove(id: string): () => void {
		const index = this.items.findIndex((g) => g.id === id);
		const group = this.items[index];
		if (group) {
			// One the event never heard of just stops being a change; one it holds is taken off it.
			if (this.#saved.some((g) => g.id === id)) this.#edits.set(id, null);
			else this.#edits.delete(id);
			this.#changed();
		}
		return () => {
			if (!group || this.get(id)) return;
			this.#put(group, index);
		};
	}

	/** Sends changes that are still waiting right away, like before leaving an event. */
	flush() {
		clearTimeout(this.#timer);
		const eventId = this.#eventId;
		if (!this.#edits.size || !this.#shared || !eventId) return;
		const next = withEdits(this.#saved, this.#edits);
		this.#edits.clear();
		this.#saved = next;
		accounts.saveGroups(eventId, next).catch((e) => {
			// The event's own copy says what it really holds, and the next update from it shows that.
			console.warn('Saving groups failed', e);
			if (this.#warned) return;
			this.#warned = true;
			toast.fail("Couldn't save the groups. Recent changes may not stick.");
		});
	}

	#update(id: string, fn: (g: PeopleGroup) => PeopleGroup) {
		const group = this.get(id);
		if (group) this.#put(fn(group));
	}

	#put(group: PeopleGroup, at?: number) {
		// A group put back where it was stays there through later changes to it.
		this.#edits.set(group.id, { group, at: at ?? this.#edits.get(group.id)?.at });
		this.#changed();
	}

	#changed() {
		this.items = withEdits(this.#saved, this.#edits);
		clearTimeout(this.#timer);
		if (this.#shared) {
			this.#timer = setTimeout(() => this.flush(), SAVE_DELAY_MS);
		} else {
			// Nowhere to save them: what's on screen is all there is.
			this.#saved = this.items;
			this.#edits.clear();
		}
	}
}

export const groups = new Groups();

if (browser) {
	addEventListener('pagehide', () => groups.flush());
	document.addEventListener('visibilitychange', () => {
		if (document.visibilityState === 'hidden') groups.flush();
	});
}
