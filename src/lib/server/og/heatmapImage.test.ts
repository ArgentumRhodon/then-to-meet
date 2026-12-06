import { describe, expect, it } from 'vitest';
import { slotAttendance } from '$lib/analysis/bestTimes';
import { sharedView } from '$lib/share/sharedView';
import type { W2MEvent } from '$lib/types';
import { demoEventHtml } from '$lib/w2m/demo';
import { parseEvent } from '$lib/w2m/parse';
import { heatmapSvg, IMAGE_HEIGHT, IMAGE_WIDTH, renderHeatmapImage } from './heatmapImage';

const demo = parseEvent(demoEventHtml(new Date('2026-09-23T12:00:00Z')), 'demo');

const render = (event: W2MEvent, zone = 'America/New_York') => {
	const { grid, roles, featured } = sharedView(event, { id: event.id, zone });
	return renderHeatmapImage({ event, grid, roles, featured });
};

/** Whether it's a PNG, and its width and height, from the header. */
const header = (png: Uint8Array) => {
	const view = new DataView(png.buffer, png.byteOffset);
	return {
		png: String.fromCharCode(...png.slice(1, 4)) === 'PNG',
		size: [view.getUint32(16), view.getUint32(20)]
	};
};

/** Every 15 minutes, all day, for `days` days from `from`, with people free in a pattern. */
const allDay = (days: number, from: number, weekly = false): W2MEvent => ({
	...demo,
	id: 'test',
	weekly,
	slots: Array.from({ length: days * 96 }, (_, i) => ({
		time: from + i * 900,
		available: [1, 2, 3].filter((id) => (i + id) % 5 > 1)
	})),
	people: [1, 2, 3].map((id) => ({ id, name: `Person ${id}` }))
});

describe('renderHeatmapImage', () => {
	it('draws a preview-sized PNG', async () => {
		expect(header(await render(demo))).toEqual({ png: true, size: [IMAGE_WIDTH, IMAGE_HEIGHT] });
	});

	it('fits long days, weekly polls, and many days', async () => {
		// Three weeks of 24-hour days, and a week of them from a weekly poll (Jan 5, 1970, a Monday).
		const long = allDay(21, Date.UTC(2026, 8, 28) / 1000);
		const weekly = allDay(7, Date.UTC(1970, 0, 5) / 1000, true);
		for (const event of [long, weekly]) {
			expect(header(await render(event, 'UTC')).size).toEqual([IMAGE_WIDTH, IMAGE_HEIGHT]);
		}
	});

	it('stripes the slots every required person can make, as the app does', async () => {
		// Pictures in the drawing: the logo, plus the stripes and their legend swatch when there are any.
		// (Text is drawn as outlines, so the legend's words can't be looked for.)
		const pictures = async (optional: number[]) => {
			const share = {
				id: demo.id,
				zone: 'America/New_York',
				roles: Object.fromEntries(optional.map((id) => [id, 'optional' as const]))
			};
			const { grid, roles, featured } = sharedView(demo, share);
			const svg = await heatmapSvg({ event: demo, grid, roles, featured });
			return {
				striped: slotAttendance(demo, roles).partial.some(Boolean),
				count: svg.split('<image').length - 1
			};
		};

		expect(await pictures([])).toEqual({ striped: false, count: 1 });
		// Someone the rest can all meet without, so there are slots to stripe.
		const spare = demo.people.find((p) =>
			slotAttendance(demo, { [p.id]: 'optional' }).partial.some(Boolean)
		)!;
		const some = await pictures([spare.id]);
		expect(some.striped).toBe(true);
		expect(some.count).toBeGreaterThan(2);
	});
});
