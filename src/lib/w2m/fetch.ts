import type { W2MEvent } from '$lib/types';

/**
 * A When2Meet poll as it is now, read through the server (which fetches and parses its page), for
 * importing it or bringing an imported copy up to date. The demo comes the same way. `fresh` skips
 * the server's short cache.
 */
export const fetchPoll = async (id: string, { fresh = false } = {}): Promise<W2MEvent> => {
	let response: Response;
	try {
		response = await fetch(`/api/event/${encodeURIComponent(id)}${fresh ? '?fresh=1' : ''}`);
	} catch {
		throw new Error("Couldn't connect. Check your internet connection and try again.");
	}
	const body = await response.json().catch(() => null);
	if (!response.ok || !body) {
		throw new Error(body?.message ?? 'Something went wrong loading that poll. Try again.');
	}
	return body as W2MEvent;
};
