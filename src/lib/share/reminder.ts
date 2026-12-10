import { formatList } from '$lib/analysis/format';
import type { Person, W2MEvent } from '$lib/types';
import { DEMO_ID } from '$lib/w2m/id';

/**
 * A friendly nudge for people who joined the event but never marked any times. It points at
 * where they'd add them: `ownLink`, this event on ThenToMeet. The demo has nowhere to send them.
 */
export const buildReminder = (event: W2MEvent, people: Person[], ownLink = ''): string => {
	const who = formatList(people.map((p) => p.name));
	const url = event.id === DEMO_ID ? '' : ownLink;
	return (
		`Hi ${who}! You joined “${event.title}” but haven’t marked ` +
		`any times yet. Could you add yours?${url ? ` ${url}` : ''}`
	);
};
