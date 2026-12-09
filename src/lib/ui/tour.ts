/*
 * The tour of an open event: what it points at and says, and where its card goes. The pieces of
 * the page it points at name the steps they're for in a `data-tour` attribute (several, with
 * spaces between, when more than one step points at the same piece); a step whose piece isn't on
 * screen (no heatmap on a phone, no "add your times" on the demo) is left out. That's also how a
 * step is kept for the people it applies to: the page only names it for them.
 *
 * There are two parts. `STEPS` is the tour everyone gets. `ADMIN_STEPS` covers what an event's
 * owner and admins can do, and is offered to them at the end of the first, or on its own from the
 * Manage menu.
 */

export type TourSide = 'top' | 'bottom' | 'left' | 'right';

export interface TourStep {
	/** The `data-tour` value of what the step points at. */
	target: string;
	title: string;
	/** `{Tap}` and `{tap}` become "Click" or "Tap", whichever the device does (see `fill`). */
	body: string;
	/** The foldable section the target is in (its toggle's `data-tour-toggle`), opened for the tour. */
	section?: string;
	/** The side of the target the card takes when there's room. */
	side?: TourSide;
}

export const STEPS: readonly TourStep[] = [
	// Takes the place of the next step on an imported poll, for someone who isn't in it yet as far
	// as the app can tell: their times may already be there under their name.
	{
		target: 'claim',
		title: 'Claim your times',
		body: 'This event was imported from When2Meet. If you answered there, {tap} Add your times and enter your name exactly as it’s listed. Signed in, that ties those times to your account.',
		side: 'right'
	},
	{
		target: 'respond',
		title: 'Add your times',
		body: 'Mark when you’re free right on the heatmap, or change it later. No account needed.',
		side: 'right'
	},
	{
		target: 'person',
		section: 'people',
		title: 'Set who has to be there',
		body: 'Everyone starts as Required. {Tap} a role to switch it to Optional, then Skipped.',
		side: 'right'
	},
	{
		target: 'groups',
		section: 'people',
		title: 'Plan for part of the list',
		body: 'Check a few people and choose Just them. Save them as a group to come back to.',
		side: 'right'
	},
	{
		target: 'heatmap',
		title: 'Read the heatmap',
		body: 'The stronger the green, the more people are free. {Tap} any time to see who can make it.',
		side: 'left'
	},
	{
		target: 'length',
		section: 'best',
		title: 'Set the meeting length',
		body: 'Choose how long you’ll meet and how often each week. The best times update as you go.',
		side: 'left'
	},
	{
		target: 'results',
		section: 'best',
		title: 'Pick a time',
		body: 'Times everyone can make come first, then times all required people can. Open one to add it to your calendar or copy a link.',
		side: 'left'
	},
	{
		target: 'share',
		title: 'Share the answer',
		body: 'Copy a link that opens this event set up your way, or the best times as text for a chat or email.',
		side: 'bottom'
	}
];

export const ADMIN_STEPS: readonly TourStep[] = [
	{
		target: 'admin-remove',
		section: 'people',
		title: 'Remove people',
		body: 'Check one or more people in the list and Remove appears here. It deletes their times and password; anyone can add the name again.',
		side: 'right'
	},
	// The owner's alone.
	{
		target: 'admin-choose',
		section: 'people',
		title: 'Choose admins',
		body: 'Check one person and choose Make admin. Admins can remove people and update the event, but not delete it or hand it on. Only a name tied to an account can be an admin.',
		side: 'right'
	},
	// An imported poll's.
	{
		target: 'admin-update',
		title: 'Update from When2Meet',
		body: 'Manage brings in people and times added to the poll since it was imported. Times changed here stay as they are.',
		side: 'bottom'
	},
	// The owner's alone.
	{
		target: 'admin-owner',
		title: 'Transfer or delete the event',
		body: 'Manage also hands the event to someone whose name is tied to an account, or deletes it along with everyone’s times.',
		side: 'bottom'
	},
	// An admin's.
	{
		target: 'admin-leave',
		title: 'Step down as admin',
		body: 'Manage is where you give the role up. You keep your times, and only the owner can make you an admin again.',
		side: 'bottom'
	}
];

/** Which part of the tour to run. */
export type TourPart = 'main' | 'admin';

/** A step's text for this device: fingers tap, mice click. */
export const fill = (text: string, touch: boolean): string =>
	text.replaceAll('{Tap}', touch ? 'Tap' : 'Click').replaceAll('{tap}', touch ? 'tap' : 'click');

export interface Size {
	width: number;
	height: number;
}

export interface Box extends Size {
	left: number;
	top: number;
}

/** Space between the target and its highlight, and between the highlight and the screen's edge. */
const PAD = 6;
const INSET = 4;
/** Space between the highlight and the card, and between the card and the screen's edge. */
const GAP = 12;
const EDGE = 8;

/**
 * The highlight around a target: a little larger than it, and kept on screen, so one taller than
 * the window (a long list) is lit as far as it shows. Null when none of it is on screen.
 */
export const highlight = (target: Box, view: Size): Box | null => {
	const left = Math.max(target.left - PAD, INSET);
	const top = Math.max(target.top - PAD, INSET);
	const right = Math.min(target.left + target.width + PAD, view.width - INSET);
	const bottom = Math.min(target.top + target.height + PAD, view.height - INSET);
	return right > left && bottom > top
		? { left, top, width: right - left, height: bottom - top }
		: null;
};

const FALLBACK: readonly TourSide[] = ['bottom', 'right', 'left', 'top'];
const OPPOSITE: Record<TourSide, TourSide> = {
	top: 'bottom',
	bottom: 'top',
	left: 'right',
	right: 'left'
};

/**
 * Where the card goes: beside the highlight, on the preferred side if it fits there, else the
 * side across from it (which covers the same neighbors the preferred side would have spared),
 * else whichever side has room, always wholly on screen. When no side has room (the highlight
 * fills the window), it sits over the bottom of the highlight instead.
 */
export const place = (
	around: Box,
	card: Size,
	view: Size,
	prefer: TourSide = 'bottom'
): { left: number; top: number } => {
	const clampX = (x: number) => Math.max(EDGE, Math.min(x, view.width - card.width - EDGE));
	const clampY = (y: number) => Math.max(EDGE, Math.min(y, view.height - card.height - EDGE));
	const right = around.left + around.width;
	const bottom = around.top + around.height;
	const room: Record<TourSide, number> = {
		top: around.top - card.height,
		bottom: view.height - bottom - card.height,
		left: around.left - card.width,
		right: view.width - right - card.width
	};
	const side = [prefer, OPPOSITE[prefer], ...FALLBACK].find((s) => room[s] >= GAP + EDGE);
	const centered = clampX(around.left + (around.width - card.width) / 2);
	switch (side) {
		case 'top':
			return { left: centered, top: around.top - GAP - card.height };
		case 'bottom':
			return { left: centered, top: bottom + GAP };
		case 'left':
			return { left: around.left - GAP - card.width, top: clampY(around.top) };
		case 'right':
			return { left: right + GAP, top: clampY(around.top) };
		default:
			return { left: centered, top: clampY(bottom - card.height - GAP) };
	}
};
