import { findYou } from '$lib/analysis/you';
import { InvalidInput, PasswordRequired, responseKey, WrongPassword } from '$lib/events/model';
import { accounts } from '$lib/state/accounts.svelte';
import { app } from '$lib/state/app.svelte';
import { toast } from '$lib/ui/toast.svelte';

/**
 * Adding or changing someone's times, right on the heatmap. While it's on, the heatmap paints
 * instead of picking, the respond card in the sidebar holds the name and password, and the
 * analysis runs on the event as it would be saved (`app.draft`), so best times answer each mark.
 *
 * The name and marks live in `app.draft`, the one place both the heatmap and the analysis read;
 * this keeps everything else about the edit and does the saving.
 */
class Respond {
	/** Whether times are being marked. */
	active = $derived(app.draft !== null);
	password = $state('');
	busy = $state(false);
	error = $state<string | null>(null);
	passwordError = $state<string | null>(null);
	/** Removing asks once more, in place of the card's buttons. */
	confirming = $state(false);
	/** The name the edit started on, when it came from matching the account's name to the roster. */
	guessedName = $state<string | null>(null);
	/** Touch painting is opt-in: without it, a finger scrolls the grid and taps single times. */
	painting = $state(false);
	/** Whether times were marked by hand, which typing a known name then won't replace. */
	#dirty = false;
	#prefilledFor: number | null = null;

	name = $derived(app.draft?.name ?? '');
	times = $derived(app.draft?.times ?? new Set<number>());

	/** The person the name belongs to, as on When2Meet: the same name is the same person. */
	existing = $derived.by(() => {
		const event = app.event;
		const key = this.name.trim() ? responseKey(this.name) : '';
		if (!event || !key) return undefined;
		return [...event.people, ...event.noTimes].find((p) => responseKey(p.name) === key);
	});
	/**
	 * Whether the name entered can be taken out of the event from here: the entry this account
	 * added, or one with a password (which is then asked for). A name with no account and no
	 * password can't be shown to be anyone's, so only the owner and admins remove it, and that
	 * goes for one this account took over after it was added (`claimed`) too; they can remove
	 * anyone. The rules decide in the end.
	 */
	own = $derived(
		!!this.existing?.uid && this.existing.uid === accounts.user?.uid && !this.existing.claimed
	);
	removable = $derived(
		!!this.existing &&
			!!app.event &&
			(this.own || accounts.manages(app.event) || !!this.existing.locked)
	);
	needsPassword = $derived(
		!!this.existing?.locked && !this.own && !!app.event && !accounts.manages(app.event)
	);
	/** Whether the name entered is the person at the keyboard, as far as the app can tell. */
	isSelf = $derived(
		!!this.existing &&
			!!app.event &&
			findYou(app.event, accounts.user?.uid, accounts.lastName)?.id === this.existing.id
	);

	/** Starts marking, on someone's name (or the guess at it), with their times so far. */
	start(name: string, { guessed = false } = {}) {
		if (!app.event) return;
		// Clicks on the grid paint now, so nothing picked or pinned should stay in the way.
		app.pinnedPerson = null;
		app.back();
		this.password = '';
		this.error = this.passwordError = null;
		this.confirming = false;
		this.guessedName = guessed ? name : null;
		this.#dirty = false;
		this.#prefilledFor = null;
		app.draft = { name, times: new Set() };
		this.#prefill();
	}

	/** Leaves without saving. */
	stop() {
		app.draft = null;
		this.password = '';
		this.error = this.passwordError = null;
		this.confirming = false;
		this.busy = false;
		this.painting = false;
	}

	setName(name: string) {
		if (!app.draft) return;
		app.draft = { ...app.draft, name };
		this.error = null;
		this.#prefill();
	}

	/** Marks or clears times (slot start times) by hand. */
	setTimes(times: ReadonlySet<number>) {
		if (!app.draft) return;
		this.#dirty = true;
		app.draft = { ...app.draft, times };
	}

	selectAll() {
		if (app.event) this.setTimes(new Set(app.event.slots.map((s) => s.time)));
	}

	clear() {
		this.setTimes(new Set());
	}

	// Typing a name that's already there shows that person's times, ready to change; typing on to
	// a new name clears them again. Times marked by hand are kept either way.
	#prefill() {
		const event = app.event;
		if (!event || !app.draft) return;
		const id = this.existing?.id ?? null;
		if (id === this.#prefilledFor) return;
		const hadPrefill = this.#prefilledFor !== null;
		this.#prefilledFor = id;
		if (this.#dirty) return;
		if (id !== null) {
			const times = new Set(event.slots.filter((s) => s.available.includes(id)).map((s) => s.time));
			app.draft = { ...app.draft, times };
		} else if (hadPrefill) {
			app.draft = { ...app.draft, times: new Set() };
		}
	}

	async save(): Promise<boolean> {
		const event = app.event;
		if (this.busy || !event || !app.draft) return false;
		this.error = this.passwordError = null;
		if (!this.name.trim()) {
			this.error = 'Enter your name to save.';
			return false;
		}
		const existed = !!this.existing;
		this.busy = true;
		try {
			const slotTimes = new Set(event.slots.map((s) => s.time));
			const { personId } = await accounts.respond(event.id, {
				name: this.name,
				available: [...this.times].filter((t) => slotTimes.has(t)),
				password: this.password || undefined
			});
			accounts.lastName = this.name.trim();
			// Your own change isn't news to you; a live event already has it, and others are pulled.
			app.noteOwn(personId);
			if (!app.live) await app.refresh();
			toast.show(existed ? 'Times updated' : 'Times added');
			this.stop();
			return true;
		} catch (e) {
			if (e instanceof PasswordRequired || e instanceof WrongPassword)
				this.passwordError = e.message;
			else if (e instanceof InvalidInput) this.error = e.message;
			else if (e instanceof Error && e.name === 'NativeEventNotFound') this.error = e.message;
			else this.error = "Couldn't save your times. Check your connection and try again.";
			return false;
		} finally {
			this.busy = false;
		}
	}

	/** Asks to remove the name entered, after its password if it needs one. */
	askToRemove(): boolean {
		this.error = this.passwordError = null;
		if (this.needsPassword && !this.password) {
			this.passwordError = 'Enter this name’s password to remove it.';
			return false;
		}
		this.confirming = true;
		return true;
	}

	async remove() {
		const event = app.event;
		const existing = this.existing;
		if (this.busy || !event || !existing) return;
		const { name: removed } = existing;
		const self = this.isSelf;
		this.error = this.passwordError = null;
		this.busy = true;
		try {
			const found = await accounts.leaveEvent(event.id, removed, this.password || undefined);
			if (!app.live) await app.refresh();
			toast.show(
				!found
					? `${removed} was already gone`
					: self
						? 'You’re no longer in this event'
						: `${removed} was removed from this event`
			);
			this.stop();
		} catch (e) {
			this.confirming = false;
			if (e instanceof PasswordRequired || e instanceof WrongPassword)
				this.passwordError = e.message;
			else this.error = e instanceof Error ? e.message : 'Couldn’t remove that name. Try again.';
		} finally {
			this.busy = false;
		}
	}
}

export const respond = new Respond();
