import type { RequestEvent } from '@sveltejs/kit';
import { describe, expect, it } from 'vitest';
import { handle, securityHeaders } from './hooks.server';

const at = (path: string) => new URL(`https://thentomeet.example${path}`);

describe('securityHeaders', () => {
	it('keeps every response out of other sites’ frames', () => {
		for (const path of ['/', '/new', '/?e=abc', '/og.png?e=abc', '/api/event/1-a']) {
			expect(securityHeaders(at(path))).toMatchObject({
				'x-frame-options': 'DENY',
				'content-security-policy': "frame-ancestors 'none'",
				'x-content-type-options': 'nosniff'
			});
		}
	});

	it('offers only the start page, the new-event form and the privacy page to search engines', () => {
		expect(securityHeaders(at('/'))).not.toHaveProperty('x-robots-tag');
		expect(securityHeaders(at('/new'))).not.toHaveProperty('x-robots-tag');
		expect(securityHeaders(at('/privacy'))).not.toHaveProperty('x-robots-tag');
		for (const path of [
			'/?e=aB3dE5gH7jK9mN1pQ3sT',
			'/?e=aB3dE5gH7jK9mN1pQ3sT&d=60&opt=2',
			'/?12345678-AbCdE',
			'/?e=demo',
			'/s/AbCd1234',
			'/og.png?e=aB3dE5gH7jK9mN1pQ3sT',
			'/api/event/12345678-AbCdE'
		]) {
			expect(securityHeaders(at(path))['x-robots-tag']).toBe('noindex, nofollow');
		}
	});
});

describe('handle', () => {
	const run = (path: string, response: Response) =>
		handle({
			event: { url: at(path) } as RequestEvent,
			resolve: async () => response
		});

	it('adds the headers to what a route sent, keeping its own', async () => {
		const response = await run(
			'/?e=abc',
			new Response('hi', { status: 201, headers: { 'cache-control': 'no-store' } })
		);
		expect(response.status).toBe(201);
		expect(response.headers.get('cache-control')).toBe('no-store');
		expect(response.headers.get('x-frame-options')).toBe('DENY');
		expect(response.headers.get('x-robots-tag')).toBe('noindex, nofollow');
		expect(await response.text()).toBe('hi');
	});

	it('still adds them to a response whose headers can’t be changed', async () => {
		const response = await run(
			'/s/AbCd1234',
			Response.redirect('https://thentomeet.example/', 307)
		);
		expect(response.status).toBe(307);
		expect(response.headers.get('location')).toBe('https://thentomeet.example/');
		expect(response.headers.get('x-frame-options')).toBe('DENY');
	});
});
