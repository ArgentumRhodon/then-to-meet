import { describe, expect, it } from 'vitest';
import { ADMIN_STEPS, fill, highlight, place, STEPS } from './tour';

const view = { width: 1000, height: 800 };
const card = { width: 300, height: 150 };

describe('STEPS', () => {
	it('gives each step a name of its own, across both parts', () => {
		const targets = [...STEPS, ...ADMIN_STEPS].map((step) => step.target);
		expect(new Set(targets).size).toBe(targets.length);
	});

	it('names steps in single words, so a piece of the page can list several', () => {
		for (const { target } of [...STEPS, ...ADMIN_STEPS]) expect(target).toMatch(/^[a-z-]+$/);
	});

	it('keeps each step short enough to read at a glance', () => {
		for (const { title, body } of [...STEPS, ...ADMIN_STEPS]) {
			expect(title.length).toBeLessThanOrEqual(32);
			expect(body.split(/\s+/).length).toBeLessThanOrEqual(36);
		}
	});
});

describe('fill', () => {
	it('says click for a mouse and tap for a finger, keeping the capital', () => {
		expect(fill('{Tap} a role, then {tap} again.', false)).toBe('Click a role, then click again.');
		expect(fill('{Tap} a role, then {tap} again.', true)).toBe('Tap a role, then tap again.');
	});

	it('leaves other text alone', () => {
		expect(fill('No account needed.', true)).toBe('No account needed.');
	});
});

describe('highlight', () => {
	it('is a little larger than the target', () => {
		expect(highlight({ left: 100, top: 100, width: 200, height: 50 }, view)).toEqual({
			left: 94,
			top: 94,
			width: 212,
			height: 62
		});
	});

	it('stops at the edges of the screen', () => {
		expect(highlight({ left: 0, top: 700, width: 1000, height: 400 }, view)).toEqual({
			left: 4,
			top: 694,
			width: 992,
			height: 102
		});
	});

	it('is nothing for a target that is off screen', () => {
		expect(highlight({ left: 100, top: 900, width: 200, height: 50 }, view)).toBeNull();
		expect(highlight({ left: -400, top: 100, width: 200, height: 50 }, view)).toBeNull();
	});
});

describe('place', () => {
	const small = { left: 400, top: 300, width: 200, height: 40 };

	it('goes on the preferred side when it fits, clear of the target', () => {
		expect(place(small, card, view, 'bottom')).toEqual({ left: 350, top: 352 });
		expect(place(small, card, view, 'top')).toEqual({ left: 350, top: 138 });
		expect(place(small, card, view, 'right')).toEqual({ left: 612, top: 300 });
		expect(place(small, card, view, 'left')).toEqual({ left: 88, top: 300 });
	});

	it('takes the side across when the preferred one has no room', () => {
		// Hard against the right edge: no room to its right, so it goes to its left.
		const corner = { left: 900, top: 10, width: 90, height: 30 };
		expect(place(corner, card, view, 'right')).toEqual({ left: 588, top: 10 });
		// A full-width bar at the bottom: only above is left.
		const bar = { left: 0, top: 700, width: 1000, height: 100 };
		expect(place(bar, card, view, 'bottom')).toEqual({ left: 350, top: 538 });
	});

	it('takes any side with room when neither of those has it', () => {
		// Too wide for a card on either side: below it is.
		const wide = { left: 100, top: 10, width: 800, height: 30 };
		expect(place(wide, card, view, 'right')).toEqual({ left: 350, top: 52 });
	});

	it('stays on screen beside a target near an edge', () => {
		const low = { left: 10, top: 760, width: 100, height: 30 };
		const spot = place(low, card, view, 'right');
		expect(spot.left).toBe(122);
		expect(spot.top + card.height).toBeLessThanOrEqual(view.height - 8);
	});

	it('sits over the bottom of a target that fills the screen', () => {
		const all = { left: 4, top: 4, width: 992, height: 792 };
		expect(place(all, card, view, 'left')).toEqual({ left: 350, top: 634 });
	});

	it('never leaves a narrow screen', () => {
		const phone = { width: 320, height: 600 };
		const spot = place({ left: 250, top: 10, width: 60, height: 30 }, card, phone, 'bottom');
		expect(spot).toEqual({ left: 12, top: 52 });
	});
});
