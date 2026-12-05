import { formatList } from '$lib/analysis/format';
import type { Person, W2MEvent } from '$lib/types';
import { DEMO_ID, eventUrl } from '$lib/w2m/id';

/**
 * A friendly nudge for people who signed in to the poll but never marked any times. It points at
 * where they'd add them: When2Meet for its polls, and `ownLink` (this event on ThenToMeet) for
 * ThenToMeet's own events, which When2Meet has never heard of.
 */
export const buildReminder = (event: W2MEvent, people: Person[], ownLink = ''): string => {
	const who = formatList(people.map((p) => p.name));
	const native = event.source === 'thentomeet';
	const url = event.id === DEMO_ID ? '' : native ? ownLink : eventUrl(event.id);
	const where = native ? 'You joined' : 'You signed in to';
	return (
		`Hi ${who}! ${where} “${event.title}”${native ? '' : ' on When2Meet'} but haven’t marked ` +
		`any times yet. Could you add yours?${url ? ` ${url}` : ''}`
	);
};
