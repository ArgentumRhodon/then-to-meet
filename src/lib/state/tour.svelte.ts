import { openEvent } from '$lib/navigation';
import { toast } from '$lib/ui/toast.svelte';
import { DEMO_ID } from '$lib/w2m/id';
import { app } from './app.svelte';
import { markToured, wasToured } from './tourMemory';
import { userData } from './userData';

/**
 * The tour of an open event (see `ui/tour.ts` for its steps and `components/tour` for how it
 * looks). Someone who hasn't taken it or turned it down is offered it once; after that it's
 * started from the settings menu.
 *
 * "Once" is per account, where the answer is saved with the theme, and per browser, which keeps a
 * mark of its own (`tourMemory`) so someone who never signs in isn't asked on every visit. Either
 * one saying yes is enough.
 */
class Tour {
	/** Whether the tour is on screen. */
	active = $state(false);
	/** Whether the tour has been taken or turned down: in this browser, to begin with. */
	seen = $state(wasToured());
	/** Whether `seen` can be trusted yet: an account's answer has to load first. */
	known = $state(false);
	/** The event the tour is waiting to open on, when it was started with none open. */
	#waitingFor: string | null = null;
	/** Whether to say where the tour lives once it ends: yes when it came from the offer. */
	#hint = false;

	/** Whether to offer the tour, unasked. */
	get offered(): boolean {
		return this.known && !this.seen && !this.active;
	}

	/**
	 * Starts the tour on the open event. With none open (the start page), it opens the demo event
	 * and starts there.
	 */
	start({ hint = false } = {}) {
		this.#see();
		this.#hint = hint;
		if (app.event) {
			this.active = true;
			return;
		}
		this.#waitingFor = DEMO_ID;
		void openEvent(DEMO_ID);
	}

	/** An event is on screen: if the tour was waiting for it, it starts. */
	arrived(eventId: string) {
		if (this.#waitingFor === eventId) this.active = true;
		this.#waitingFor = null;
	}

	/** The tour finished, was skipped, or lost its page. */
	end() {
		if (!this.active) return;
		this.active = false;
		if (this.#hint) toast.show('Replay the tour anytime from Settings');
		this.#hint = false;
	}

	/** Turns the offer down. */
	decline() {
		this.#see();
		toast.show('The tour is in Settings if you want it later');
	}

	/**
	 * Called once it's known who's signed in, with whether their account says they've seen the tour.
	 * Each side catches the other up: an account that has seen it marks this browser, and a tour
	 * taken or turned down in this browser before signing in is saved to the account.
	 */
	settle(saved = false) {
		if (saved) {
			this.seen = true;
			markToured();
		} else if (this.seen) userData.saveSettings({ toured: true });
		this.known = true;
	}

	#see() {
		if (this.seen) return;
		this.seen = true;
		markToured();
		userData.saveSettings({ toured: true });
	}
}

export const tour = new Tour();
