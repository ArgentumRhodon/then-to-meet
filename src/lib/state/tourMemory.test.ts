import { describe, expect, it } from 'vitest';
import { readLegacy } from '$lib/events/legacy';
import { markToured, wasToured } from './tourMemory';

/** A localStorage stand-in. */
const makeStorage = (items: Record<string, string> = {}) => {
	const data = new Map(Object.entries(items));
	return {
		get length() {
			return data.size;
		},
		key: (i: number) => [...data.keys()][i] ?? null,
		getItem: (key: string) => data.get(key) ?? null,
		setItem: (key: string, value: string) => void data.set(key, value)
	};
};

const broken = {
	getItem: () => {
		throw new Error('storage is off');
	},
	setItem: () => {
		throw new Error('storage is full');
	}
};

describe('tour memory', () => {
	it('starts out not toured, and remembers once marked', () => {
		const storage = makeStorage();
		expect(wasToured(storage)).toBe(false);
		markToured(storage);
		expect(wasToured(storage)).toBe(true);
	});

	it('takes only its own mark for a yes', () => {
		expect(wasToured(makeStorage({ 'ttm:toured': 'no' }))).toBe(false);
		expect(wasToured(makeStorage({ 'ttm:theme': 'dark' }))).toBe(false);
	});

	it('is not toured, and does not throw, where storage is missing or broken', () => {
		expect(wasToured(null)).toBe(false);
		expect(() => markToured(null)).not.toThrow();
		expect(wasToured(broken)).toBe(false);
		expect(() => markToured(broken)).not.toThrow();
	});

	it('is left in the browser when older saved data moves to an account', () => {
		const storage = makeStorage({ 'ttm:theme': '"dark"' });
		markToured(storage);
		expect(readLegacy(storage).keys).toEqual(['ttm:theme']);
	});
});
