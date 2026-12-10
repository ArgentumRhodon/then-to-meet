<script lang="ts">
	import X from '@lucide/svelte/icons/x';
	import { onMount, tick } from 'svelte';
	import { MediaQuery } from 'svelte/reactivity';
	import { tour } from '$lib/state/tour.svelte';
	import {
		ADMIN_STEPS,
		fill,
		highlight,
		place,
		STEPS,
		type Box,
		type TourStep
	} from '$lib/ui/tour';

	/**
	 * The tour itself: the page dims but for the part a step is about, and a card beside that part
	 * says what it's for. It's a modal dialog covering the window, which is what keeps the keyboard
	 * and screen readers inside the card and makes Escape end it. The page under it isn't changed,
	 * except that folded sections the tour points into are opened for its length.
	 *
	 * Someone who manages the event is offered the admin controls on the last step, as more steps
	 * on the end of the same tour.
	 */

	const coarse = new MediaQuery('(pointer: coarse)');
	const id = $props.id();

	let dialog = $state<HTMLDialogElement>();
	let card = $state<HTMLElement>();
	let nextButton = $state<HTMLButtonElement>();

	/** The steps this page has something to show for, settled as the tour opens. */
	let steps = $state.raw<TourStep[]>([]);
	let index = $state(0);
	const step = $derived(steps.at(index));
	const last = $derived(index === steps.length - 1);
	/** The admin steps this page has something to show for, until they're taken up. */
	let more = $state.raw<TourStep[]>([]);

	/** What the current step points at, the lit area around it, and where the card sits. */
	let target: HTMLElement | null = null;
	let lit = $state.raw<Box | null>(null);
	let spot = $state.raw<{ left: number; top: number } | null>(null);

	/** The piece of the page a step points at, skipping copies a layout has hidden. */
	const find = (key: string): HTMLElement | null =>
		[...document.querySelectorAll<HTMLElement>(`[data-tour~="${key}"]`)].find(
			(el) => el.getClientRects().length > 0
		) ?? null;

	/** Scrolls a target that isn't wholly on screen into view, leaving room for the card. */
	const reveal = (el: HTMLElement) => {
		const rect = el.getBoundingClientRect();
		const { clientWidth, clientHeight } = document.documentElement;
		const shown =
			rect.top >= 0 && rect.left >= 0 && rect.bottom <= clientHeight && rect.right <= clientWidth;
		if (shown) return;
		el.scrollIntoView({
			block: rect.height > clientHeight * 0.6 ? 'start' : 'center',
			inline: 'nearest',
			behavior: 'instant'
		});
	};

	/** Puts the lit area and the card where the target is now. */
	const measure = () => {
		if (!target || !card || !step) return;
		const { clientWidth: width, clientHeight: height } = document.documentElement;
		const size = { width: card.offsetWidth, height: card.offsetHeight };
		const box = highlight(target.getBoundingClientRect(), { width, height });
		// A target that's off screen has nothing to stand beside: the card takes the middle.
		const at = box
			? place(box, size, { width, height }, step.side)
			: { left: (width - size.width) / 2, top: (height - size.height) / 2 };
		const moved =
			box?.left !== lit?.left ||
			box?.top !== lit?.top ||
			box?.width !== lit?.width ||
			box?.height !== lit?.height;
		if (moved) lit = box;
		if (at.left !== spot?.left || at.top !== spot?.top) spot = at;
	};

	/**
	 * Shows a step, or the nearest one past it (in the direction of travel) whose target is still
	 * on the page. Running out of steps going forward ends the tour.
	 */
	const go = (to: number, direction: 1 | -1) => {
		for (let i = to; i >= 0 && i < steps.length; i += direction) {
			const el = find(steps[i].target);
			if (!el) continue;
			index = i;
			target = el;
			reveal(el);
			measure();
			// Again once the card holds the new step's text, which changes its size.
			tick().then(measure);
			return;
		}
		if (direction === 1) dialog?.close();
	};

	const next = () => (last ? dialog?.close() : go(index + 1, 1));

	/** Carries on into the admin controls: their steps join the end of the tour. */
	const carryOn = () => {
		steps = [...steps, ...more];
		more = [];
		go(index + 1, 1);
		// The button that was pressed is gone with the offer.
		nextButton?.focus();
	};

	const back = () => {
		go(index - 1, -1);
		// On the first step the Back button goes; focus moves on rather than getting lost.
		if (index === 0) nextButton?.focus();
	};

	const onkeydown = (e: KeyboardEvent) => {
		if (e.key === 'ArrowRight') next();
		else if (e.key === 'ArrowLeft') back();
		else return;
		e.preventDefault();
	};

	onMount(() => {
		let gone = false;
		/** Section toggles pressed to open what the tour points into, pressed again when it ends. */
		const opened: HTMLElement[] = [];

		const open = async () => {
			// Before the dialog opens: under it, the page can't be pressed.
			for (const section of new Set([...STEPS, ...ADMIN_STEPS].map((s) => s.section))) {
				if (!section) continue;
				const folded = `[data-tour-toggle="${section}"][aria-expanded="false"]`;
				for (const toggle of document.querySelectorAll<HTMLElement>(folded)) {
					toggle.click();
					opened.push(toggle);
				}
			}
			await tick();
			if (gone) return;
			const admin = ADMIN_STEPS.filter((s) => find(s.target));
			if (tour.part === 'admin') steps = admin;
			else {
				steps = STEPS.filter((s) => find(s.target));
				more = admin;
			}
			if (!steps.length) return tour.end();
			await tick();
			if (gone) return;
			dialog?.showModal();
			go(0, 1);
			// The card is hidden until it has a place, and a hidden button can't take focus.
			await tick();
			nextButton?.focus();
		};
		open();

		// Follows the target wherever the page puts it: scrolling, resizing, a section sliding open,
		// responses arriving. One measurement a frame, and nothing is redrawn unless it moved.
		let frame = requestAnimationFrame(function follow() {
			frame = requestAnimationFrame(follow);
			if (!dialog?.open || !step) return;
			const there = target?.isConnected && target.getClientRects().length > 0;
			if (there) measure();
			else go(index, 1);
		});

		return () => {
			gone = true;
			cancelAnimationFrame(frame);
			for (const toggle of opened) {
				if (toggle.isConnected && toggle.getAttribute('aria-expanded') === 'true') toggle.click();
			}
			// Also when the page under the tour went away (the event was closed with Back).
			tour.end();
		};
	});
</script>

<dialog
	bind:this={dialog}
	class="tour"
	class:unlit={!lit}
	aria-labelledby="{id}-title"
	aria-describedby="{id}-body"
	onclose={() => tour.end()}
	{onkeydown}
>
	{#if lit}
		<div
			class="lit"
			style:left="{lit.left}px"
			style:top="{lit.top}px"
			style:width="{lit.width}px"
			style:height="{lit.height}px"
		></div>
	{/if}
	{#if step}
		<div
			bind:this={card}
			class="tip popover"
			style:left={spot ? `${spot.left}px` : null}
			style:top={spot ? `${spot.top}px` : null}
			style:visibility={spot ? null : 'hidden'}
		>
			<div class="flex items-start gap-2">
				<!-- Read out as a whole on each step; focus stays on Next, so there's nothing else to say it. -->
				<div class="min-w-0 flex-1" aria-live="polite" aria-atomic="true">
					<h2 id="{id}-title" class="text-base display">{step.title}</h2>
					<p id="{id}-body" class="mt-2 text-sm text-pretty text-fg-2">
						{fill(step.body, coarse.current)}
					</p>
					<span class="sr-only">Step {index + 1} of {steps.length}</span>
				</div>
				<button
					class="btn btn-ghost btn-icon -mt-2 -mr-2 size-7 shrink-0"
					onclick={() => dialog?.close()}
					aria-label="End the tour"
					title="End the tour (Esc)"
				>
					<X class="size-4 pointer-coarse:size-5" aria-hidden="true" />
				</button>
			</div>
			<div class="mt-4 flex items-center gap-2">
				<!-- Where you are in the tour, as dots: the count is read out with the step above. -->
				<span class="mr-auto flex items-center gap-1" aria-hidden="true">
					{#each steps as s, i (s.target)}
						<span class="size-1.5 rounded-full {i === index ? 'bg-fg' : 'bg-line-strong'}"></span>
					{/each}
				</span>
				{#if index > 0}
					<button class="btn btn-ghost btn-sm" onclick={back}>Back</button>
				{/if}
				<button bind:this={nextButton} class="btn btn-primary btn-sm" onclick={next}>
					{last ? 'Done' : 'Next'}
				</button>
			</div>
			{#if last && more.length}
				<!-- Asked, not assumed: most people who manage an event came to read the answer. -->
				<div class="mt-3 flex items-center gap-2 border-t border-line pt-3">
					<p class="mr-auto text-13 text-fg-2">You manage this event.</p>
					<button class="btn btn-secondary btn-sm" onclick={carryOn}>Tour admin controls</button>
				</div>
			{/if}
		</div>
	{/if}
</dialog>

<style>
	.tour {
		position: fixed;
		inset: 0;
		width: 100%;
		height: 100%;
		max-width: none;
		max-height: none;
		margin: 0;
		padding: 0;
		border: 0;
		overflow: hidden;
		background: transparent;
		color: var(--fg);
	}
	/* The dimming is the lit area's own shadow, so the backdrop stays clear. */
	.tour::backdrop {
		background: transparent;
	}
	.tour.unlit {
		background: var(--dim);
	}
	.lit {
		position: absolute;
		border-radius: 10px;
		box-shadow:
			0 0 0 2px var(--fg),
			0 0 0 200vmax var(--dim);
		pointer-events: none;
	}
	.tip {
		position: absolute;
		width: min(21rem, calc(100% - 16px));
		max-height: calc(100% - 16px);
		overflow-y: auto;
		padding: calc(var(--spacing) * 4);
	}
	@media (prefers-reduced-motion: no-preference) {
		.lit,
		.tip {
			transition:
				left 200ms ease,
				top 200ms ease,
				width 200ms ease,
				height 200ms ease;
		}
	}
</style>
