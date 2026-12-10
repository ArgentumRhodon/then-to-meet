import { json } from '@sveltejs/kit';
import { EventLoadError, getEvent } from '$lib/server/w2m';
import { isEventId } from '$lib/w2m/id';
import type { RequestHandler } from './$types';

const NO_STORE = { 'cache-control': 'no-store' };

const fail = (status: number, message: string) => json({ message }, { status, headers: NO_STORE });

/**
 * A When2Meet poll, fetched and parsed, for the browser to import or to bring an imported copy up
 * to date with (and the demo, which is made the same way). ThenToMeet's own events aren't served
 * here: the browser reads those from Firestore itself. `?fresh=1` skips the short server cache.
 */
export const GET: RequestHandler = async ({ params, fetch, url }) => {
	const { id } = params;
	if (!isEventId(id)) return fail(400, "That doesn't look like a When2Meet link.");

	try {
		const event = await getEvent(id, fetch, { fresh: url.searchParams.has('fresh') });
		return json(event, { headers: NO_STORE });
	} catch (e) {
		if (e instanceof EventLoadError) return fail(e.status, e.message);
		return fail(500, 'Something went wrong loading that poll. Try again.');
	}
};
