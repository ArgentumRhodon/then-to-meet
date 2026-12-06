import { describe, expect, it } from 'vitest';
import { canShorten, CODE_LENGTH, isShortCode, MAX_QUERY, shortCode, shortPath } from './short';
import { shareSearch } from './url';

describe('short link codes', () => {
	it('gives a query the same URL-safe code every time, and other queries other codes', async () => {
		const code = await shortCode('?e=123-abc&d=60');
		expect(code).toHaveLength(CODE_LENGTH);
		expect(isShortCode(code)).toBe(true);
		expect(await shortCode('?e=123-abc&d=60')).toBe(code);
		expect(await shortCode('?e=123-abc&d=90')).not.toBe(code);
		expect(shortPath(code)).toBe(`/s/${code}`);
	});

	it('matches the code firestore.rules works out: the hash in URL-safe base64, cut short', async () => {
		// SHA-256 of "?e=123-abc&d=60" in base64 starts "KB5YQ+so", whose "+" becomes "-".
		expect(await shortCode('?e=123-abc&d=60')).toBe('KB5YQ-so');
	});

	it('tells codes from other things', () => {
		expect(isShortCode('Ab3_-9xQ')).toBe(true);
		expect(isShortCode('Ab3dE9x')).toBe(false);
		expect(isShortCode('Ab3dE9xQ1')).toBe(false);
		expect(isShortCode('Ab3dE9x/')).toBe(false);
	});
});

describe('what a short link can stand for', () => {
	it('takes every kind of link the app writes', () => {
		const search = shareSearch({
			id: '37770496-Q54T9',
			duration: 60,
			roles: { 1: 'optional', 4: 'skip', 5: 'skip', 6: 'skip' },
			people: [1, 2, 3, 4, 5, 6],
			group: 'Café crew & co. (día 2)',
			picks: [
				{ start: 1_800_000_000, end: 1_800_005_400 },
				{ start: 1_800_172_800, end: 1_800_176_400 }
			],
			perWeek: 2,
			zone: 'America/Argentina/Buenos_Aires'
		});
		expect(canShorten(search)).toBe(true);
		expect(canShorten(shareSearch({ id: 'AbCdEfGhIjKlMnOpQrSt', duration: 30, roles: {} }))).toBe(
			true
		);
	});

	it('refuses anything else, so a short link can only lead to an event here', () => {
		expect(canShorten('')).toBe(false);
		expect(canShorten('?d=60')).toBe(false);
		expect(canShorten('e=123-abc')).toBe(false);
		expect(canShorten('//elsewhere.example/?e=123-abc')).toBe(false);
		expect(canShorten('?e=123-abc&g=<script>')).toBe(false);
		expect(canShorten('?e=123-abc&g=a b')).toBe(false);
		expect(canShorten('?e=123-abc#top')).toBe(false);
		expect(canShorten(`?e=123-abc&g=${'x'.repeat(MAX_QUERY)}`)).toBe(false);
	});
});
