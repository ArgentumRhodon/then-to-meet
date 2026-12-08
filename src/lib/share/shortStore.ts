import { doc, getDoc, setDoc, type Firestore } from 'firebase/firestore';
import { canShorten, shortCode } from './short';

/*
 * Short links in Firestore, through the web SDK: written by the browser of a signed-in person who
 * shares a link, and read by the server when anyone opens one. Pass the `Firestore` from
 * `$lib/firebase/client`. firestore.rules allow an account to make a link and anyone to read one;
 * a link is never changed.
 */

interface LinkDoc {
	/** The share link's query string, from its `?` on. */
	q: string;
	createdAt: number;
}

const linkRef = (db: Firestore, code: string) => doc(db, 'links', code);

/** The query string a code stands for, or null when no link has that code. */
export const readLink = async (db: Firestore, code: string): Promise<string | null> => {
	const snap = await getDoc(linkRef(db, code));
	const q = snap.exists() ? (snap.data() as Partial<LinkDoc>).q : null;
	return typeof q === 'string' && canShorten(q) ? q : null;
};

/**
 * Keeps a query string under its code and returns the code, or null when it can't have one: it's
 * too long or oddly shaped, or (all but impossible) another query already has that code.
 */
export const saveLink = async (db: Firestore, query: string): Promise<string | null> => {
	if (!canShorten(query)) return null;
	const code = await shortCode(query);
	const kept = await readLink(db, code);
	if (kept !== null) return kept === query ? code : null;
	try {
		await setDoc(linkRef(db, code), { q: query, createdAt: Date.now() } satisfies LinkDoc);
	} catch (e) {
		// Refused because someone stored the same link a moment ago, which is as good.
		if ((await readLink(db, code)) !== query) throw e;
	}
	return code;
};
