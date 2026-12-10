import { doc, getDoc, setDoc, updateDoc } from 'firebase/firestore';
import { afterAll, beforeEach, describe, expect, it } from 'vitest';
import { MAX_GROUPS, MAX_GROUPS_TEXT, MAX_STORED_GROUPS } from '$lib/events/groups';
import { createEvent, loadNativeEvent, saveGroups, submitResponse } from '$lib/events/store';
import type { PeopleGroup } from '$lib/types';
import { client, closeClients, denied, resetFirestore, SLOTS, type Client } from './helpers';

beforeEach(resetFirestore);
afterAll(closeClients);

const leads: PeopleGroup = { id: 'g1', name: 'Leads', members: [1], roles: {} };
const design: PeopleGroup = { id: 'g2', name: 'Design', members: [1, 2], roles: { 2: 'optional' } };
/** Groups as they're stored: one piece of JSON text. */
const text = (...groups: PeopleGroup[]) => JSON.stringify(groups);

const newEvent = async (owner: Client) =>
	createEvent(owner.db, owner.user!, {
		title: 'Sync',
		weekly: false,
		slotSeconds: 900,
		slots: SLOTS
	});

describe('an event’s groups', () => {
	it('are saved by anyone with the link, signed in or not, and read by everyone', async () => {
		const owner = await client();
		const id = await newEvent(owner);
		const visitor = await client(false);
		const member = await client();

		await saveGroups(visitor.db, id, [leads]);
		expect((await loadNativeEvent(owner.db, id)).groups).toEqual([leads]);

		await saveGroups(member.db, id, [leads, design]);
		expect((await loadNativeEvent(visitor.db, id)).groups).toEqual([leads, design]);

		// Replaced as a whole: taking one out is saving the rest.
		await saveGroups(visitor.db, id, [design]);
		expect((await loadNativeEvent(member.db, id)).groups).toEqual([design]);
		await saveGroups(owner.db, id, []);
		expect((await loadNativeEvent(visitor.db, id)).groups).toBeUndefined();
	});

	it('change nothing else about the event', async () => {
		const owner = await client();
		const id = await newEvent(owner);
		const visitor = await client(false);
		const before = (await getDoc(doc(owner.db, 'events', id))).data()!;
		await saveGroups(visitor.db, id, [leads]);
		const { groups, ...after } = (await getDoc(doc(owner.db, 'events', id))).data()!;
		expect(groups).toBe(text(leads));
		expect(after).toEqual(before);
	});

	it('can’t be used to change anything else along with them', async () => {
		const owner = await client();
		const id = await newEvent(owner);
		const visitor = await client(false);
		const member = await client();
		const ref = (who: Client) => doc(who.db, 'events', id);

		// The write on its own is fine, so each refusal below is for what rides along with it.
		await updateDoc(ref(visitor), { groups: text(leads) });
		for (const who of [visitor, member]) {
			expect(await denied(updateDoc(ref(who), { groups: '[]', title: 'Mine now' }))).toBe(true);
			expect(await denied(updateDoc(ref(who), { groups: '[]', ownerId: 'someone' }))).toBe(true);
			expect(await denied(updateDoc(ref(who), { groups: '[]', responseCount: 7 }))).toBe(true);
			expect(await denied(updateDoc(ref(who), { groups: '[]', adminUids: ['someone'] }))).toBe(
				true
			);
		}
		expect((await getDoc(ref(owner))).data()).toMatchObject({
			title: 'Sync',
			groups: text(leads)
		});
	});

	it('have to be text, of a length that can’t be used to fill the event', async () => {
		const owner = await client();
		const id = await newEvent(owner);
		const visitor = await client(false);
		const ref = doc(visitor.db, 'events', id);
		const many = (n: number) => Array.from({ length: n }, (_, i) => ({ ...leads, id: `g${i}` }));

		await saveGroups(visitor.db, id, many(MAX_STORED_GROUPS));
		expect((await loadNativeEvent(owner.db, id)).groups).toHaveLength(MAX_STORED_GROUPS);
		await updateDoc(ref, { groups: 'x'.repeat(MAX_GROUPS_TEXT) });
		expect(await denied(updateDoc(ref, { groups: 'x'.repeat(MAX_GROUPS_TEXT + 1) }))).toBe(true);
		// A list or a map could hold anything at all, which the rules have no way to look through.
		expect(await denied(updateDoc(ref, { groups: [leads] }))).toBe(true);
		expect(await denied(updateDoc(ref, { groups: [{ junk: 'x'.repeat(500_000) }] }))).toBe(true);
		expect(await denied(updateDoc(ref, { groups: { g1: leads } }))).toBe(true);
		// Text that isn't groups reads back as none.
		expect((await loadNativeEvent(owner.db, id)).groups).toBeUndefined();
		// The app turns down a list that long before asking.
		await expect(saveGroups(visitor.db, id, many(MAX_STORED_GROUPS + 1))).rejects.toThrow(
			`up to ${MAX_GROUPS} groups`
		);
	});

	it('stay as they are through joining and editing times', async () => {
		const owner = await client();
		const id = await newEvent(owner);
		const visitor = await client(false);
		await saveGroups(visitor.db, id, [leads]);
		await submitResponse(visitor.db, null, id, { name: 'Ada', available: [SLOTS[0]] });
		await submitResponse(visitor.db, null, id, { name: 'Ada', available: [SLOTS[1]] });
		const event = await loadNativeEvent(owner.db, id);
		expect(event.groups).toEqual([leads]);
		expect(event.people).toEqual([{ id: 1, name: 'Ada' }]);
	});

	it('can’t be put on an event as it is created', async () => {
		const owner = await client();
		const id = await newEvent(owner);
		const made = (await getDoc(doc(owner.db, 'events', id))).data()!;
		const fresh = (name: string) => doc(owner.db, 'events', name);
		// The same event again is fine, so the refusal is for the groups.
		await setDoc(fresh('aB3dE5gH7jK9mN1pQ3sT'), made);
		expect(
			await denied(setDoc(fresh('bB3dE5gH7jK9mN1pQ3sT'), { ...made, groups: text(leads) }))
		).toBe(true);
	});
});
