import { beforeEach, describe, expect, it, vi } from 'vitest';

const env = vi.hoisted(() => ({}) as Record<string, string | undefined>);
vi.mock('$env/dynamic/public', () => ({ env }));

import { appCheckSettings } from './config';

beforeEach(() => {
	for (const key of Object.keys(env)) delete env[key];
});

describe('appCheckSettings', () => {
	it('is off until a site key is set', () => {
		expect(appCheckSettings()).toBeNull();
		env.PUBLIC_FIREBASE_APPCHECK_SITE_KEY = '   ';
		expect(appCheckSettings()).toBeNull();
		// The debug switch alone turns nothing on.
		env.PUBLIC_FIREBASE_APPCHECK_SITE_KEY = undefined;
		env.PUBLIC_FIREBASE_APPCHECK_DEBUG = 'true';
		expect(appCheckSettings()).toBeNull();
	});

	it('carries the site key, and the debug switch only when it says true', () => {
		env.PUBLIC_FIREBASE_APPCHECK_SITE_KEY = ' site-key ';
		expect(appCheckSettings()).toEqual({ siteKey: 'site-key', debug: false });
		env.PUBLIC_FIREBASE_APPCHECK_DEBUG = '1';
		expect(appCheckSettings()).toEqual({ siteKey: 'site-key', debug: false });
		env.PUBLIC_FIREBASE_APPCHECK_DEBUG = 'true';
		expect(appCheckSettings()).toEqual({ siteKey: 'site-key', debug: true });
	});
});
