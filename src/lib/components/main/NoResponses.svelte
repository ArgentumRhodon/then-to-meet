<script lang="ts">
	import Copy from '@lucide/svelte/icons/copy';
	import { page } from '$app/state';
	import { inviteLink } from '$lib/share/invite';
	import { app } from '$lib/state/app.svelte';
	import { copyText } from '$lib/ui/toast.svelte';

	/**
	 * What an event with nobody in it shows in place of its results, centred where the heatmap
	 * would be: there's nothing to rank or draw yet, so the useful thing is the way to get
	 * responses, the event's link, where anyone can add their times.
	 */
	const event = $derived(app.event!);
	const link = $derived(inviteLink(page.url.origin, event.id));
	const id = $props.id();

	/** The event's own days, as an empty heatmap in miniature: what fills in once people answer. */
	const days = $derived((app.grid?.days ?? []).slice(0, 7));
	const ROWS = 6;

	/*
	 * The miniature is a small live field, not a played animation. Each cell holds some heat, which
	 * fades fast. The pointer warms the cells around it, hottest right under it, so moving across
	 * the area (it listens across the whole empty section, not just the grid) leaves a trail in the
	 * logo's greens. A press or tap sends a ring out from where it landed. Copying the link sends a
	 * quicker, brighter ring out from the button: every cell flashes lime and pops as it passes.
	 * Heat shows in steps, as the heatmap's colors do: none, then the logo's dark, mid and light
	 * green.
	 */
	/** How far the pointer warms, in pixels from a cell's edge. */
	const REACH = 64;
	/** How fast heat fades: it falls to about a third in this many milliseconds. */
	const FADE_MS = 240;

	interface Ring {
		x: number;
		y: number;
		start: number;
		/** Pixels a millisecond. */
		speed: number;
		/** How thick the ring is, in pixels. */
		width: number;
		heat: number;
		/** The copy-link burst: every cell it passes pops, in lime. */
		burst: boolean;
	}

	let grid = $state<HTMLElement>();
	let cells: HTMLElement[] = [];
	let heat = new Float32Array(0);
	let shown = new Int8Array(0);
	let popped = new Uint8Array(0);
	let rings: Ring[] = [];
	let pointer: { x: number; y: number } | null = null;
	let frame = 0;
	let last = 0;
	const still =
		typeof matchMedia !== 'undefined' && matchMedia('(prefers-reduced-motion: reduce)').matches;

	const level = (h: number) => (h < 0.14 ? 0 : h < 0.42 ? 1 : h < 0.72 ? 2 : 3);

	const tick = (now: number) => {
		frame = 0;
		const dt = last ? Math.min(now - last, 120) : 16;
		last = now;
		const fade = Math.exp(-dt / FADE_MS);
		// Read every position first, then write, so the frame lays out once.
		const rects = cells.map((cell) => cell.getBoundingClientRect());
		rings = rings.filter((ring) => (now - ring.start) * ring.speed < 420);
		let warm = false;
		cells.forEach((cell, i) => {
			const r = rects[i];
			const c = { x: r.left + r.width / 2, y: r.top + r.height / 2 };
			let h = heat[i] * fade;
			let pop = false;
			if (pointer) {
				// From the cell's edge, so the one under the pointer is always the brightest.
				const dx = Math.max(r.left - pointer.x, 0, pointer.x - r.right);
				const dy = Math.max(r.top - pointer.y, 0, pointer.y - r.bottom);
				const near = 1 - Math.hypot(dx, dy) / REACH;
				if (near > 0) h = Math.max(h, dx || dy ? 0.85 * near ** 1.6 : 1);
			}
			for (const ring of rings) {
				const front = (now - ring.start) * ring.speed;
				const off = Math.abs(Math.hypot(c.x - ring.x, c.y - ring.y) - front);
				if (off < ring.width) {
					h = Math.max(h, ring.heat * (1 - off / ring.width));
					if (ring.burst && off < ring.width * 0.6) pop = true;
				}
			}
			heat[i] = h;
			if (h > 0.01) warm = true;
			const l = level(h);
			if (l !== shown[i]) {
				shown[i] = l;
				if (l) cell.dataset.level = String(l);
				else delete cell.dataset.level;
			}
			if (Number(pop) !== popped[i]) {
				popped[i] = Number(pop);
				cell.toggleAttribute('data-pop', pop);
			}
		});
		// Rest when nothing is warm or moving; the next pointer move wakes it.
		if (warm || rings.length || pointer) wake();
		else last = 0;
	};
	const wake = () => {
		if (!frame) frame = requestAnimationFrame(tick);
	};

	const ring = (x: number, y: number, burst: boolean) => {
		rings.push(
			burst
				? { x, y, start: performance.now(), speed: 1.4, width: 34, heat: 1, burst }
				: { x, y, start: performance.now(), speed: 0.75, width: 26, heat: 0.6, burst }
		);
		wake();
	};

	/** Gathers the cells, and listens across the whole empty section, so the grid answers early. */
	const field = (node: HTMLElement) => {
		cells = [...node.querySelectorAll<HTMLElement>('[data-cell]')];
		heat = new Float32Array(cells.length);
		shown = new Int8Array(cells.length);
		popped = new Uint8Array(cells.length);
		const area = node.closest('section') ?? node;
		const move = (e: PointerEvent) => {
			// A finger only counts while it's down on the grid itself (see the grid's handlers).
			if (e.pointerType !== 'mouse') return;
			pointer = { x: e.clientX, y: e.clientY };
			wake();
		};
		const leave = () => {
			pointer = null;
			wake();
		};
		area.addEventListener('pointermove', move);
		area.addEventListener('pointerleave', leave);
		// A hello as it opens: a soft ring from the top left, so it reads as alive at once.
		if (!still) {
			const r = node.getBoundingClientRect();
			setTimeout(() => ring(r.left, r.top, false), 160);
		}
		return () => {
			area.removeEventListener('pointermove', move);
			area.removeEventListener('pointerleave', leave);
			cancelAnimationFrame(frame);
			frame = 0;
			pointer = null;
			rings = [];
		};
	};

	/** Copying sends the burst out from the button, up through the grid. */
	const copy = (e: MouseEvent) => {
		copyText(link, 'Link copied');
		const r = (e.currentTarget as HTMLElement).getBoundingClientRect();
		ring(r.left + r.width / 2, r.top + r.height / 2, true);
	};
</script>

<div class="w-full max-w-md text-center" role="group" aria-labelledby="{id}-title">
	{#if days.length}
		{#key days.length}
			<!-- svelte-ignore a11y_no_static_element_interactions -->
			<div
				class="preview mx-auto flex w-fit touch-none gap-1.5"
				aria-hidden="true"
				bind:this={grid}
				{@attach field}
				onpointerdown={(e) => {
					ring(e.clientX, e.clientY, false);
					if (e.pointerType !== 'mouse') {
						pointer = { x: e.clientX, y: e.clientY };
						// So a finger that slides off the grid keeps painting until it lifts.
						try {
							grid?.setPointerCapture(e.pointerId);
						} catch {
							// Not a pointer the browser still knows; it just won't be held.
						}
					}
				}}
				onpointermove={(e) => {
					if (e.pointerType !== 'mouse' && e.buttons) {
						pointer = { x: e.clientX, y: e.clientY };
						wake();
					}
				}}
				onpointerup={(e) => {
					if (e.pointerType !== 'mouse') pointer = null;
				}}
				onpointercancel={() => (pointer = null)}
			>
				{#each days as day, d (day.key)}
					<div class="flex flex-col items-center gap-1" style:--d={d}>
						<span class="mb-0.5 text-11 text-fg-3">{day.weekday}</span>
						<!-- Drawn like a heatmap day: a rounded column, its rows split by hairlines. -->
						<span class="flex flex-col gap-px">
							{#each { length: ROWS }, r (r)}
								<span class="cell block h-3.5 w-7 bg-heat-0 sm:w-9" data-cell></span>
							{/each}
						</span>
					</div>
				{/each}
			</div>
		{/key}
	{/if}

	<h2 id="{id}-title" class="mt-6 text-xl display text-fg">No responses yet</h2>

	<div class="mt-6 flex gap-2 text-left">
		<label for="{id}-link" class="sr-only">Link to this event</label>
		<!-- Read-only, and selected on focus, so it can also be copied by hand. -->
		<input
			id="{id}-link"
			class="input h-10 min-w-0 flex-1 text-13 text-fg-2"
			type="text"
			readonly
			value={link}
			onfocus={(e) => e.currentTarget.select()}
		/>
		<button class="btn btn-primary h-10 shrink-0 active:scale-[0.97]" onclick={copy}>
			<Copy class="size-4 pointer-coarse:size-5" aria-hidden="true" />
			Copy link
		</button>
	</div>
</div>

<style>
	/* The columns snap in, left to right, as it opens. */
	.preview > div {
		animation: arrive 260ms cubic-bezier(0.2, 0.9, 0.3, 1.2) both;
		animation-delay: calc(var(--d) * 28ms);
	}
	@keyframes arrive {
		from {
			opacity: 0;
			translate: 0 8px;
			scale: 0.92;
		}
	}

	.cell {
		position: relative;
		transition:
			background-color 70ms linear,
			scale 160ms cubic-bezier(0.3, 1.6, 0.5, 1);
	}
	.cell:first-child {
		border-radius: 6px 6px 0 0;
	}
	.cell:last-child {
		border-radius: 0 0 6px 6px;
	}
	/* The logo's greens, the same on light and dark (see brand.ts). Global, as the attributes are
	   set from the script, where the compiler can't see them. */
	.cell:global([data-level='1']) {
		background-color: #12813c;
	}
	.cell:global([data-level='2']) {
		background-color: #45c147;
	}
	.cell:global([data-level='3']) {
		background-color: #b6ff85;
		scale: 1.06;
		z-index: 1;
	}
	.cell:global([data-pop]) {
		background-color: #b6ff85;
		scale: 1.18;
		z-index: 2;
		transition:
			background-color 0ms,
			scale 90ms cubic-bezier(0.3, 1.8, 0.5, 1);
	}

	/* Still colors that follow the pointer, with nothing that moves or grows. */
	@media (prefers-reduced-motion: reduce) {
		.preview > div {
			animation: none;
		}
		.cell,
		.cell:global([data-pop]) {
			transition: none;
			scale: 1;
		}
	}
</style>
