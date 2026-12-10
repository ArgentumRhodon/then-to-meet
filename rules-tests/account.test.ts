import { doc, getDoc } from 'firebase/firestore';
import { afterAll, beforeEach, describe, expect, it } from 'vitest';
import { accountHoldings, deleteAccountData } from '$lib/events/account';
import { setAdmin } from '$lib/events/manage';
import { createEvent, listEventsFor, loadNativeEvent, submitResponse } from '$lib/events/store';
import { loadSettings, saveEventData, saveSettings } from '$lib/events/userStore';
import { client, closeClients, exists, resetFirestore, SLOTS, type Client } from './helpers';

beforeEach(resetFirestore);
afterAll(closeClients);

const make = (owner: Client, title = 'Lunch') =>
	createEvent(owner.db, owner.user!, { title, weekly: false, slotSeconds: 900, slots: SLOTS });

const join = (id: string, name: string, who: Client, password?: string) =>
	submitResponse(who.db, who.user, id, { name, available: [SLOTS[0]], password });

const names = async (who: Client, id: string) =>
	(await loadNativeEvent(who.db, id)).people.map((p) => p.name).sort();
const eventData = async (who: Client, id: string) =>
	(await getDoc(doc(who.db, 'events', id))).data()!;

describe('deleting an account’s data', () => {
	it('counts what the account has before anything goes', async () => {
		const [me, other] = [await client(), await client()];
		await make(me, 'Mine');
		await make(me, 'Also mine');
		const theirs = await make(other, 'Theirs');
		await join(theirs, 'Me', me);
		expect(await accountHoldings(me.db, me.user!.uid)).toEqual({ owned: 2, joined: 1 });
		expect(await accountHoldings(other.db, other.user!.uid)).toEqual({ owned: 1, joined: 0 });
	});

	it('deletes the events it owns, with everyone’s times and passwords in them', async () => {
		const [me, guest, visitor] = [await client(), await client(), await client(false)];
		const id = await make(me);
		await join(id, 'Guest', guest);
		await join(id, 'Locked', visitor, 'hunter22');
		expect(await exists(me.db, 'events', id, 'responses', 'n:locked')).toBe(true);

		const report = await deleteAccountData(me.db, me.user!);
		expect(report).toEqual({ events: 1, left: 0, kept: 0 });
		expect(await exists(visitor.db, 'events', id)).toBe(false);
		expect(await exists(visitor.db, 'events', id, 'responses', 'n:guest')).toBe(false);
		expect(await exists(visitor.db, 'events', id, 'responses', 'n:locked')).toBe(false);
		expect(await listEventsFor(guest.db, guest.user!.uid)).toEqual([]);
	});

	it('takes its own times out of other people’s events and leaves the rest alone', async () => {
		const [owner, me, guest] = [await client(), await client(), await client()];
		const id = await make(owner);
		await join(id, 'Me', me);
		await join(id, 'Guest', guest);

		const report = await deleteAccountData(me.db, me.user!);
		expect(report).toEqual({ events: 0, left: 1, kept: 0 });
		expect(await names(owner, id)).toEqual(['Guest']);
		const event = await eventData(owner, id);
		expect(event.responseCount).toBe(1);
		expect(event.memberUids).not.toContain(me.user!.uid);
		expect(event.memberUids).toContain(guest.user!.uid);
	});

	it('steps down as an admin on the way out', async () => {
		const [owner, me] = [await client(), await client()];
		const id = await make(owner);
		await join(id, 'Me', me);
		await setAdmin(owner.db, id, me.user!.uid, true);

		const report = await deleteAccountData(me.db, me.user!);
		expect(report).toEqual({ events: 0, left: 1, kept: 0 });
		const event = await eventData(owner, id);
		expect(event.adminUids ?? []).not.toContain(me.user!.uid);
		expect(event.memberUids).not.toContain(me.user!.uid);
		expect(await names(owner, id)).toEqual([]);
	});

	it('leaves a name that was there before the account took it over', async () => {
		const [owner, me, visitor] = [await client(), await client(), await client(false)];
		const id = await make(owner);
		await join(id, 'Bo', visitor);
		// Signed in, entering a name nobody's account holds takes it over.
		await join(id, 'Bo', me);

		const report = await deleteAccountData(me.db, me.user!);
		expect(report).toEqual({ events: 0, left: 0, kept: 1 });
		expect(await names(owner, id)).toEqual(['Bo']);
	});

	it('deletes its saved settings and its setup for every event', async () => {
		const [me, other] = [await client(), await client()];
		const uid = me.user!.uid;
		await saveSettings(me.db, uid, { theme: 'dark' });
		await saveEventData(me.db, uid, '12345678-AbCdE', { prefs: { duration: 90 } });
		await saveEventData(me.db, uid, 'aB3dE5gH7jK9mN1pQ3sT', { prefs: { duration: 30 } });
		await saveSettings(other.db, other.user!.uid, { theme: 'light' });

		await deleteAccountData(me.db, me.user!);
		expect(await loadSettings(me.db, uid)).toBeNull();
		expect(await exists(me.db, 'users', uid)).toBe(false);
		expect(await exists(me.db, 'users', uid, 'events', '12345678-AbCdE')).toBe(false);
		expect(await exists(me.db, 'users', uid, 'events', 'aB3dE5gH7jK9mN1pQ3sT')).toBe(false);
		expect(await loadSettings(other.db, other.user!.uid)).toEqual({ theme: 'light' });
	});

	it('does it all at once, and has nothing left to do the second time', async () => {
		const [me, other] = [await client(), await client()];
		const mine = await make(me, 'Mine');
		const theirs = await make(other, 'Theirs');
		await join(mine, 'Other', other);
		await join(theirs, 'Me', me);
		await saveSettings(me.db, me.user!.uid, { theme: 'dark' });

		expect(await deleteAccountData(me.db, me.user!)).toEqual({ events: 1, left: 1, kept: 0 });
		expect(await exists(other.db, 'events', mine)).toBe(false);
		expect(await names(other, theirs)).toEqual([]);
		expect(await accountHoldings(me.db, me.user!.uid)).toEqual({ owned: 0, joined: 0 });
		expect(await deleteAccountData(me.db, me.user!)).toEqual({ events: 0, left: 0, kept: 0 });
	});
});
