import { env } from '$env/dynamic/public';

/**
 * Whether accounts are set up. Events live in Firebase (imported When2Meet polls included), so
 * without the web app's keys there's only the demo to open, and nothing reaches for Firebase.
 */
export const accountsEnabled = (): boolean =>
	Boolean(env.PUBLIC_FIREBASE_API_KEY && env.PUBLIC_FIREBASE_PROJECT_ID);

export const firebaseConfig = () => ({
	apiKey: env.PUBLIC_FIREBASE_API_KEY,
	authDomain: env.PUBLIC_FIREBASE_AUTH_DOMAIN,
	projectId: env.PUBLIC_FIREBASE_PROJECT_ID,
	appId: env.PUBLIC_FIREBASE_APP_ID
});

/**
 * App Check's settings, or null when it isn't set up. With a score-based reCAPTCHA site key,
 * every request the browser makes to Firebase carries proof that it comes from this site, in a
 * real browser, which is what lets the Firebase console refuse the ones that don't (scripts
 * creating events and links by the thousand).
 *
 * The key is registered in the Firebase console under what it calls "Fraud Defense (formerly
 * known as reCAPTCHA Enterprise)", which takes the site key alone; the console marks the older
 * "reCAPTCHA" option (v3, with a secret key) as deprecated. The site key is public. The secret
 * key shown beside it isn't used anywhere.
 *
 * `debug` is for `npm run dev` against a real project: reCAPTCHA doesn't vouch for localhost,
 * so the SDK prints a debug token to the browser console to register in the Firebase console
 * instead. It's ignored outside dev (see ./client.ts).
 */
export const appCheckSettings = (): { siteKey: string; debug: boolean } | null => {
	const siteKey = env.PUBLIC_FIREBASE_APPCHECK_SITE_KEY?.trim();
	if (!siteKey) return null;
	return { siteKey, debug: env.PUBLIC_FIREBASE_APPCHECK_DEBUG === 'true' };
};

/** Whether the browser should talk to the local emulators (`npm run emulators`). */
export const useEmulators = (): boolean => env.PUBLIC_FIREBASE_EMULATORS === 'true';
