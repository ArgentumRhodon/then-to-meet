import { describe, expect, it } from 'vitest';
import { inviteLink } from './invite';
import { readShareParams } from './url';

describe('inviteLink', () => {
	it('links the event and nothing else', () => {
		expect(inviteLink('https://thentomeet.example', 'AbCdEfGhIjKlMnOpQrSt')).toBe(
			'https://thentomeet.example/?e=AbCdEfGhIjKlMnOpQrSt'
		);
	});

	it('opens with the viewer’s own setup, not the sharer’s', () => {
		const state = readShareParams(new URL(inviteLink('https://x.test', '12345678-AbCdE')));
		expect(state).toEqual({ id: '12345678-AbCdE' });
	});
});
