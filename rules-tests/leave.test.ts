import {
	arrayRemove,
	deleteDoc,
	deleteField,
	doc,
	getDoc,
	updateDoc,
	writeBatch
} from 'firebase/firestore';
import { afterAll, beforeEach, describe, expect, it } from 'vitest';
import { leaveEvent, setAdmin } from '$lib/events/manage';
import { InvalidInput, PasswordRequired, responseKey, WrongPassword } from '$lib/events/model';
import { newNonce } from '$lib/events/password';
import { createEvent, listEventsFor, loadNativeEvent, submitResponse } from '$lib/events/store';
import {
	client,
	closeClients,
	denied,
	exists,
	resetFirestore,
	SLOTS,
	type Client
} from './helpers';

beforeEach(resetFirestore);
afterAll(closeClients);

const owned = async () => {
	const owner = await client();
	const id = await createEvent(owner.db, owner.user!, {
		title: 'Lunch',
		weekly: false,
		slotSeconds: 900,
		slots: SLOTS
	});
	return { owner, id };
};

const join = async (id: string, name: string, who: Client, password?: string) =>
	submitResponse(who.db, who.user, id, { name, available: [SLOTS[0]], password });

const eventData = async (who: Client, id: string) =>
	(await getDoc(doc(who.db, 'events', id))).data()!;
const names = async (who: Client, id: string) =>
	(await loadNativeEvent(who.db, id)).people.map((p) => p.name);

/**
 * A leave written by hand, so a test can change one thing about it. Unchanged, it's what the
 * rules accept from an account removing the entry it responded under.
 */
const leaveBatch = async (
	who: Client,
	id: string,
	name: string,
	{ event = {}, entry = true }: { event?: object; entry?: boolean } = {}
) => {
	const key = responseKey(name);
	const before = await eventData(who, id);
	const batch = writeBatch(who.db);
	if (entry) batch.delete(doc(who.db, 'events', id, 'responses', key));
	batch.update(doc(who.db, 'events', id), {
		responseCount: before.responseCount - 1,
		updatedAt: Date.now(),
		lastLeave: { key },
		...event
	});
	await batch.commit();
};

describe('a name an account took over', () => {
	it('is marked for good, and is still the owner’s or an admin’s to remove', async () => {
		const { owner, id } = await owned();
		const visitor = await client(false);
		await join(id, 'Ada', visitor);
		const stranger = await client();
		const entry = (who: Client) => doc(who.db, 'events', id, 'responses', responseKey('Ada'));

		// Entering the name signed in ties it to the account, as it does for an imported person.
		await join(id, 'Ada', stranger);
		expect((await getDoc(entry(owner))).data()).toMatchObject({
			uid: stranger.user!.uid,
			claimed: true
		});
		expect((await loadNativeEvent(owner.db, id)).people[0]).toMatchObject({ claimed: true });

		// Which mustn't be a way around who removes a name that had no account and no password.
		await expect(leaveEvent(stranger.db, stranger.user, id, 'Ada')).rejects.toThrow(
			/already here when you took it over/
		);
		expect(await denied(leaveBatch(stranger, id, 'Ada'))).toBe(true);
		// Nor can the mark be dropped, or left off in the first place, to get there.
		expect(await denied(updateDoc(entry(stranger), { claimed: deleteField() }))).toBe(true);
		expect(await denied(updateDoc(entry(stranger), { claimed: false }))).toBe(true);
		expect(await names(owner, id)).toEqual(['Ada']);

		// It still changes its times, and the owner can still take it out.
		await join(id, 'Ada', stranger);
		expect(await leaveEvent(owner.db, owner.user, id, 'Ada')).toBe(true);
		expect(await names(owner, id)).toEqual([]);
	});

	it('can’t be taken over without the mark, or added with it', async () => {
		const { owner, id } = await owned();
		const visitor = await client(false);
		await join(id, 'Ada', visitor);
		const stranger = await client();
		const entry = doc(stranger.db, 'events', id, 'responses', responseKey('Ada'));
		expect(await denied(updateDoc(entry, { uid: stranger.user!.uid }))).toBe(true);
		// A visitor can't mark a name either: there's no account for it to be tied to.
		expect(
			await denied(
				updateDoc(doc(visitor.db, 'events', id, 'responses', responseKey('Ada')), {
					claimed: true
				})
			)
		).toBe(true);

		// A name an account adds is its own, unmarked, and it removes it.
		await join(id, 'Bo', stranger);
		const bo = (await getDoc(doc(owner.db, 'events', id, 'responses', responseKey('Bo')))).data()!;
		expect(bo.uid).toBe(stranger.user!.uid);
		expect('claimed' in bo).toBe(false);
		expect(await leaveEvent(stranger.db, stranger.user, id, 'Bo')).toBe(true);
	});

	it('with a password is removed with the password, not by the account alone', async () => {
		const { owner, id } = await owned();
		const visitor = await client(false);
		await join(id, 'Ada', visitor, 'hunter2!');
		const stranger = await client();
		await join(id, 'Ada', stranger, 'hunter2!');
		expect((await loadNativeEvent(owner.db, id)).people[0]).toMatchObject({
			uid: stranger.user!.uid,
			claimed: true,
			locked: true
		});
		await expect(leaveEvent(stranger.db, stranger.user, id, 'Ada')).rejects.toBeInstanceOf(
			PasswordRequired
		);
		expect(await leaveEvent(stranger.db, stranger.user, id, 'Ada', 'hunter2!')).toBe(true);
	});
});

describe('removing yourself from an event', () => {
	it('takes out the entry an account responded under, and the event off its list', async () => {
		const { owner, id } = await owned();
		const ada = await client();
		const visitor = await client(false);
		await join(id, 'Ada', ada);
		await join(id, 'Bo', visitor);
		expect((await listEventsFor(ada.db, ada.user!.uid, 5)).map((e) => e.id)).toEqual([id]);

		expect(await leaveEvent(ada.db, ada.user, id, 'ada')).toBe(true);
		expect(await names(owner, id)).toEqual(['Bo']);
		const after = await eventData(owner, id);
		expect(after.responseCount).toBe(1);
		expect(after.memberUids).toEqual([owner.user!.uid]);
		expect(await listEventsFor(ada.db, ada.user!.uid, 5)).toEqual([]);
		// Person IDs aren't handed out again.
		expect(after.nextPersonId).toBe(3);
		// Nothing left to remove a second time.
		expect(await leaveEvent(ada.db, ada.user, id, 'Ada')).toBe(false);
	});

	it('leaves a name with no account and no password to the owner and admins', async () => {
		const { owner, id } = await owned();
		const visitor = await client(false);
		await join(id, 'Ada', visitor);
		await join(id, 'Bo', visitor);
		const other = await client(false);
		const member = await client();
		await join(id, 'Mo', member);

		// Not even from the browser that added it: nothing shows the name is that browser's.
		for (const who of [visitor, other, member]) {
			await expect(leaveEvent(who.db, who.user, id, 'Ada')).rejects.toThrow(
				/only the event’s owner or an admin/
			);
			// The rules say the same to a write that doesn't ask the app first.
			expect(await denied(leaveBatch(who, id, 'Ada'))).toBe(true);
		}
		expect(await names(owner, id)).toEqual(['Ada', 'Bo', 'Mo']);

		expect(await leaveEvent(owner.db, owner.user, id, 'Ada')).toBe(true);
		await setAdmin(owner.db, id, member.user!.uid, true);
		expect(await leaveEvent(member.db, member.user, id, 'Bo')).toBe(true);
		expect(await names(owner, id)).toEqual(['Mo']);
		expect((await eventData(owner, id)).responseCount).toBe(1);
	});

	it('leaves a name tied to someone else’s account alone', async () => {
		const { owner, id } = await owned();
		const ada = await client();
		await join(id, 'Ada', ada);
		const visitor = await client(false);
		const stranger = await client();

		for (const who of [visitor, stranger]) {
			await expect(leaveEvent(who.db, who.user, id, 'Ada')).rejects.toBeInstanceOf(InvalidInput);
			expect(await denied(leaveBatch(who, id, 'Ada'))).toBe(true);
		}
		expect(await names(owner, id)).toEqual(['Ada']);
	});

	it('takes the password for a name that has one, and the password goes with it', async () => {
		const { owner, id } = await owned();
		const visitor = await client(false);
		await join(id, 'Ada', visitor, 'hunter2');
		const other = await client(false);

		await expect(leaveEvent(other.db, null, id, 'Ada')).rejects.toBeInstanceOf(PasswordRequired);
		await expect(leaveEvent(other.db, null, id, 'Ada', 'wrong')).rejects.toBeInstanceOf(
			WrongPassword
		);
		// Neither a bare delete nor a made-up proof gets past the rules.
		expect(await denied(leaveBatch(other, id, 'Ada'))).toBe(true);
		expect(
			await denied(
				leaveBatch(other, id, 'Ada', {
					event: {
						lastLeave: { key: responseKey('Ada'), nonce: newNonce(), proof: 'a'.repeat(64) }
					}
				})
			)
		).toBe(true);
		expect(await names(owner, id)).toEqual(['Ada']);

		expect(await leaveEvent(other.db, null, id, 'Ada', 'hunter2')).toBe(true);
		expect(await names(owner, id)).toEqual([]);
		// The name is free again, and can be given a password of its own: the old secret is gone.
		await join(id, 'Ada', other, 'another');
		await expect(leaveEvent(visitor.db, null, id, 'Ada', 'hunter2')).rejects.toBeInstanceOf(
			WrongPassword
		);
		expect(await leaveEvent(visitor.db, null, id, 'Ada', 'another')).toBe(true);
	});

	it('doesn’t ask an account for the password of its own entry', async () => {
		const { owner, id } = await owned();
		const ada = await client();
		await join(id, 'Ada', ada, 'hunter2');
		expect(await leaveEvent(ada.db, ada.user, id, 'Ada')).toBe(true);
		expect(await names(owner, id)).toEqual([]);
	});

	it('keeps an account with another entry, the owner and admins as members', async () => {
		const { owner, id } = await owned();
		const ada = await client();
		await join(id, 'Ada', ada);
		await join(id, 'Ada at work', ada);
		await join(id, 'Olive', owner);

		expect(await leaveEvent(ada.db, ada.user, id, 'Ada at work')).toBe(true);
		expect((await eventData(owner, id)).memberUids).toContain(ada.user!.uid);
		expect(await leaveEvent(owner.db, owner.user, id, 'Olive')).toBe(true);
		const after = await eventData(owner, id);
		expect(after.memberUids).toContain(owner.user!.uid);
		expect(after.responseCount).toBe(1);
		expect(await names(owner, id)).toEqual(['Ada']);
	});
});

// Each of these is an account removing its own entry, which the rules allow, with one thing
// wrong; the last line of each shows the same write going through without it.
describe('what leaving can’t be used for', () => {
	const withAda = async () => {
		const { owner, id } = await owned();
		const ada = await client();
		await join(id, 'Ada', ada);
		return { owner, id, ada };
	};

	it('can’t lower the count without the entry going, or take the entry without the count', async () => {
		const { owner, id, ada } = await withAda();
		await join(id, 'Bo', await client(false));

		expect(await denied(leaveBatch(ada, id, 'Ada', { entry: false }))).toBe(true);
		expect(
			await denied(deleteDoc(doc(ada.db, 'events', id, 'responses', responseKey('Ada'))))
		).toBe(true);
		// The count has to drop by exactly the one entry.
		expect(await denied(leaveBatch(ada, id, 'Ada', { event: { responseCount: 0 } }))).toBe(true);
		expect(await denied(leaveBatch(ada, id, 'Ada', { event: { responseCount: 2 } }))).toBe(true);
		expect((await eventData(owner, id)).responseCount).toBe(2);
		expect(await names(owner, id)).toEqual(['Ada', 'Bo']);

		await leaveBatch(ada, id, 'Ada');
		expect(await names(owner, id)).toEqual(['Bo']);
	});

	it('takes one entry per write', async () => {
		const { owner, id, ada } = await withAda();
		await join(id, 'Ada at work', ada);
		const both = (count: number) => {
			const batch = writeBatch(ada.db);
			batch.delete(doc(ada.db, 'events', id, 'responses', responseKey('Ada')));
			batch.delete(doc(ada.db, 'events', id, 'responses', responseKey('Ada at work')));
			batch.update(doc(ada.db, 'events', id), {
				responseCount: count,
				updatedAt: Date.now(),
				lastLeave: { key: responseKey('Ada') }
			});
			return batch.commit();
		};
		expect(await denied(both(1))).toBe(true);
		expect(await denied(both(0))).toBe(true);
		expect(await names(owner, id)).toEqual(['Ada', 'Ada at work']);

		await leaveBatch(ada, id, 'Ada');
		await leaveBatch(ada, id, 'Ada at work');
		expect(await names(owner, id)).toEqual([]);
	});

	it('can’t change anything else about the event along with it', async () => {
		const { owner, id, ada } = await withAda();
		for (const event of [
			{ title: 'Mine now' },
			{ ownerId: 'someone' },
			{ nextPersonId: 1 },
			{ adminUids: ['someone'] },
			{ lastLeave: { key: responseKey('Ada'), extra: 'x'.repeat(1000) } },
			{ lastLeave: responseKey('Ada') }
		]) {
			expect(await denied(leaveBatch(ada, id, 'Ada', { event }))).toBe(true);
		}
		expect(await eventData(owner, id)).toMatchObject({ title: 'Lunch', responseCount: 1 });

		await leaveBatch(ada, id, 'Ada');
		expect(await eventData(owner, id)).toMatchObject({ title: 'Lunch', responseCount: 0 });
	});

	it('takes only the one leaving off the members, and never the owner', async () => {
		const { owner, id, ada } = await withAda();
		const bo = await client();
		await join(id, 'Bo', bo);

		expect(
			await denied(leaveBatch(ada, id, 'Ada', { event: { memberUids: arrayRemove(bo.user!.uid) } }))
		).toBe(true);
		expect(
			await denied(
				leaveBatch(ada, id, 'Ada', { event: { memberUids: arrayRemove(owner.user!.uid) } })
			)
		).toBe(true);
		// And nobody comes off the members without an entry going.
		expect(
			await denied(updateDoc(doc(ada.db, 'events', id), { memberUids: arrayRemove(ada.user!.uid) }))
		).toBe(true);
		expect((await eventData(owner, id)).memberUids).toHaveLength(3);

		await leaveBatch(ada, id, 'Ada', { event: { memberUids: arrayRemove(ada.user!.uid) } });
		expect((await eventData(owner, id)).memberUids).toEqual([owner.user!.uid, bo.user!.uid]);
	});

	it('leaves a password’s secret where it is unless its entry goes too', async () => {
		const { id } = await owned();
		const visitor = await client(false);
		await join(id, 'Ada', visitor, 'hunter2');
		const key = responseKey('Ada');
		expect(await denied(deleteDoc(doc(visitor.db, 'events', id, 'secrets', key)))).toBe(true);
		expect(await exists(visitor.db, 'events', id, 'responses', key)).toBe(true);
	});
});
