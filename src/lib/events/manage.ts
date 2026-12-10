import {
	arrayRemove,
	arrayUnion,
	collection,
	deleteDoc,
	doc,
	getDoc,
	getDocs,
	limit,
	query,
	runTransaction,
	updateDoc,
	where,
	writeBatch,
	type Firestore
} from 'firebase/firestore';
import {
	InvalidInput,
	NativeEventNotFound,
	PasswordRequired,
	planResync,
	responseKey,
	WrongPassword,
	type EventDoc,
	type ResponseDoc,
	type ResponseEntry,
	type ResyncReport
} from './model';
import type { SessionUser } from '$lib/firebase/user';
import type { W2MEvent } from '$lib/types';
import { deriveSecret, MAX_PASSWORD, newNonce, newSalt, proofFor } from './password';

/*
 * What an event's owner and admins can do beyond the everyday (see store.ts; admins can do all of
 * it but delete the event, transfer it, or choose the admins), what a person with a
 * password can do to it, which is change it (a password is only set when a name is first added,
 * in store.ts, and is never added later or taken off), and how anyone takes their own entry out
 * of an event. All of it is enforced by firestore.rules; these
 * just do the writes the rules expect, in the order and groupings they need.
 */

/** Firestore writes at most 500 documents per batch. */
const BATCH = 400;

const eventRef = (db: Firestore, id: string) => doc(db, 'events', id);
const responseRef = (db: Firestore, id: string, key: string) =>
	doc(db, 'events', id, 'responses', key);
const secretRef = (db: Firestore, id: string, key: string) => doc(db, 'events', id, 'secrets', key);

/**
 * Deletes an event and everything under it, for its owner. Responses and their secrets go first,
 * since the rules only let an owner delete them while the event still exists.
 */
export const deleteEvent = async (db: Firestore, eventId: string): Promise<void> => {
	const responses = await getDocs(collection(db, 'events', eventId, 'responses'));
	// Secrets can't be listed, so each goes by its response's name; deleting one that isn't there
	// does nothing.
	const refs = responses.docs.flatMap((d) => [d.ref, secretRef(db, eventId, d.id)]);
	for (let i = 0; i < refs.length; i += BATCH) {
		const batch = writeBatch(db);
		for (const ref of refs.slice(i, i + BATCH)) batch.delete(ref);
		await batch.commit();
	}
	await deleteDoc(eventRef(db, eventId));
};

/**
 * Removes one person's entry, and its password if it has one, for the event's owner or an admin.
 * The event's count goes down, and so does its member list if that was the account's only entry.
 * Person IDs aren't reused. Returns whether there was an entry to remove.
 */
export const deleteEntry = async (
	db: Firestore,
	eventId: string,
	name: string
): Promise<boolean> => {
	const key = responseKey(name);
	const [eventSnap, entry] = await Promise.all([
		getDoc(eventRef(db, eventId)),
		getDoc(responseRef(db, eventId, key))
	]);
	if (!eventSnap.exists()) throw new NativeEventNotFound();
	if (!entry.exists()) return false;
	const event = eventSnap.data() as EventDoc;
	const { uid } = entry.data() as ResponseDoc;

	// An account stays a member while it has another entry, and the owner and admins always are.
	let dropMember = false;
	if (uid && uid !== event.ownerId && !event.adminUids?.includes(uid)) {
		const others = await getDocs(
			query(collection(db, 'events', eventId, 'responses'), where('uid', '==', uid), limit(2))
		);
		dropMember = others.docs.every((d) => d.id === key);
	}

	const batch = writeBatch(db);
	batch.delete(entry.ref);
	batch.delete(secretRef(db, eventId, key));
	batch.update(eventRef(db, eventId), {
		responseCount: Math.max(0, event.responseCount - 1),
		updatedAt: Date.now(),
		...(dropMember ? { memberUids: arrayRemove(uid) } : {})
	});
	await batch.commit();
	return true;
};

/**
 * Takes someone's own entry out of an event, with its times and its password if it has one.
 * Only an entry that can be shown to be the asker's: the account it responded under removes it,
 * and so does anyone who knows its password. Any other name, whether it has no account and no
 * password or is tied to someone else's account, is refused (`InvalidInput`): those are for the
 * owner and admins, who remove anyone, as `deleteEntry` does.
 *
 * It's one write: the entry goes, and the event's count drops by one and names it in `lastLeave`,
 * which is also where a password's proof travels, since a delete carries nothing. An account
 * leaving its only entry comes off the event's members, so the event leaves its list; the owner
 * and admins stay. Returns whether there was an entry to remove.
 */
export const leaveEvent = async (
	db: Firestore,
	user: SessionUser | null,
	eventId: string,
	name: string,
	password: string | null = null
): Promise<boolean> => {
	const key = responseKey(name);
	const ref = eventRef(db, eventId);
	const entryRef = responseRef(db, eventId, key);
	// A transaction can't run a query, so whether the account has another entry is asked first.
	let others = false;
	if (user) {
		const found = await getDocs(
			query(collection(db, 'events', eventId, 'responses'), where('uid', '==', user.uid), limit(2))
		);
		others = found.docs.some((d) => d.id !== key);
	}

	let locked = false;
	try {
		return await runTransaction(db, async (tx) => {
			const [eventSnap, entrySnap] = await Promise.all([tx.get(ref), tx.get(entryRef)]);
			if (!eventSnap.exists()) throw new NativeEventNotFound();
			if (!entrySnap.exists()) return false;
			const event = eventSnap.data() as EventDoc;
			const entry = entrySnap.data() as ResponseDoc;
			// The account's own only if it added the name. One it took over later was somebody
			// else's to begin with, and stays the owner's or an admin's to remove.
			const own = user !== null && entry.uid === user.uid && !entry.claimed;
			const manages =
				user !== null && (event.ownerId === user.uid || !!event.adminUids?.includes(user.uid));

			const lastLeave: NonNullable<EventDoc['lastLeave']> = { key };
			locked = false;
			if (!own && !manages) {
				if (entry.salt !== undefined) {
					locked = true;
					if (!password) throw new PasswordRequired();
					const secret = await deriveSecret(password, entry.salt);
					lastLeave.nonce = newNonce();
					lastLeave.proof = await proofFor(secret, entry.nonce ?? '', lastLeave.nonce);
				} else {
					throw new InvalidInput(
						!entry.uid
							? 'That name has no account or password, so only the event’s owner or an admin can remove it.'
							: user !== null && entry.uid === user.uid
								? 'That name was already here when you took it over, so only the event’s owner or an admin can remove it.'
								: 'That name belongs to an account. Sign in as it to remove it, or ask the event’s owner or an admin.'
					);
				}
			}

			tx.delete(entryRef);
			if (entry.salt !== undefined) tx.delete(secretRef(db, eventId, key));
			tx.update(ref, {
				responseCount: event.responseCount - 1,
				updatedAt: Date.now(),
				lastLeave,
				...(own && !manages && !others ? { memberUids: arrayRemove(user.uid) } : {})
			});
			return true;
		});
	} catch (e) {
		// The rules turn a proof that doesn't match down as a plain denial.
		if (locked && (e as { code?: string }).code === 'permission-denied') throw new WrongPassword();
		throw e;
	}
};

const checkNewPassword = (password: string) => {
	if (!password) throw new InvalidInput('Enter a new password.');
	if (password.length > MAX_PASSWORD) {
		throw new InvalidInput(`Passwords can be up to ${MAX_PASSWORD} characters.`);
	}
};

/**
 * Runs a change to a locked entry that needs its current password. The transaction re-reads the
 * entry if someone changed it meanwhile; a refusal from the rules is a wrong password.
 */
const withPassword = async (
	db: Firestore,
	eventId: string,
	name: string,
	current: string | null,
	change: (
		tx: Parameters<Parameters<typeof runTransaction>[1]>[0],
		entry: ResponseDoc & { salt: string; nonce: string },
		secret: string
	) => Promise<void>
): Promise<void> => {
	const key = responseKey(name);
	let locked = false;
	try {
		await runTransaction(db, async (tx) => {
			const snap = await tx.get(responseRef(db, eventId, key));
			if (!snap.exists()) throw new InvalidInput('There is no one by that name in this event.');
			const entry = snap.data() as ResponseDoc;
			if (entry.salt === undefined || entry.nonce === undefined) {
				throw new InvalidInput('That name has no password.');
			}
			locked = true;
			if (!current) throw new PasswordRequired();
			const secret = await deriveSecret(current, entry.salt);
			await change(tx, entry as ResponseDoc & { salt: string; nonce: string }, secret);
		});
	} catch (e) {
		if (locked && (e as { code?: string }).code === 'permission-denied') throw new WrongPassword();
		throw e;
	}
};

/**
 * Gives a locked entry a new password, which takes the current one: the entry gets a fresh salt
 * and nonce with a proof from the old password, and the secret is swapped in the same write.
 */
export const changePassword = async (
	db: Firestore,
	eventId: string,
	name: string,
	current: string,
	next: string
): Promise<void> => {
	checkNewPassword(next);
	return withPassword(db, eventId, name, current, async (tx, entry, secret) => {
		const salt = newSalt();
		const nonce = newNonce();
		tx.update(responseRef(db, eventId, responseKey(name)), {
			salt,
			nonce,
			proof: await proofFor(secret, entry.nonce, nonce),
			updatedAt: Date.now()
		});
		tx.update(secretRef(db, eventId, responseKey(name)), {
			secret: await deriveSecret(next, salt)
		});
	});
};

/**
 * Brings an imported copy up to date with its When2Meet poll, as it is now (see `planResync` for
 * what changes and what is left alone), for the event's owner or an admin. The event's own fields go in first,
 * so the IDs for new people are taken before anyone can join with them, then the responses.
 */
export const resyncWhen2Meet = async (
	db: Firestore,
	eventId: string,
	poll: W2MEvent
): Promise<ResyncReport> => {
	const [eventSnap, responses] = await Promise.all([
		getDoc(eventRef(db, eventId)),
		getDocs(collection(db, 'events', eventId, 'responses'))
	]);
	if (!eventSnap.exists()) throw new NativeEventNotFound();
	const existing: ResponseEntry[] = responses.docs.map((d) => ({
		id: d.id,
		doc: d.data() as ResponseDoc
	}));
	const plan = planResync(eventSnap.data() as EventDoc, existing, poll);
	if (!Object.keys(plan.event).length) return plan.report;

	for (let i = 0; i < Math.max(plan.responses.length, 1); i += BATCH) {
		const batch = writeBatch(db);
		if (i === 0) batch.update(eventRef(db, eventId), plan.event);
		for (const { id, doc: response } of plan.responses.slice(i, i + BATCH)) {
			batch.set(responseRef(db, eventId, id), response);
		}
		await batch.commit();
	}
	return plan.report;
};

/**
 * Hands an event to someone else, for its current owner: the new owner manages it from now on (and
 * is no longer listed as an admin), and the old one is an ordinary member. It has to be an account
 * that responded to the event, so the event can't be handed to nobody.
 */
export const transferOwnership = async (
	db: Firestore,
	eventId: string,
	newOwnerUid: string
): Promise<void> => {
	const [eventSnap, entry] = await Promise.all([
		getDoc(eventRef(db, eventId)),
		getDocs(
			query(
				collection(db, 'events', eventId, 'responses'),
				where('uid', '==', newOwnerUid),
				limit(1)
			)
		)
	]);
	if (!eventSnap.exists()) throw new NativeEventNotFound();
	if ((eventSnap.data() as EventDoc).ownerId === newOwnerUid) {
		throw new InvalidInput('That account already owns this event.');
	}
	if (entry.empty) {
		throw new InvalidInput('Only someone signed in who has added their times can take over.');
	}
	await updateDoc(eventRef(db, eventId), {
		ownerId: newOwnerUid,
		memberUids: arrayUnion(newOwnerUid),
		adminUids: arrayRemove(newOwnerUid),
		updatedAt: Date.now()
	});
};

/**
 * Makes an account an admin of an event, or stops it being one. The owner chooses admins, who have
 * to be accounts that responded (so they're members and find the event in their list); an admin
 * can only take themselves off.
 */
export const setAdmin = async (
	db: Firestore,
	eventId: string,
	uid: string,
	admin: boolean
): Promise<void> => {
	if (admin) {
		const [eventSnap, entry] = await Promise.all([
			getDoc(eventRef(db, eventId)),
			getDocs(
				query(collection(db, 'events', eventId, 'responses'), where('uid', '==', uid), limit(1))
			)
		]);
		if (!eventSnap.exists()) throw new NativeEventNotFound();
		if ((eventSnap.data() as EventDoc).ownerId === uid) {
			throw new InvalidInput('The owner already manages this event.');
		}
		if (entry.empty) {
			throw new InvalidInput('Only someone signed in who has added their times can be an admin.');
		}
	}
	await updateDoc(eventRef(db, eventId), {
		adminUids: admin ? arrayUnion(uid) : arrayRemove(uid),
		...(admin ? { memberUids: arrayUnion(uid) } : {}),
		updatedAt: Date.now()
	});
};
