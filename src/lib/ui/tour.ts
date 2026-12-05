/*
 * The tour of an open event: what it points at and says, and where its card goes. The pieces of
 * the page it points at carry a matching `data-tour` attribute; a step whose piece isn't on screen
 * (no heatmap on a phone, no "add your times" on a When2Meet poll) is left out.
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
	{
		target: 'respond',
		title: 'Add your times',
		body: 'Part of this event? This is where you add or change when you’re free. No account needed.',
		side: 'right'
	},
	{
		target: 'person',
		section: 'people',
		title: 'Choose who has to be there',
		body: 'Everyone starts as Required. {Tap} a role to make someone Optional (nice to have) or Skipped (left out).',
		side: 'right'
	},
	{
		target: 'groups',
		section: 'people',
		title: 'Narrow it to a group',
		body: 'Planning for part of the list? Check the people you want and choose Just them, or save them as a group to switch back to later.',
		side: 'right'
	},
	{
		target: 'heatmap',
		title: 'See when people are free',
		body: 'Each cell’s color shows how many people are free then, on the scale at the top. {Tap} a cell to check a time of your own and see who can make it.',
		side: 'left'
	},
	{
		target: 'length',
		section: 'best',
		title: 'Describe the meeting',
		body: 'Set how long it runs and how many times a week you’ll meet. The best times update right away.',
		side: 'left'
	},
	{
		target: 'results',
		section: 'best',
		title: 'Pick a time',
		body: 'Times that work for everyone come first, then ones that work for all required people. Open one to see who’s free and add it to your calendar.',
		side: 'left'
	},
	{
		target: 'share',
		title: 'Share what you found',
		body: 'Copy a link that opens this event with your roles and meeting length, or a summary of the best times to paste into a chat or email.',
		side: 'bottom'
	}
];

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
