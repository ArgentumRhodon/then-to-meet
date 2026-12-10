import type { W2MEvent } from '$lib/types';
import { responseKey } from './model';

/**
 * Times someone is marking on the heatmap and hasn't saved yet: the name they're under, and the
 * slot start times (Unix seconds) they've marked. Kept as times, not slot positions, so a live
 * update that changes the event's slots can't shift them.
 */
export interface Draft {
	name: string;
	times: ReadonlySet<number>;
}

/**
 * The event as it would be with the draft saved, so the heatmap and best times can show its effect
 * as it's made. The name decides who it is, as saving would: a name already there replaces that
 * person's times; a new one is someone new, at an id no one has. A blank name is someone new
 * too, and is listed as "Someone new" until it has one.
 */
export const applyDraft = (
	event: W2MEvent,
	draft: Draft
): { event: W2MEvent; personId: number; isNew: boolean } => {
	const key = draft.name.trim() ? responseKey(draft.name) : '';
	const everyone = [...event.people, ...event.noTimes];
	const existing = key ? everyone.find((p) => responseKey(p.name) === key) : undefined;
	const personId = existing?.id ?? Math.max(-1, ...everyone.map((p) => p.id)) + 1;
	const person = existing ?? { id: personId, name: draft.name.trim() || 'Someone new' };
	const others = (list: typeof everyone) => list.filter((p) => p.id !== personId);

	let marked = false;
	const slots = event.slots.map((slot) => {
		const available = slot.available.filter((id) => id !== personId);
		if (draft.times.has(slot.time)) {
			available.push(personId);
			marked = true;
		}
		return { ...slot, available };
	});
	return {
		event: {
			...event,
			slots,
			people: marked ? [...others(event.people), person] : others(event.people),
			noTimes: marked ? others(event.noTimes) : [...others(event.noTimes), person]
		},
		personId,
		isNew: !existing
	};
};
