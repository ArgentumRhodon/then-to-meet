import { collection, deleteDoc, doc, getDocs, setDoc, updateDoc } from 'firebase/firestore';
import { afterAll, beforeEach, describe, expect, it } from 'vitest';
import { MAX_QUERY, shortCode } from '$lib/share/short';
import { readLink, saveLink } from '$lib/share/shortStore';
import { client, closeClients, denied, resetFirestore } from './helpers';

beforeEach(resetFirestore);
afterAll(closeClients);

const QUERY = '?e=37770496-Q54T9&d=60&in=1,2&opt=3&g=Group+1&at=279817200&tz=America/New_York';

describe('short links', () => {
	it('lets an account make one and anyone open it, signed in or not', async () => {
		const [user, reader, other] = [await client(), await client(false), await client()];
		const code = await saveLink(user.db, QUERY);
		expect(code).toBe(await shortCode(QUERY));
		expect(await readLink(reader.db, code!)).toBe(QUERY);
		expect(await readLink(other.db, code!)).toBe(QUERY);
	});

	it('refuses one from a visitor who is not signed in', async () => {
		const [visitor, reader] = [await client(false), await client(false)];
		expect(await denied(saveLink(visitor.db, QUERY))).toBe(true);
		expect(await readLink(reader.db, await shortCode(QUERY))).toBeNull();
	});

	it('keeps one link for a setup however often it is shared', async () => {
		const [a, b, visitor] = [await client(), await client(), await client(false)];
		const code = await saveLink(a.db, QUERY);
		expect(await saveLink(b.db, QUERY)).toBe(code);
		expect(await saveLink(a.db, QUERY)).toBe(code);
		// Already there, so even a visitor asking for it is handed the code; nothing is written.
		expect(await saveLink(visitor.db, QUERY)).toBe(code);
	});

	it('says there is no link for a code nobody made', async () => {
		const reader = await client(false);
		expect(await readLink(reader.db, 'Ab3dE9xQ')).toBeNull();
	});

	it('gives no code to a query that is too long or not a share link', async () => {
		const a = await client();
		expect(await saveLink(a.db, `?e=1-abc&g=${'x'.repeat(MAX_QUERY)}`)).toBeNull();
		expect(await saveLink(a.db, '?next=//elsewhere.example')).toBeNull();
	});
});

describe('what the rules allow of a short link', () => {
	const write = async (q: string, data: object = {}, code?: string) => {
		const a = await client();
		return setDoc(doc(a.db, 'links', code ?? (await shortCode(q))), {
			q,
			createdAt: 1,
			...data
		});
	};

	it('accepts a share link under the code its hash gives', async () => {
		await write(QUERY);
		await write('?e=1-abc');
	});

	it('refuses a good link written without an account', async () => {
		const visitor = await client(false);
		const ref = doc(visitor.db, 'links', await shortCode(QUERY));
		expect(await denied(setDoc(ref, { q: QUERY, createdAt: 1 }))).toBe(true);
	});

	it.each([
		['under a code that is not its own', () => write(QUERY, {}, 'Ab3dE9xQ')],
		['under its whole hash rather than the start of it', () => write(QUERY, {}, 'x'.repeat(43))],
		['with anything else in it', () => write(QUERY, { owner: 'me' })],
		[
			'without a time',
			async () => {
				const a = await client();
				return setDoc(doc(a.db, 'links', await shortCode(QUERY)), { q: QUERY });
			}
		],
		['with a time that is not a number', () => write(QUERY, { createdAt: 'now' })],
		[
			'with a query that is not text',
			async () => {
				const a = await client();
				return setDoc(doc(a.db, 'links', 'Ab3dE9xQ'), { q: 5, createdAt: 1 });
			}
		],
		['that leads off the site', () => write('//elsewhere.example/?e=1-abc')],
		['with no event', () => write('?d=60')],
		['with markup in it', () => write('?e=1-abc&g=<script>')],
		['longer than a link gets', () => write(`?e=1-abc&g=${'x'.repeat(MAX_QUERY)}`)]
	])('refuses one %s', async (_, attempt) => {
		expect(await denied(attempt())).toBe(true);
	});

	it('never lets a link be changed, deleted, or listed', async () => {
		const [maker, other] = [await client(), await client()];
		const code = (await saveLink(maker.db, QUERY))!;
		for (const who of [maker, other]) {
			const ref = doc(who.db, 'links', code);
			expect(await denied(updateDoc(ref, { createdAt: 2 }))).toBe(true);
			expect(await denied(setDoc(ref, { q: QUERY, createdAt: 2 }))).toBe(true);
			expect(await denied(deleteDoc(ref))).toBe(true);
			expect(await denied(getDocs(collection(who.db, 'links')))).toBe(true);
		}
		expect(await readLink(other.db, code)).toBe(QUERY);
	});
});
