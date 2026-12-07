import { responseKey } from '$lib/events/model';
import type { Person, W2MEvent } from '$lib/types';

/**
 * Who "you" are in an event: the entry your account responded under, or else the one with the
 * name you used on this visit (`lastName`). Undefined when you haven't responded, or when there's
 * no telling, as for someone signed out who responded on an earlier visit.
 */
export const findYou = (
	event: W2MEvent,
	uid: string | null | undefined,
	lastName: string
): Person | undefined => {
	const all = [...event.people, ...event.noTimes];
	const mine = uid ? all.find((p) => p.uid === uid) : undefined;
	if (mine) return mine;
	const key = lastName.trim() ? responseKey(lastName) : '';
	return key ? all.find((p) => responseKey(p.name) === key) : undefined;
};
