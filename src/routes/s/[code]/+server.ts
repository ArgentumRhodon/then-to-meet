import { error } from '@sveltejs/kit';
import { LinkLookupError, lookUpLink } from '$lib/server/links';
import type { RequestHandler } from './$types';

/**
 * A short link: sends whoever opens it (people and link unfurlers alike) on to the share link it
 * stands for, which is this site's own page with the query string that was kept.
 */
export const GET: RequestHandler = async ({ params }) => {
	let query: string | null;
	try {
		query = await lookUpLink(params.code);
	} catch (e) {
		if (!(e instanceof LinkLookupError)) throw e;
		// Shows up in the host's function logs; the page only says it failed.
		console.error('Short link lookup failed', e);
		error(503, 'Couldn’t open that link just now. Try again in a moment.');
	}
	if (!query) error(404, 'That link doesn’t lead anywhere. Ask for a new one.');

	return new Response(null, {
		status: 307,
		headers: {
			// Always this site's own page: a kept query starts with `?` (see `canShorten`).
			location: `/${query}`,
			// A code only ever stands for one link, so the CDN can answer for it from then on.
			'cache-control': 'public, max-age=3600, s-maxage=86400'
		}
	});
};
