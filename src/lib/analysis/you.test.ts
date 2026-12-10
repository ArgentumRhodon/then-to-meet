import { describe, expect, it } from 'vitest';
import type { W2MEvent } from '$lib/types';
import { findYou } from './you';

const event = {
	people: [
		{ id: 1, name: 'Ada', uid: 'u-ada' },
		{ id: 2, name: 'Bo Chen' }
	],
	noTimes: [{ id: 3, name: 'Cy', uid: 'u-cy' }]
} as W2MEvent;

describe('who you are in an event', () => {
	it('is the entry your account responded under, with or without times', () => {
		expect(findYou(event, 'u-ada', '')?.id).toBe(1);
		expect(findYou(event, 'u-cy', '')?.id).toBe(3);
	});

	it('is otherwise the name you used on this visit, however it was typed', () => {
		expect(findYou(event, null, '  bo  chen ')?.id).toBe(2);
		// An account that hasn't responded itself, but added times under a name just now.
		expect(findYou(event, 'u-someone', 'Bo Chen')?.id).toBe(2);
	});

	it('goes by the account before the name', () => {
		expect(findYou(event, 'u-ada', 'Bo Chen')?.id).toBe(1);
	});

	it('is nobody when you haven’t responded, or there’s no telling', () => {
		expect(findYou(event, null, '')).toBeUndefined();
		expect(findYou(event, 'u-someone', '')).toBeUndefined();
		expect(findYou(event, null, 'Dee')).toBeUndefined();
	});
});
