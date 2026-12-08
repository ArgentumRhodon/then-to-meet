import { beforeEach, describe, expect, it, vi } from 'vitest';

const env = vi.hoisted(() => ({}) as Record<string, string | undefined>);
vi.mock('$env/dynamic/public', () => ({ env }));

import { contactEmail } from './contact';

beforeEach(() => {
	delete env.PUBLIC_CONTACT_EMAIL;
});

describe('contactEmail', () => {
	it('is the address that was set, trimmed', () => {
		env.PUBLIC_CONTACT_EMAIL = '  hello@thentomeet.example ';
		expect(contactEmail()).toBe('hello@thentomeet.example');
	});

	it('is nothing when unset or not an address, so the page shows no broken link', () => {
		expect(contactEmail()).toBeNull();
		for (const value of [
			'',
			'hello',
			'hello@',
			'@thentomeet.example',
			'a b@c.example',
			'"><x@y.z'
		]) {
			env.PUBLIC_CONTACT_EMAIL = value;
			expect(contactEmail()).toBeNull();
		}
	});
});
