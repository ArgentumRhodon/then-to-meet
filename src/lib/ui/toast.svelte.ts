export interface ToastAction {
	label: string;
	run: () => void;
}

/**
 * How long a toast stays up: a moment to notice it, then time to read it at an unhurried pace
 * (about 200 words a minute), and longer when it has a button to reach.
 */
export const toastDuration = (message: string, action: boolean): number =>
	Math.max(action ? 10_000 : 4000, 1500 + message.length * 60);

/** The pause before a message is written for screen readers, so even a repeat is new text. */
export const SPEAK_DELAY = 50;

class Toast {
	message = $state<string | null>(null);
	action = $state.raw<ToastAction | null>(null);
	/** Whether the message reports a failure, which gets a warning icon rather than a check. */
	error = $state(false);
	/**
	 * Whether the message reports someone being made an admin (true) or no longer being one (false),
	 * which gets the people list's account mark, changing, rather than a check. Null for anything else.
	 */
	admin = $state<boolean | null>(null);
	/** Counts the messages shown, so one just like the last still plays its icon's change again. */
	count = $state(0);
	/**
	 * The message as screen readers get it. It's cleared and written again a moment later, since a
	 * live region says nothing when its text doesn't change ("Link copied" twice in a row).
	 */
	spoken = $state('');
	#timer: ReturnType<typeof setTimeout> | undefined;
	#speak: ReturnType<typeof setTimeout> | undefined;
	#duration = 0;

	/** Shows a message, with an optional button (like Undo) that stays up a little longer. */
	show(
		message: string,
		action: ToastAction | null = null,
		{ error = false, admin = null }: { error?: boolean; admin?: boolean | null } = {}
	) {
		this.message = message;
		this.action = action;
		this.error = error;
		this.admin = admin;
		this.count++;
		this.#duration = toastDuration(message, !!action);
		this.spoken = '';
		clearTimeout(this.#speak);
		this.#speak = setTimeout(() => (this.spoken = message), SPEAK_DELAY);
		this.resume();
	}

	/** Shows that something didn't work. */
	fail(message: string) {
		this.show(message, null, { error: true });
	}

	/** Holds the toast while someone is pointing at it or has its button focused. */
	pause() {
		clearTimeout(this.#timer);
	}

	resume() {
		clearTimeout(this.#timer);
		if (this.message) this.#timer = setTimeout(() => this.hide(), this.#duration);
	}

	hide() {
		clearTimeout(this.#timer);
		this.message = null;
		this.action = null;
		this.error = false;
		this.admin = null;
	}
}

export const toast = new Toast();

/** Puts text that isn't ready yet on the clipboard, once it is. */
const writeWhenReady = async (text: Promise<string>): Promise<void> => {
	// Handed over as a promise, the copy still belongs to the click that asked for it. Waiting
	// first and copying afterwards is refused by browsers that only allow a copy during a click.
	if (typeof ClipboardItem !== 'undefined' && navigator.clipboard.write) {
		try {
			const blob = text.then((t) => new Blob([t], { type: 'text/plain' }));
			return await navigator.clipboard.write([new ClipboardItem({ 'text/plain': blob })]);
		} catch {
			// A browser that doesn't take a promise there; try the plain way below.
		}
	}
	await navigator.clipboard.writeText(await text);
};

/** Puts text on the clipboard and says nothing. False when the browser wouldn't allow it. */
export const writeClipboard = async (text: string | Promise<string>): Promise<boolean> => {
	try {
		if (typeof text === 'string') await navigator.clipboard.writeText(text);
		else await writeWhenReady(text);
		return true;
	} catch {
		return false;
	}
};

/**
 * Copies text, or text that's still being worked out (like a link being shortened), and says so,
 * with a button on the message when there's something to do next. False when it couldn't.
 */
export const copyText = async (
	text: string | Promise<string>,
	confirmation = 'Copied',
	action: ToastAction | null = null
): Promise<boolean> => {
	const copied = await writeClipboard(text);
	if (copied) toast.show(confirmation, action);
	else toast.fail("Couldn't copy. Your browser blocked clipboard access.");
	return copied;
};
