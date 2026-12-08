import type { Handle } from '@sveltejs/kit';
import { noteOrigin } from '$lib/server/firebase';

/**
 * The pages meant to be found by searching: the start page itself, the form for a new event, and
 * the privacy page.
 */
const isPublicPage = (url: URL): boolean =>
	(url.pathname === '/' && url.search === '') ||
	url.pathname === '/new' ||
	url.pathname === '/privacy';

/**
 * Headers for everything the server sends.
 *
 * - The site is never shown inside another site's frame, where its buttons (delete this event,
 *   remove this person) could be dressed up as something else to click.
 * - An event is as private as its link, so nothing with an event in it is offered to search
 *   engines: a link posted somewhere public shouldn't put the names and times behind it into
 *   search results. Link previews in chats aren't affected; they don't go by this.
 */
export const securityHeaders = (url: URL): Record<string, string> => ({
	'x-frame-options': 'DENY',
	'content-security-policy': "frame-ancestors 'none'",
	'x-content-type-options': 'nosniff',
	'referrer-policy': 'strict-origin-when-cross-origin',
	...(isPublicPage(url) ? {} : { 'x-robots-tag': 'noindex, nofollow' })
});

export const handle: Handle = async ({ event, resolve }) => {
	// For the server's own requests to Firebase, which may be limited to this site's address.
	noteOrigin(event.url.origin);
	const response = await resolve(event);
	const headers = Object.entries(securityHeaders(event.url));
	try {
		for (const [name, value] of headers) response.headers.set(name, value);
		return response;
	} catch {
		// Some responses come with headers that can't be changed; the same response with ones that can.
		const copy = new Response(response.body, response);
		for (const [name, value] of headers) copy.headers.set(name, value);
		return copy;
	}
};
