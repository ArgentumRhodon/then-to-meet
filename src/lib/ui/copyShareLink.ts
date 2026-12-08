import { accounts } from '$lib/state/accounts.svelte';
import { app } from '$lib/state/app.svelte';
import { shortPath } from '$lib/share/short';
import type { TimeRange } from '$lib/types';
import { copyText, toast, writeClipboard } from './toast.svelte';

/**
 * Whether this visit's one offer of a shorter link has been made on a copy's toast. Once is
 * enough to say it exists; after that the Share menu still does, without a button to dismiss on
 * every copy.
 */
let offered = false;

/**
 * Signs in, then swaps the long link just copied for the short one. A browser may refuse a copy
 * this long after the click that asked for it, and then the next copy is the short one.
 */
const shortenAfterSignIn = async (origin: string, picks: TimeRange[]): Promise<void> => {
	if (!(await accounts.signIn())) return;
	const link = await app.shortShareLink(origin, picks);
	const short = link.startsWith(origin + shortPath(''));
	if (short && (await writeClipboard(link))) toast.show('Short link copied');
	else toast.show('Signed in. Copy the link again for the short one.');
};

/**
 * Copies the link that opens this event with these times picked (the selected ones, unless
 * given): the short one for someone signed in, the long one otherwise. The first long one of a
 * visit comes with a button on its toast to sign in and get the short one instead; that toast
 * says just "Link copied", so message and button fit on one line on a phone.
 */
export const copyShareLink = async (
	origin: string,
	confirmation: string,
	picks: TimeRange[] = app.selection
): Promise<void> => {
	const offer = !offered && app.shorterLinkOffer(origin, picks) !== null;
	const copied = await copyText(
		app.shortShareLink(origin, picks),
		offer ? 'Link copied' : confirmation,
		offer
			? { label: 'Sign in to shorten', run: () => void shortenAfterSignIn(origin, picks) }
			: null
	);
	// Only an offer that was shown counts: a copy the browser refused showed none.
	if (copied && offer) offered = true;
};
