/*
 * Whether this browser has seen the tour: the one thing the app keeps in `localStorage`. Without
 * it, someone who never signs in would be offered the tour on every visit. It holds nothing about
 * the person or their events, and the move of older saved data into an account leaves it alone.
 */

const KEY = 'ttm:toured';

type TourStorage = Pick<Storage, 'getItem' | 'setItem'>;

const browserStorage = (): TourStorage | null => {
	try {
		return typeof localStorage === 'undefined' ? null : localStorage;
	} catch {
		// Storage that's turned off throws on being asked for.
		return null;
	}
};

/** Whether the tour was taken or turned down in this browser before. */
export const wasToured = (storage = browserStorage()): boolean => {
	try {
		return storage?.getItem(KEY) === '1';
	} catch {
		return false;
	}
};

/** Remembers that it was. Where storage is off or full, the offer just comes back next visit. */
export const markToured = (storage = browserStorage()): void => {
	try {
		storage?.setItem(KEY, '1');
	} catch {
		// Nothing to do about it.
	}
};
