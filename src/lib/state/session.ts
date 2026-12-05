import { app } from './app.svelte';
import { recent } from './recent.svelte';
import { theme } from './theme.svelte';
import { tour } from './tour.svelte';
import { userData } from './userData';

/**
 * Brings the app in line with who's signed in: on sign-in, their saved theme and recent
 * events replace the visit's (and the tour learns whether they've seen it), and the open event
 * (if any) picks up its saved setup; on sign-out,
 * their recent events are cleared from the screen. Called whenever the signed-in user changes,
 * including once at startup when Firebase first says who it is.
 */
export const syncAccount = async (uid: string | null): Promise<void> => {
	if (!uid) {
		recent.clear();
		tour.settle();
		await app.accountChanged(null);
		return;
	}
	const [saved] = await Promise.all([userData.loadSettings(), recent.load()]);
	if (saved) {
		if (saved.theme) theme.apply(saved.theme);
	} else {
		// A first sign-in: keep whatever was chosen so far, and save it.
		userData.saveSettings({ theme: theme.pref });
	}
	tour.settle(saved?.toured);
	await app.accountChanged(uid);
};
