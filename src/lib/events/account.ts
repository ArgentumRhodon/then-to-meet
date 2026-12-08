import {
	collection,
	deleteDoc,
	doc,
	getDocs,
	query,
	where,
	writeBatch,
	type Firestore
} from 'firebase/firestore';
import type { SessionUser } from '$lib/firebase/user';
import { deleteEvent, leaveEvent, setAdmin } from './manage';
import { responseKey, type EventDoc, type ResponseDoc } from './model';

/*
 * Deleting an account's data, which is everything in Firestore that's the account's own: the
 * events it owns (with everyone's times, as deleting one always does), the times it added to
 * other people's events, and its saved settings. firestore.rules already allow each of these to
 * the account itself, so this only does them in the order they need. The sign-in itself is
 * Firebase Authentication's, and is deleted by whoever calls this (`accounts.deleteAccount`).
 *
 * What stays, because it was never only the account's:
 * - A name that was in an event before the account took it over (an imported person, say). It
 *   was the event's first, so it stays as the owner's or an admin's to remove (see `leaveEvent`).
 * - Short links, which don't record who made them.
 */

/** Firestore writes at most 500 documents per batch. */
const BATCH = 400;

/** The events an account is part of, which is what `memberUids` is for. */
const eventsOf = (db: Firestore, uid: string) =>
	getDocs(query(collection(db, 'events'), where('memberUids', 'array-contains', uid)));

export interface AccountHoldings {
	/** Events the account owns: deleting the account deletes them, for everyone. */
	owned: number;
	/** Other people's events the account is part of. */
	joined: number;
}

/** What an account has, to say before it's deleted. */
export const accountHoldings = async (db: Firestore, uid: string): Promise<AccountHoldings> => {
	const events = await eventsOf(db, uid);
	const owned = events.docs.filter((d) => (d.data() as EventDoc).ownerId === uid).length;
	return { owned, joined: events.size - owned };
};

export interface DeletionReport {
	/** Events deleted, the ones the account owned. */
	events: number;
	/** Entries the account had added to other events, now removed. */
	left: number;
	/** Entries left where they were: names that were there before the account took them over. */
	kept: number;
}

/** Steps down as an admin and takes the account's own entries out of someone else's event. */
const leaveAll = async (
	db: Firestore,
	user: SessionUser,
	eventId: string,
	event: EventDoc
): Promise<Pick<DeletionReport, 'left' | 'kept'>> => {
	// First, so the entries below are removed as the account's own and it comes off the members.
	if (event.adminUids?.includes(user.uid)) await setAdmin(db, eventId, user.uid, false);
	const entries = await getDocs(
		query(collection(db, 'events', eventId, 'responses'), where('uid', '==', user.uid))
	);
	let left = 0;
	let kept = 0;
	for (const entry of entries.docs) {
		const { name, claimed } = entry.data() as ResponseDoc;
		// `leaveEvent` finds an entry by its name; one kept under another key was imported.
		if (claimed || responseKey(name) !== entry.id) {
			kept++;
			continue;
		}
		if (await leaveEvent(db, user, eventId, name)) left++;
	}
	return { left, kept };
};

/**
 * Deletes everything in Firestore that belongs to an account. Throws if any part fails, with
 * what was done before it already done; running it again carries on from there.
 */
export const deleteAccountData = async (
	db: Firestore,
	user: SessionUser
): Promise<DeletionReport> => {
	const report: DeletionReport = { events: 0, left: 0, kept: 0 };
	const events = await eventsOf(db, user.uid);
	for (const found of events.docs) {
		const event = found.data() as EventDoc;
		if (event.ownerId === user.uid) {
			await deleteEvent(db, found.id);
			report.events++;
			continue;
		}
		const { left, kept } = await leaveAll(db, user, found.id, event);
		report.left += left;
		report.kept += kept;
	}

	// Last, so nothing above can save a setting back after its document is gone.
	const saved = await getDocs(collection(db, 'users', user.uid, 'events'));
	for (let i = 0; i < saved.docs.length; i += BATCH) {
		const batch = writeBatch(db);
		for (const d of saved.docs.slice(i, i + BATCH)) batch.delete(d.ref);
		await batch.commit();
	}
	await deleteDoc(doc(db, 'users', user.uid));
	return report;
};
