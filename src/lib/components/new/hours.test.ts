import { describe, expect, it } from 'vitest';
import { parseHour } from './hours';

describe('reading a typed hour', () => {
	it('reads 12-hour and 24-hour times', () => {
		expect(parseHour('9 AM', 'start', 17)).toBe(9);
		expect(parseHour('9am', 'start', 17)).toBe(9);
		expect(parseHour('9:00 p.m.', 'end', 9)).toBe(21);
		expect(parseHour('12 PM', 'start', 17)).toBe(12);
		expect(parseHour('17:00', 'end', 9)).toBe(17);
		expect(parseHour('1700', 'end', 9)).toBe(17);
		expect(parseHour('noon', 'end', 9)).toBe(12);
	});

	it('puts midnight at whichever end it’s typed into', () => {
		expect(parseHour('midnight', 'start', 17)).toBe(0);
		expect(parseHour('Midnight', 'end', 9)).toBe(24);
		expect(parseHour('12 AM', 'start', 17)).toBe(0);
		expect(parseHour('12am', 'end', 9)).toBe(24);
		expect(parseHour('0', 'end', 9)).toBe(24);
		expect(parseHour('24', 'end', 9)).toBe(24);
		expect(parseHour('24', 'start', 17)).toBeNull();
	});

	it('reads a bare hour as the one that makes a day', () => {
		expect(parseHour('5', 'end', 9)).toBe(17);
		expect(parseHour('11', 'end', 8)).toBe(11);
		expect(parseHour('8', 'start', 17)).toBe(8);
	});

	it('rounds minutes to the hour', () => {
		expect(parseHour('9:30', 'start', 17)).toBe(10);
		expect(parseHour('9:15 am', 'start', 17)).toBe(9);
	});

	it('refuses what isn’t a time', () => {
		expect(parseHour('', 'start', 17)).toBeNull();
		expect(parseHour('soon', 'start', 17)).toBeNull();
		expect(parseHour('13 pm', 'start', 17)).toBeNull();
		expect(parseHour('9:75', 'start', 17)).toBeNull();
		expect(parseHour('25', 'end', 9)).toBeNull();
	});
});
