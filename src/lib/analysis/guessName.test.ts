import { describe, expect, it } from 'vitest';
import type { Person } from '$lib/types';
import { guessRosterName, nameScore } from './guessName';

const roster = (...names: (string | [string, string])[]) => ({
	people: names.map((n, i): Person =>
		typeof n === 'string' ? { id: i, name: n } : { id: i, name: n[0], uid: n[1] }
	),
	noTimes: []
});

const guess = (account: string, ...names: (string | [string, string])[]) =>
	guessRosterName(roster(...names), account)?.name;

describe('guessing who an account is on an imported roster', () => {
	it('finds the same name, however it was typed', () => {
		expect(guess('Ada Lovelace', 'Bo Chen', 'ada  lovelace')).toBe('ada  lovelace');
		expect(guess('Ada Lovelace', 'Bo Chen', 'AdaLovelace')).toBe('AdaLovelace');
		expect(guess('José Núñez', 'Bo', 'jose nunez')).toBe('jose nunez');
	});

	it('finds a first name alone', () => {
		expect(guess('Ada Lovelace', 'Bo Chen', 'Ada')).toBe('Ada');
	});

	it('prefers the closest of several', () => {
		expect(guess('Ada Lovelace', 'Ada', 'Ada L')).toBe('Ada L');
		expect(guess('Ada Lovelace', 'Ada', 'Ada L.', 'Ada Lovelace')).toBe('Ada Lovelace');
		// A surname that isn't the account's counts against a name.
		expect(guess('Ada Lovelace', 'Ada Smith', 'Ada')).toBe('Ada');
		expect(guess('Ada Lovelace', 'Ada S', 'Ada')).toBe('Ada');
	});

	it('takes a shortened name', () => {
		expect(guess('Alexander Hamilton', 'Bo', 'Alex')).toBe('Alex');
	});

	it('doesn’t guess between equal matches', () => {
		expect(guess('Ada Lovelace', 'Ada S', 'Ada T')).toBeUndefined();
		expect(guess('Ada', 'Ada Lovelace', 'Ada Smith')).toBeUndefined();
	});

	it('doesn’t guess without a word in common', () => {
		expect(guess('Ada Lovelace', 'Bo Chen', 'L')).toBeUndefined();
		expect(guess('Ada Lovelace', 'Al')).toBeUndefined();
		expect(guess('', 'Ada')).toBeUndefined();
	});

	it('skips names another account has taken', () => {
		expect(guess('Ada Lovelace', ['Ada Lovelace', 'u-1'], 'Ada')).toBe('Ada');
		expect(guess('Ada Lovelace', ['Ada', 'u-1'])).toBeUndefined();
	});

	it('scores initials only alongside a word in common', () => {
		expect(nameScore('Ada Lovelace', 'A L')).toBe(0);
		expect(nameScore('Ada Lovelace', 'A Lovelace')).toBeGreaterThan(
			nameScore('Ada Lovelace', 'Lovelace')
		);
	});
});
