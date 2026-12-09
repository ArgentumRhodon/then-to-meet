import type { Person, W2MEvent } from '$lib/types';

/*
 * Who an account probably is on an imported poll's roster, from the account's name. People on
 * When2Meet type their names however they like ("Ada", "ada l", "Ada Lovelace", "AdaLovelace"),
 * so names are compared word by word: a word in common counts most, a word that starts the other
 * ("Ada" and "Adaline") less, and an initial ("L" or "L.") only alongside a word in common. A word
 * on the roster that matches nothing in the account's name ("Ada Smith" for Ada Lovelace) counts
 * against it. The best score wins; a tie, or no word in common at all, is no guess.
 */

const EXACT = 10;
const PREFIX = 6;
const INITIAL = 3;
const STRAY = -4;
/** Every word, in order, run together: "AdaLovelace" for Ada Lovelace. */
const WHOLE = 100;

/** Lowercase words without accents or punctuation. */
export const nameWords = (name: string): string[] =>
	name
		.normalize('NFKD')
		.replace(/\p{M}/gu, '')
		.toLowerCase()
		.split(/[^\p{L}\p{N}]+/u)
		.filter(Boolean);

/** How well a name on the roster fits the account's name; 0 or less is no fit. */
export const nameScore = (accountName: string, rosterName: string): number => {
	const mine = nameWords(accountName);
	const theirs = nameWords(rosterName);
	if (!mine.length || !theirs.length) return 0;
	if (mine.join('') === theirs.join('')) return WHOLE;

	const used = new Set<number>();
	const take = (test: (word: string) => boolean): boolean => {
		const i = mine.findIndex((word, i) => !used.has(i) && test(word));
		if (i < 0) return false;
		used.add(i);
		return true;
	};

	let score = 0;
	let common = false;
	const initials: string[] = [];
	for (const word of theirs) {
		if (word.length === 1) {
			// Initials wait until the full words have taken theirs, so "A Lovelace" still lines up.
			initials.push(word);
		} else if (take((w) => w === word)) {
			score += EXACT;
			common = true;
		} else if (
			take(
				(w) => Math.min(w.length, word.length) >= 3 && (w.startsWith(word) || word.startsWith(w))
			)
		) {
			score += PREFIX;
			common = true;
		} else {
			score += STRAY;
		}
	}
	for (const letter of initials) score += take((w) => w[0] === letter) ? INITIAL : STRAY;

	return common ? score : 0;
};

/**
 * The person on the roster the account's name fits best, or undefined when none fits or the best
 * fit is shared. Only names no account has taken are considered.
 */
export const guessRosterName = (
	event: Pick<W2MEvent, 'people' | 'noTimes'>,
	accountName: string | null | undefined
): Person | undefined => {
	if (!accountName?.trim()) return undefined;
	let best: Person | undefined;
	let bestScore = 0;
	let tied = false;
	for (const person of [...event.people, ...event.noTimes]) {
		if (person.uid) continue;
		const score = nameScore(accountName, person.name);
		if (score <= 0) continue;
		if (score > bestScore) {
			best = person;
			bestScore = score;
			tied = false;
		} else if (score === bestScore) {
			tied = true;
		}
	}
	return tied ? undefined : best;
};
