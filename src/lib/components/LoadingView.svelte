<script lang="ts">
	/**
	 * While an event loads: the logo's mark, "to", built cell by cell the way a heatmap fills in,
	 * then a band of light that runs across it until the event arrives. The cells are the mark's
	 * own 4-unit squares and greens (brand.ts), drawn apart so they read as heatmap cells.
	 */
	const DARK = '#12813c';
	const MID = '#45c147';
	const LIGHT = '#b6ff85';

	/** [x, y, color], in the mark's units: "t" then "o". */
	const CELLS: [number, number, string][] = [
		[4, 0, MID],
		[0, 4, MID],
		[4, 4, LIGHT],
		[8, 4, MID],
		[4, 8, MID],
		[4, 12, MID],
		[8, 12, DARK],
		[14, 4, MID],
		[18, 4, MID],
		[22, 4, MID],
		[14, 8, MID],
		[18, 8, LIGHT],
		[22, 8, MID],
		[14, 12, MID],
		[18, 12, MID],
		[22, 12, DARK]
	];
	/** A cell's place along the diagonal the animation runs on, 0 to 1. */
	const along = (x: number, y: number) => (x + y * 0.5) / 28;
</script>

<main class="flex min-h-dvh flex-col items-center justify-center gap-6 px-6" aria-busy="true">
	<svg class="mark h-16 w-auto" viewBox="-0.5 -0.5 27 17" aria-hidden="true">
		{#each CELLS as [x, y, fill], i (i)}
			<rect
				class="cell"
				x={x + 0.3}
				y={y + 0.3}
				width="3.4"
				height="3.4"
				rx="0.9"
				{fill}
				style:--at={along(x, y)}
			/>
		{/each}
	</svg>
	<div class="text-center">
		<h1 class="sr-only">ThenToMeet</h1>
		<p class="status text-sm text-fg-2" role="status">Loading event…</p>
	</div>
</main>

<style>
	.cell {
		transform-box: fill-box;
		transform-origin: center;
	}
	.status {
		animation: fade-in 400ms 300ms ease-out both;
	}

	@media (prefers-reduced-motion: no-preference) {
		/* Each cell arrives in turn along the diagonal, then the shimmer loops, offset the same way. */
		.cell {
			animation:
				arrive 480ms cubic-bezier(0.34, 1.4, 0.64, 1) both,
				shimmer 1600ms ease-in-out infinite;
			animation-delay: calc(var(--at) * 420ms), calc(900ms + var(--at) * 700ms);
		}
	}
	@media (prefers-reduced-motion: reduce) {
		.cell {
			animation: soft 2s ease-in-out infinite;
		}
		.status {
			animation: none;
		}
	}

	@keyframes arrive {
		from {
			opacity: 0;
			transform: scale(0.3);
		}
	}
	@keyframes shimmer {
		0%,
		60%,
		100% {
			opacity: 1;
			transform: none;
		}
		25% {
			opacity: 0.35;
			transform: scale(0.82);
		}
	}
	@keyframes soft {
		50% {
			opacity: 0.6;
		}
	}
	@keyframes fade-in {
		from {
			opacity: 0;
		}
	}
</style>
