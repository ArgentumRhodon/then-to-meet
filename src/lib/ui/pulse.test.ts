import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

/** A stand-in element: just the parts `pulseTarget` touches. */
const element = (pulse: boolean) => {
	const classes = new Set<string>();
	const listeners: (() => void)[] = [];
	return {
		dataset: pulse ? { pulse: '' } : {},
		offsetWidth: 0,
		classList: {
			add: (c: string) => classes.add(c),
			remove: (c: string) => classes.delete(c),
			contains: (c: string) => classes.has(c)
		},
		addEventListener: (_: string, run: () => void) => listeners.push(run),
		finish: () => listeners.splice(0).forEach((run) => run())
	};
};

let now = 0;
const page = (hash: string, elements: Record<string, ReturnType<typeof element>>) => {
	vi.stubGlobal('location', { hash });
	vi.stubGlobal('document', { getElementById: (id: string) => elements[id] ?? null });
	vi.stubGlobal('performance', { now: () => now });
};

const load = async () => {
	vi.resetModules();
	return (await import('./pulse')).pulseTarget;
};

beforeEach(() => (now = 1000));
afterEach(() => vi.unstubAllGlobals());

describe('pulseTarget', () => {
	it('lights the part of the page the address points at, and clears it when done', async () => {
		const stays = element(true);
		page('#stays', { stays });
		(await load())();
		expect(stays.classList.contains('target-pulse')).toBe(true);
		stays.finish();
		expect(stays.classList.contains('target-pulse')).toBe(false);
	});

	it('leaves alone a part that doesn’t ask for it, and an address that points nowhere', async () => {
		const times = element(false);
		page('#times', { times });
		const pulseTarget = await load();
		pulseTarget();
		expect(times.classList.contains('target-pulse')).toBe(false);
		page('#gone', {});
		expect(pulseTarget).not.toThrow();
		page('', {});
		expect(pulseTarget).not.toThrow();
	});

	it('pulses once when asked twice by one navigation, and again on a later visit', async () => {
		const stays = element(true);
		const add = vi.spyOn(stays.classList, 'add');
		page('#stays', { stays });
		const pulseTarget = await load();
		pulseTarget();
		now += 50;
		pulseTarget();
		expect(add).toHaveBeenCalledTimes(1);
		now += 5000;
		pulseTarget();
		expect(add).toHaveBeenCalledTimes(2);
	});
});
