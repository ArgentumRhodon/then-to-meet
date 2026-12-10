import { getApp, getApps, initializeApp, type FirebaseApp } from 'firebase/app';
import {
	CustomProvider,
	initializeAppCheck,
	onTokenChanged,
	ReCaptchaEnterpriseProvider,
	type AppCheckToken
} from 'firebase/app-check';
import { connectAuthEmulator, getAuth, type Auth } from 'firebase/auth';
import { connectFirestoreEmulator, getFirestore, type Firestore } from 'firebase/firestore';
import { dev } from '$app/environment';
import { appCheckSettings, firebaseConfig, useEmulators } from './config';

/*
 * Firebase, through its web SDK. The browser loads this on demand (sign-in does), so it stays out
 * of the main bundle, and only after `accountsEnabled()` is true. The server uses it too, as a
 * signed-out visitor, through `$lib/server/firebase`.
 */

let auth: Auth | undefined;
let db: Firestore | undefined;

/**
 * Where App Check tokens come from when there's no browser to run reCAPTCHA in. Only the server
 * sets it (see `$lib/server/firebase`, which is where its secret stays), and it has to be set
 * before the first use of Firestore.
 */
let serverTokens: (() => Promise<AppCheckToken>) | undefined;
export const provideServerAppCheck = (getToken: () => Promise<AppCheckToken>): void => {
	serverTokens = getToken;
};

const app = (): FirebaseApp => {
	if (getApps().length) return getApp();
	const made = initializeApp(firebaseConfig());
	startAppCheck(made);
	return made;
};

/**
 * Starts App Check when it's set up, before anything else uses the app, so sign-in and Firestore
 * requests carry its token from the first one. In a browser that's reCAPTCHA (see
 * `appCheckSettings`); on the server, the server's own token if it has one. The emulators don't
 * ask for either. If it can't start, the app carries on without it, and whether that's enough
 * is up to what the Firebase console enforces.
 */
const startAppCheck = (made: FirebaseApp): void => {
	if (useEmulators()) return;
	if (typeof document === 'undefined') {
		if (!serverTokens) return;
		try {
			// No refreshing on a timer: a server function fetches a token when a read needs one.
			initializeAppCheck(made, {
				provider: new CustomProvider({ getToken: serverTokens }),
				isTokenAutoRefreshEnabled: false
			});
		} catch (e) {
			console.warn('App Check could not start on the server', e);
		}
		return;
	}
	const settings = appCheckSettings();
	if (!settings) return;
	try {
		if (dev && settings.debug) {
			(self as { FIREBASE_APPCHECK_DEBUG_TOKEN?: boolean }).FIREBASE_APPCHECK_DEBUG_TOKEN = true;
		}
		const appCheck = initializeAppCheck(made, {
			provider: new ReCaptchaEnterpriseProvider(settings.siteKey),
			isTokenAutoRefreshEnabled: true
		});
		// The SDK keeps quiet when it can't get a token (a domain missing from the reCAPTCHA key's
		// list, a refused exchange) and sends requests without one. Say so once, with the SDK's
		// error, so the cause can be found.
		let warned = false;
		onTokenChanged(
			appCheck,
			() => {},
			(e) => {
				if (warned) return;
				warned = true;
				console.warn(
					`App Check could not get a token on ${location.hostname}, so requests go out without one. ` +
						'If the error below is a reCAPTCHA error, check that this domain is on the key’s list.',
					e
				);
			}
		);
	} catch (e) {
		console.warn('App Check could not start', e);
	}
};

export const getClientAuth = (): Auth => {
	if (!auth) {
		auth = getAuth(app());
		if (useEmulators())
			connectAuthEmulator(auth, 'http://127.0.0.1:9099', { disableWarnings: true });
	}
	return auth;
};

/**
 * Firestore, which the browser reads and writes directly: firestore.rules is the only gatekeeper.
 * (The server uses this too, as a signed-out visitor, for link previews and short links.)
 */
export const getClientDb = (): Firestore => {
	if (!db) {
		db = getFirestore(app());
		if (useEmulators()) connectFirestoreEmulator(db, '127.0.0.1', 8080);
	}
	return db;
};
