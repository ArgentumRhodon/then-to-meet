<script lang="ts">
	import { untrack } from 'svelte';
	import { closeEvent } from '$lib/navigation';
	import { app } from '$lib/state/app.svelte';
	import { respond } from '$lib/state/respond.svelte';
	import { tour } from '$lib/state/tour.svelte';
	import { isTyping } from '$lib/ui/keys';
	import { layout } from '$lib/ui/layout.svelte';
	import SettingsMenu from '$lib/ui/SettingsMenu.svelte';
	import Wordmark from '$lib/ui/Wordmark.svelte';
	import EventHeader from './main/EventHeader.svelte';
	import Heatmap from './main/Heatmap.svelte';
	import NoResponses from './main/NoResponses.svelte';
	import BestTimesPanel from './sidebar/BestTimesPanel.svelte';
	import EventSwitcher from './sidebar/EventSwitcher.svelte';
	import PeoplePanel from './sidebar/PeoplePanel.svelte';
	import RespondCard from './sidebar/RespondCard.svelte';
	import Tour from './tour/Tour.svelte';
	import TourOffer from './tour/TourOffer.svelte';

	// Unsaved marks belong to the event they were made on. The id, not the event: a live update
	// replaces the event, and mustn't throw away what's being marked.
	const eventId = $derived(app.event?.id);
	/**
	 * Nobody has added times: no heatmap or best times yet, only the way to get responses, centred
	 * where they'll be. Marking your own times brings the grid back.
	 */
	const noResponses = $derived(!!app.event && !app.event.people.length && !respond.active);
	/** Results for the main area: the heatmap and best times, unless marking or nobody answered. */
	const results = $derived(!respond.active && !noResponses);
	$effect(() => {
		void eventId;
		untrack(() => respond.stop());
	});

	// A tour started from the start page waits for its event (the demo) to be on screen.
	$effect(() => {
		const id = app.event?.id;
		if (id) untrack(() => tour.arrived(id));
	});

	/**
	 * Escape anywhere backs out a step: the one-person view, then a pinned best time or the picked
	 * times, then the checked people. A menu or text field that used the key first keeps it, and so does an open dialog,
	 * whose Escape closes it and nothing else.
	 */
	const onkeydown = (e: KeyboardEvent) => {
		if (e.key !== 'Escape' || e.defaultPrevented || isTyping(document.activeElement)) return;
		if (document.querySelector('dialog[open]')) return;
		const card = document.activeElement?.closest('[data-result]');
		const left = app.back();
		if (!left) return;
		e.preventDefault();
		// Unpinning folds the card away; keep focus on it rather than losing it with its details.
		if (left === 'selection') card?.querySelector<HTMLElement>('[aria-expanded]')?.focus();
	};
</script>

<svelte:window {onkeydown} />

<!-- Past the event header and the people list, which can be long, to the answer. -->
<a
	href="#results"
	class="sr-only z-50 rounded-lg bg-accent px-3 py-2 text-sm font-medium text-on-accent focus:not-sr-only focus:fixed focus:top-2 focus:left-2"
>
	Skip to results
</a>

<div class="workspace grid min-h-dvh lg:h-dvh lg:overflow-hidden">
	<!-- First on the page, so a newcomer reads it before anything else. Its row is empty, and so
	     takes no room, unless the tour is on offer. -->
	<TourOffer class="[grid-area:offer]" />

	<!-- Above the sidebar (z-10) so its menus open over it. -->
	<div
		class="relative z-30 flex min-h-14 flex-wrap items-center gap-2 border-b border-line bg-panel px-4 [grid-area:brand] lg:h-auto lg:border-r"
	>
		<Wordmark
			compact
			href="/"
			title="Back to start"
			onclick={(e) => {
				e.preventDefault();
				closeEvent();
			}}
		/>
		<div class="ml-auto flex items-center gap-1.5">
			<EventSwitcher />
			<!-- On narrow screens this bar is the top of the page, so the settings menu sits here; the
			     wide layout puts it in the event header. -->
			<div class="lg:hidden">
				<SettingsMenu />
			</div>
		</div>
	</div>

	<EventHeader class="[grid-area:header]" />

	<aside
		class="relative z-10 border-b border-line bg-panel [grid-area:side] lg:overflow-y-auto lg:border-r lg:border-b-0"
		aria-label={layout.resultsInSide ? 'Best times and people' : 'People'}
	>
		<!-- Events are answered right here (the demo has nobody to answer for). Responding is what
		     most visitors came to do, so it leads the people column. -->
		{#if app.event?.source === 'thentomeet'}
			<RespondCard />
		{/if}
		<!-- Too narrow for a column of its own: best times joins people, so the heatmap keeps the
		     whole main area. It goes first, since it's the answer, and a long people list would
		     otherwise push it out of sight. -->
		<!-- While times are being marked, best times and people step aside: the card holds every
		     control for it, and on a phone the grid comes right after it. -->
		{#if layout.resultsInSide && results}
			<BestTimesPanel />
		{/if}
		<!-- Groups and filters belong to one event, so start fresh when the event changes. -->
		{#key app.event?.id}
			<!-- Without a column of their own, people sit above the results in the page, and a long
			     list would push the heatmap and best times off the first screen. So they start folded
			     (the header still says how many are required), on tablets as on phones. Hidden, not
			     removed, while marking, so groups and selections are as they were afterwards. -->
			<div class:hidden={respond.active}>
				<PeoplePanel startOpen={layout.sideColumn} />
			</div>
		{/key}
	</aside>

	<!-- The results, in reading order: the heatmap, then best times. Wide screens put them side by
	     side, each with its own scroll; narrow ones let the page flow. -->
	<!-- The page's main landmark at every width, heatmap or not: this is where the answer is. -->
	<main
		class="min-w-0 outline-none [grid-area:main] lg:overflow-hidden xl:grid xl:grid-rows-[minmax(0,1fr)] {results
			? 'xl:grid-cols-[minmax(0,1fr)_min(22rem,30vw)]'
			: 'xl:grid-cols-1'}"
		id="results"
		tabindex="-1"
		aria-label="Results"
	>
		<!-- Too narrow for the grid to read well: best times covers it instead. Marking your times
		     is done on it, though, so it's there for that at any width. -->
		{#if noResponses}
			<section
				class="flex min-h-[60dvh] items-center justify-center bg-page px-6 py-12 lg:h-full lg:min-h-0"
				aria-label="Responses"
			>
				<NoResponses />
			</section>
		{:else if layout.showHeatmap || respond.active}
			<section
				class="min-h-0 lg:flex lg:h-full lg:flex-col"
				aria-label="Availability heatmap"
				data-tour="heatmap"
			>
				<Heatmap class="lg:flex-1" />
			</section>
		{/if}

		{#if !layout.resultsInSide && results}
			<div
				class="bg-panel xl:min-h-0 xl:overflow-y-auto {layout.showHeatmap || respond.active
					? 'border-t border-line xl:border-t-0 xl:border-l'
					: ''}"
			>
				<BestTimesPanel />
			</div>
		{/if}
	</main>

	{#if app.status === 'loading'}
		<div
			class="fixed inset-x-0 top-0 z-50 h-0.5 overflow-hidden bg-accent-soft"
			role="progressbar"
			aria-label="Loading event"
		>
			<div class="loading-bar h-full w-1/3 bg-accent"></div>
		</div>
	{/if}
</div>

{#if tour.active}
	<Tour />
{/if}

<style>
	.workspace {
		grid-template-columns: minmax(0, 1fr);
		/* When everything is folded away and the page is shorter than the screen, the spare height
		   goes to the last row, not spread across the bars above it. */
		grid-template-rows: auto auto auto auto 1fr;
		grid-template-areas: 'offer' 'brand' 'header' 'side' 'main';
	}
	@media (min-width: 64rem) {
		.workspace {
			/* Capped by the window too, so very large text can't squeeze the heatmap out. At the
			   default size it's 23rem from 1024px up. */
			grid-template-columns: min(23rem, 36vw) minmax(0, 1fr);
			grid-template-rows: auto auto minmax(0, 1fr);
			grid-template-areas: 'offer offer' 'brand header' 'side main';
		}
	}
	.loading-bar {
		animation: slide 1s ease-in-out infinite;
	}
	@keyframes slide {
		from {
			transform: translateX(-100%);
		}
		to {
			transform: translateX(300%);
		}
	}
</style>
