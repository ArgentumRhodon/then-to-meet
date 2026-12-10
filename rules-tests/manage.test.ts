import {
	collection,
	deleteDoc,
	deleteField,
	doc,
	getDoc,
	getDocs,
	setDoc,
	updateDoc,
	writeBatch
} from 'firebase/firestore';
import { afterAll, beforeEach, describe, expect, it } from 'vitest';
import { changePassword, deleteEntry, deleteEvent, setAdmin } from '$lib/events/manage';
import { InvalidInput, PasswordRequired, responseKey, WrongPassword } from '$lib/events/model';
import { deriveSecret, newNonce, newSalt, proofFor } from '$lib/events/password';
import { createEvent, loadNativeEvent, submitResponse } from '$lib/events/store';
import {
	client,
	closeClients,
	denied,
	pollOf,
	resetFirestore,
	SLOTS,
	type Client
} from './helpers';

beforeEach(resetFirestore);
afterAll(closeClients);

const newEvent = { title: 'Lunch', weekly: false, slotSeconds: 900, slots: SLOTS };

const owned = async () => {
	const owner = await client();
	const id = await createEvent(owner.db, owner.user!, newEvent);
	return { owner, id };
};

const join = async (id: string, name: string, extra: object = {}, who?: Client) => {
	const c = who ?? (await client(false));
	await submitResponse(c.db, c.user, id, { name, available: [SLOTS[0]], ...extra });
	return c;
};

const refs = (c: Client, id: string, name = 'Ada') => ({
	response: doc(c.db, 'events', id, 'responses', responseKey(name)),
	secret: doc(c.db, 'events', id, 'secrets', responseKey(name))
});

const eventData = async (c: Client, id: string) => (await getDoc(doc(c.db, 'events', id))).data()!;

describe('deleting an event', () => {
	it('removes the event, every response, and the passwords', async () => {
		const { owner, id } = await owned();
		await join(id, 'Ada', { password: 'pw' });
		await join(id, 'Bo');
		await deleteEvent(owner.db, id);

		expect((await getDoc(doc(owner.db, 'events', id))).exists()).toBe(false);
		expect((await getDocs(collection(owner.db, 'events', id, 'responses'))).size).toBe(0);
		await expect(loadNativeEvent(owner.db, id)).rejects.toThrow(/No ThenToMeet event/);
	});

	it('is for the owner only, and leaves everything if refused', async () => {
		const { id } = await owned();
		await join(id, 'Ada');
		const stranger = await client();
		const visitor = await client(false);
		expect(await denied(deleteEvent(stranger.db, id))).toBe(true);
		expect(await denied(deleteEvent(visitor.db, id))).toBe(true);
		expect((await getDocs(collection(stranger.db, 'events', id, 'responses'))).size).toBe(1);
		expect((await getDoc(doc(stranger.db, 'events', id))).exists()).toBe(true);
	});

	it('copes with an event that has more responses than fit in one batch', async () => {
		const { owner, id } = await owned();
		const total = 450;
		for (let start = 0; start < total; start += 200) {
			const batch = writeBatch(owner.db);
			for (let i = start; i < Math.min(start + 200, total); i++) {
				batch.set(doc(owner.db, 'events', id, 'responses', responseKey(`P${i}`)), {
					personId: i + 1,
					name: `P${i}`,
					uid: null,
					available: [],
					updatedAt: 1
				});
			}
			await batch.commit();
		}
		expect((await getDocs(collection(owner.db, 'events', id, 'responses'))).size).toBe(total);

		await deleteEvent(owner.db, id);
		expect((await getDoc(doc(owner.db, 'events', id))).exists()).toBe(false);
		expect((await getDocs(collection(owner.db, 'events', id, 'responses'))).size).toBe(0);
	});

	it('takes the event off its members’ lists', async () => {
		const { owner, id } = await owned();
		await deleteEvent(owner.db, id);
		expect((await getDoc(doc(owner.db, 'events', id))).exists()).toBe(false);
	});
});

describe('removing one person’s entry', () => {
	it('deletes it, and its password, and lets the name be used again', async () => {
		const { owner, id } = await owned();
		await join(id, 'Ada', { password: 'pw' });
		expect(await deleteEntry(owner.db, id, 'ada')).toBe(true);
		expect((await getDoc(refs(owner, id).response)).exists()).toBe(false);

		const newcomer = await client(false);
		await submitResponse(newcomer.db, null, id, { name: 'Ada', available: [], password: 'new' });
		await expect(
			submitResponse(newcomer.db, null, id, { name: 'Ada', available: [], password: 'pw' })
		).rejects.toThrow(WrongPassword);
	});

	it('brings the count down but never reuses a person ID', async () => {
		const { owner, id } = await owned();
		await join(id, 'Ada');
		await join(id, 'Bo');
		await deleteEntry(owner.db, id, 'Ada');
		expect(await eventData(owner, id)).toMatchObject({ responseCount: 1, nextPersonId: 3 });
		const newcomer = await client(false);
		expect(await submitResponse(newcomer.db, null, id, { name: 'Cy', available: [] })).toEqual({
			personId: 3
		});
	});

	it('takes an account off the member list when it was their only entry', async () => {
		const { owner, id } = await owned();
		const user = await client();
		await join(id, 'Ada', {}, user);
		expect((await eventData(owner, id)).memberUids).toContain(user.user!.uid);
		await deleteEntry(owner.db, id, 'Ada');
		expect((await eventData(owner, id)).memberUids).toEqual([owner.user!.uid]);
	});

	it('keeps an account a member while it has another entry', async () => {
		const { owner, id } = await owned();
		const user = await client();
		await join(id, 'Ada', {}, user);
		await join(id, 'Ada B', {}, user);
		await deleteEntry(owner.db, id, 'Ada');
		expect((await eventData(owner, id)).memberUids).toContain(user.user!.uid);
	});

	it('never takes the owner off their own event', async () => {
		const { owner, id } = await owned();
		await join(id, 'Me', {}, owner);
		await deleteEntry(owner.db, id, 'Me');
		expect((await eventData(owner, id)).memberUids).toEqual([owner.user!.uid]);
	});

	it('says there was nothing to remove for a name that is not there', async () => {
		const { owner, id } = await owned();
		expect(await deleteEntry(owner.db, id, 'Nobody')).toBe(false);
	});

	it('is for the owner only', async () => {
		const { id } = await owned();
		await join(id, 'Ada');
		const stranger = await client();
		expect(await denied(deleteEntry(stranger.db, id, 'Ada'))).toBe(true);
	});
});

describe('changing a password', () => {
	const PW = 'old-password';
	const locked = async () => {
		const { owner, id } = await owned();
		const ada = await join(id, 'Ada', { password: PW });
		return { owner, id, ada };
	};

	it('moves the entry to the new password, and the old one stops working', async () => {
		const { id, ada } = await locked();
		await changePassword(ada.db, id, 'Ada', PW, 'new-password');

		const edit = (password: string) =>
			submitResponse(ada.db, null, id, { name: 'Ada', available: [SLOTS[2]], password });
		await expect(edit(PW)).rejects.toThrow(WrongPassword);
		await edit('new-password');
		expect((await loadNativeEvent(ada.db, id)).slots[2].available).toEqual([1]);
	});

	it('works from another client, and can be done again', async () => {
		const { id } = await locked();
		const elsewhere = await client();
		await changePassword(elsewhere.db, id, 'ada', PW, 'second');
		await changePassword(elsewhere.db, id, 'Ada', 'second', 'third');
		await submitResponse(elsewhere.db, null, id, { name: 'Ada', available: [], password: 'third' });
	});

	it('is refused for a wrong password, and leaves the old one working', async () => {
		const { id, ada } = await locked();
		await expect(changePassword(ada.db, id, 'Ada', 'nope', 'new')).rejects.toThrow(WrongPassword);
		await submitResponse(ada.db, null, id, { name: 'Ada', available: [], password: PW });
	});

	it('asks for the current password, and for a name that has one', async () => {
		const { id, ada } = await locked();
		await expect(changePassword(ada.db, id, 'Ada', '', 'new')).rejects.toThrow(PasswordRequired);
		await join(id, 'Bo');
		await expect(changePassword(ada.db, id, 'Bo', 'x', 'new')).rejects.toThrow(InvalidInput);
		await expect(changePassword(ada.db, id, 'Nobody', 'x', 'new')).rejects.toThrow(InvalidInput);
	});

	it('needs a new password that is not empty or too long', async () => {
		const { id, ada } = await locked();
		await expect(changePassword(ada.db, id, 'Ada', PW, '')).rejects.toThrow(InvalidInput);
		await expect(changePassword(ada.db, id, 'Ada', PW, 'x'.repeat(101))).rejects.toThrow(
			InvalidInput
		);
	});

	describe('attacks', () => {
		it('cannot replace the secret alone', async () => {
			const { id } = await locked();
			const attacker = await client(false);
			expect(await denied(updateDoc(refs(attacker, id).secret, { secret: 'a'.repeat(64) }))).toBe(
				true
			);
			expect(await denied(setDoc(refs(attacker, id).secret, { secret: 'a'.repeat(64) }))).toBe(
				true
			);
		});

		it('cannot swap the salt without replacing the secret in the same write', async () => {
			const { id, ada } = await locked();
			const current = (await getDoc(refs(ada, id).response)).data()!;
			const nonce = newNonce();
			const secret = await deriveSecret(PW, current.salt);
			expect(
				await denied(
					updateDoc(refs(ada, id).response, {
						salt: newSalt(),
						nonce,
						proof: await proofFor(secret, current.nonce, nonce)
					})
				)
			).toBe(true);
		});

		it('cannot swap the salt and secret with a proof from the wrong password', async () => {
			const { id, ada } = await locked();
			const current = (await getDoc(refs(ada, id).response)).data()!;
			const nonce = newNonce();
			const guess = await deriveSecret('guess', current.salt);
			const batch = writeBatch(ada.db);
			batch.update(refs(ada, id).response, {
				salt: newSalt(),
				nonce,
				proof: await proofFor(guess, current.nonce, nonce)
			});
			batch.update(refs(ada, id).secret, { secret: 'b'.repeat(64) });
			expect(await denied(batch.commit())).toBe(true);
		});

		it('cannot swap the salt and secret with no proof at all', async () => {
			const { id } = await locked();
			const attacker = await client(false);
			const batch = writeBatch(attacker.db);
			batch.update(refs(attacker, id).response, { salt: newSalt(), nonce: newNonce() });
			batch.update(refs(attacker, id).secret, { secret: 'b'.repeat(64) });
			expect(await denied(batch.commit())).toBe(true);
		});

		it('cannot replay an earlier change-of-password proof', async () => {
			const { id, ada } = await locked();
			const before = (await getDoc(refs(ada, id).response)).data()!;
			const nonce = newNonce();
			const secret = await deriveSecret(PW, before.salt);
			const proof = await proofFor(secret, before.nonce, nonce);
			const salt = newSalt();
			const batch = writeBatch(ada.db);
			batch.update(refs(ada, id).response, { salt, nonce, proof });
			batch.update(refs(ada, id).secret, { secret: await deriveSecret('mine', salt) });
			await batch.commit();

			// The attacker saw that write and sends it again to take over with a secret they know.
			const attacker = await client(false);
			const replay = writeBatch(attacker.db);
			replay.update(refs(attacker, id).response, { salt: newSalt(), nonce, proof });
			replay.update(refs(attacker, id).secret, { secret: 'c'.repeat(64) });
			expect(await denied(replay.commit())).toBe(true);
		});

		it('cannot set a secret that is the wrong shape', async () => {
			const { id, ada } = await locked();
			const current = (await getDoc(refs(ada, id).response)).data()!;
			const nonce = newNonce();
			const secret = await deriveSecret(PW, current.salt);
			const batch = writeBatch(ada.db);
			batch.update(refs(ada, id).response, {
				salt: newSalt(),
				nonce,
				proof: await proofFor(secret, current.nonce, nonce)
			});
			batch.update(refs(ada, id).secret, { secret: 'short' });
			expect(await denied(batch.commit())).toBe(true);
		});
	});
});

/*
 * A password stays on its entry for as long as the entry is there. It can be changed, but not taken
 * off, even by someone who knows it: an unlocked name can never be locked again (see the next
 * block), so there is nothing to offer in its place. There is no store function for it, so these
 * send what one used to: the salt and nonce dropped, a proof bound to the word "remove", and the
 * secret deleted, in one write.
 */
describe('removing a password', () => {
	const PW = 'old-password';

	const unlock = async (c: Client, id: string, password: string, last = 'remove') => {
		const current = (await getDoc(refs(c, id).response)).data()!;
		const secret = await deriveSecret(password, current.salt);
		const batch = writeBatch(c.db);
		batch.update(refs(c, id).response, {
			salt: deleteField(),
			nonce: deleteField(),
			proof: await proofFor(secret, current.nonce, last)
		});
		batch.delete(refs(c, id).secret);
		return batch.commit();
	};

	const locked = async (c: Client, id: string) =>
		expect((await getDoc(refs(c, id).response)).data()).toHaveProperty('salt');

	it('is refused, even with the right password', async () => {
		const { owner, id } = await owned();
		const ada = await join(id, 'Ada', { password: PW });

		expect(await denied(unlock(ada, id, PW))).toBe(true);
		// Nor with the proof an ordinary change carries, for a nonce that then isn't kept.
		expect(await denied(unlock(ada, id, PW, newNonce()))).toBe(true);
		// The owner removes people, not passwords.
		expect(await denied(unlock(owner, id, PW))).toBe(true);
		await locked(ada, id);

		// The same password still does everything else, so it wasn't the password that was refused.
		await submitResponse(ada.db, null, id, { name: 'Ada', available: [SLOTS[2]], password: PW });
		await changePassword(ada.db, id, 'Ada', PW, 'second');
		expect(await denied(unlock(ada, id, 'second'))).toBe(true);
		await locked(ada, id);
	});

	it('is refused without the password, whatever is dropped', async () => {
		const { id } = await owned();
		await join(id, 'Ada', { password: PW });
		const attacker = await client(false);
		const { response, secret } = refs(attacker, id);

		expect(await denied(unlock(attacker, id, 'guess'))).toBe(true);
		const open = { personId: 1, name: 'Ada', uid: null, available: [], updatedAt: 1 };
		const batch = writeBatch(attacker.db);
		batch.set(response, open);
		batch.delete(secret);
		expect(await denied(batch.commit())).toBe(true);
		expect(await denied(setDoc(response, open))).toBe(true);
		// The secret alone, which would leave the entry locked with nothing to open it.
		expect(await denied(deleteDoc(secret))).toBe(true);
		await locked(attacker, id);
	});

	it('happens only when the owner or an admin removes the entry, which frees the name', async () => {
		const { owner, id } = await owned();
		await join(id, 'Ada', { password: PW });
		await deleteEntry(owner.db, id, 'Ada');
		const newcomer = await join(id, 'Ada');
		expect((await getDoc(refs(newcomer, id).response)).data()).not.toHaveProperty('salt');
		await submitResponse(newcomer.db, null, id, { name: 'Ada', available: [SLOTS[3]] });
	});
});

/*
 * A password is chosen when a name is first added, with its times, and at no other point: giving
 * one to a name that's already there would let people lock names that aren't theirs. There is no
 * store function for it any more, so these send what one would: a salt and nonce on the entry and
 * its secret, in one write. Each refusal sits beside the same client changing the same entry's
 * times, so it's the password that was refused and not the client.
 */
describe('adding a password to a name that is already there', () => {
	const lock = (c: Client, id: string, name: string, extra: object = {}) => {
		const batch = writeBatch(c.db);
		batch.update(refs(c, id, name).response, { salt: newSalt(), nonce: newNonce(), ...extra });
		batch.set(refs(c, id, name).secret, { secret: 'a'.repeat(64) });
		return batch.commit();
	};

	const edits = (c: Client, id: string, name: string) =>
		submitResponse(c.db, c.user, id, { name, available: [SLOTS[1]] });

	const unlocked = async (c: Client, id: string, name: string) =>
		expect((await getDoc(refs(c, id, name).response)).data()).not.toHaveProperty('salt');

	it('is refused for a name no account has claimed, whoever asks', async () => {
		const { id } = await owned();
		await join(id, 'Ada');
		const signedOut = await client(false);
		const account = await client();

		expect(await denied(lock(signedOut, id, 'Ada'))).toBe(true);
		expect(await denied(lock(account, id, 'Ada'))).toBe(true);
		// Nor by an account taking the name over in the same write, which on its own is allowed.
		expect(await denied(lock(account, id, 'Ada', { uid: account.user!.uid }))).toBe(true);
		await unlocked(signedOut, id, 'Ada');

		await edits(signedOut, id, 'Ada');
		await edits(account, id, 'Ada');
		// Having claimed it changes nothing.
		expect((await getDoc(refs(account, id).response)).data()!.uid).toBe(account.user!.uid);
		expect(await denied(lock(account, id, 'Ada'))).toBe(true);
		await unlocked(account, id, 'Ada');
	});

	it('is refused for a name an account has claimed, that account included', async () => {
		const { id } = await owned();
		const member = await client();
		await join(id, 'Ada', {}, member);

		for (const who of [member, await client(), await client(false)]) {
			expect(await denied(lock(who, id, 'Ada'))).toBe(true);
		}
		await unlocked(member, id, 'Ada');
		await edits(member, id, 'Ada');
	});

	it('is refused for the owner and an admin too, on their own names and other people’s', async () => {
		const { owner, id } = await owned();
		const admin = await client();
		await join(id, 'Cy', {}, admin);
		await setAdmin(owner.db, id, admin.user!.uid, true);
		await join(id, 'Ada');
		await join(id, 'Me', {}, owner);

		for (const manager of [owner, admin]) {
			for (const name of ['Ada', 'Cy', 'Me']) {
				expect(await denied(lock(manager, id, name))).toBe(true);
			}
			await edits(manager, id, 'Ada');
		}
		for (const name of ['Ada', 'Cy', 'Me']) await unlocked(owner, id, name);
	});

	it('leaves the app saying so, without asking the rules', async () => {
		const { id } = await owned();
		const ada = await join(id, 'Ada');
		await expect(
			submitResponse(ada.db, null, id, { name: 'Ada', available: [], password: 'late' })
		).rejects.toThrow(InvalidInput);
		await unlocked(ada, id, 'Ada');
	});

	it('still works for a name removed and added again, which is a new entry', async () => {
		const { owner, id } = await owned();
		await join(id, 'Ada');
		await deleteEntry(owner.db, id, 'Ada');
		const again = await join(id, 'Ada', { password: 'fresh' });
		await expect(
			submitResponse(again.db, null, id, { name: 'Ada', available: [SLOTS[2]] })
		).rejects.toThrow(PasswordRequired);
		await submitResponse(again.db, null, id, {
			name: 'Ada',
			available: [SLOTS[2]],
			password: 'fresh'
		});
	});
});

describe('imported entries', () => {
	it('can be removed by the owner like any other', async () => {
		const owner = await client();
		const { importWhen2Meet } = await import('$lib/events/store');
		const { id } = await importWhen2Meet(owner.db, owner.user!, pollOf(['Ada', 'Bo']));
		expect(await deleteEntry(owner.db, id, 'Ada')).toBe(true);
		expect((await loadNativeEvent(owner.db, id)).people.map((p) => p.name)).toEqual(['Bo']);
	});
});
