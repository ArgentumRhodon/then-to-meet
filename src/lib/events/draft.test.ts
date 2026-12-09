import { describe, expect, it } from 'vitest';
import type { W2MEvent } from '$lib/types';
import { applyDraft } from './draft';

const event = {
	id: 'e',
	title: 'T',
	slotSeconds: 900,
	slots: [
		{ time: 100, available: [0, 1] },
		{ time: 200, available: [1] },
		{ time: 300, available: [] }
	],
	people: [
		{ id: 0, name: 'Ada' },
		{ id: 1, name: 'Bo Chen' }
	],
	noTimes: [{ id: 2, name: 'Cy' }]
} as unknown as W2MEvent;

const who = (e: W2MEvent) => ({
	people: e.people.map((p) => p.name),
	noTimes: e.noTimes.map((p) => p.name)
});

describe('an unsaved draft of someone’s times', () => {
	it('replaces the times of the person whose name it is', () => {
		const {
			event: out,
			personId,
			isNew
		} = applyDraft(event, {
			name: ' bo  chen',
			times: new Set([300])
		});
		expect([personId, isNew]).toEqual([1, false]);
		expect(out.slots.map((s) => s.available)).toEqual([[0], [], [1]]);
		expect(who(out).people).toEqual(['Ada', 'Bo Chen']);
	});

	it('adds someone new at an id nobody has', () => {
		const {
			event: out,
			personId,
			isNew
		} = applyDraft(event, {
			name: 'Dee',
			times: new Set([100])
		});
		expect([personId, isNew]).toEqual([3, true]);
		expect(out.slots[0].available).toEqual([0, 1, 3]);
		expect(who(out).people).toEqual(['Ada', 'Bo Chen', 'Dee']);
	});

	it('moves people between having times and not as their marks come and go', () => {
		expect(who(applyDraft(event, { name: 'Cy', times: new Set([200]) }).event)).toEqual({
			people: ['Ada', 'Bo Chen', 'Cy'],
			noTimes: []
		});
		expect(who(applyDraft(event, { name: 'Ada', times: new Set() }).event)).toEqual({
			people: ['Bo Chen'],
			noTimes: ['Cy', 'Ada']
		});
	});

	it('calls a nameless draft Someone new', () => {
		expect(who(applyDraft(event, { name: '  ', times: new Set([100]) }).event).people).toContain(
			'Someone new'
		);
	});

	it('leaves the event itself alone', () => {
		applyDraft(event, { name: 'Ada', times: new Set([300]) });
		expect(event.slots[0].available).toEqual([0, 1]);
	});
});
