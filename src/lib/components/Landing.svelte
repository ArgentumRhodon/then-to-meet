<script lang="ts">
	import CircleAlert from '@lucide/svelte/icons/circle-alert';
	import Plus from '@lucide/svelte/icons/plus';
	import { onMount, untrack } from 'svelte';
	import { browser } from '$app/environment';
	import { openEvent } from '$lib/navigation';
	import { accounts } from '$lib/state/accounts.svelte';
	import { app } from '$lib/state/app.svelte';
	import { dashboard } from '$lib/state/dashboard.svelte';
	import { recent } from '$lib/state/recent.svelte';
	import SettingsMenu from '$lib/ui/SettingsMenu.svelte';
	import Wordmark from '$lib/ui/Wordmark.svelte';
	import { DEMO_ID } from '$lib/w2m/id';
	import Dashboard from './home/Dashboard.svelte';
	import DemoPreview from './home/DemoPreview.svelte';
	import LinkInput from './LinkInput.svelte';

	// Brings the dashboard up to date whenever the page shows, and when someone signs in or out.
	$effect(() => {
		void accounts.user?.uid;
		untrack(() => dashboard.refresh());
	});

	/** How long the page waits to hear about an account's events before it introduces itself anyway. */
	const PATIENCE_MS = 4000;

	/** Anyone with events to come back to gets them instead of the introduction. */
	const returning = $derived(recent.items.length > 0 || dashboard.yours.length > 0);

	/**
	 * Whether it's known there are none to come back to: nobody is signed in, or the account's
	 * recent list and its own events have both been read. Until then the page shows neither view,
	 * since either guess would be swapped for the other a moment later: the introduction for
	 * someone with events, or a list that starts to load for someone with none. The server never
	 * knows who's signed in, so it's the browser that decides.
	 */
	const settled = $derived(
		!accounts.enabled ||
			(browser &&
				accounts.resolved &&
				(!accounts.user || (recent.loaded && dashboard.readFor === accounts.user.uid)))
	);
	/**
	 * Once the introduction is up it stays up (signing in from it doesn't blank the page while the
	 * account is read), and it comes up regardless if the answer is taking too long.
	 */
	let revealed = $state(false);
	$effect(() => {
		if (settled) revealed = true;
	});
	onMount(() => {
		const timer = setTimeout(() => (revealed = true), PATIENCE_MS);
		return () => clearTimeout(timer);
	});
	const shown = $derived(settled || revealed);
</script>

<div class="flex min-h-dvh flex-col">
	<header class="mx-auto flex h-16 w-full max-w-6xl items-center justify-between px-5 sm:px-8">
		<Wordmark />
		<SettingsMenu />
	</header>

	{#if returning}
		<Dashboard />
	{:else}
		<!-- One screen: what it is and the way in on the left, the product itself on the right. The
		     preview is the demo event, working, so it stands in for a list of features. -->
		<main
			class="mx-auto grid w-full max-w-6xl flex-1 content-center items-center gap-x-16 gap-y-10 px-5 py-8 sm:px-8 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.05fr)] lg:py-12"
			class:invisible={!shown}
			aria-busy={!shown}
		>
			<div class="min-w-0" class:enter={shown}>
				<h1 class="text-4xl leading-[1.08] display text-balance sm:text-5xl">
					<!-- A line each, so a narrow column never breaks in the middle of the first. -->
					<span class="block">One poll.</span>
					<span class="block">The best time for every group.</span>
				</h1>
				<p class="mt-5 max-w-md text-base text-pretty text-fg-2 sm:text-[1.0625rem]">
					Everyone adds when they’re free. Then pick the people a meeting needs, or save them as a
					group, and ThenToMeet lists every time that fits, best first.
					{#if !accounts.enabled}
						Open the demo to see it work.
					{/if}
				</p>

				<div class="mt-8 max-w-md">
					<!-- Events, imported polls included, are kept in Firebase; without it there's the demo. -->
					<!-- Starting an event is the page's one filled action; importing a poll is the other way in. -->
					{#if accounts.enabled}
						<a class="btn btn-primary h-12 w-full text-base" href="/new">
							<Plus class="size-4 pointer-coarse:size-5" aria-hidden="true" />
							Create an event
						</a>
						<div class="mt-5">
							<LinkInput quiet label="Or import a When2Meet poll" onsubmit={openEvent} />
						</div>
					{/if}
					{#if app.error}
						<div
							class="mt-3 flex items-start gap-2 rounded-lg bg-danger-soft px-3 py-2.5 text-sm text-danger"
							role="alert"
						>
							<CircleAlert class="mt-0.5 size-4 shrink-0" aria-hidden="true" />
							<span>{app.error}</span>
						</div>
					{/if}
				</div>
			</div>

			<div class="min-w-0" class:enter={shown} class:enter-late={shown}>
				<DemoPreview onopen={() => openEvent(DEMO_ID)} />
			</div>
		</main>
	{/if}

	<footer
		class="mx-auto flex w-full max-w-6xl flex-wrap items-center justify-between gap-x-6 gap-y-1 px-5 py-6 text-13 text-fg-3 sm:px-8"
	>
		<span>Not affiliated with When2Meet.</span>
		<a class="hover:text-fg hover:underline" href="/privacy">Privacy</a>
	</footer>
</div>

<style>
	/* The start page arrives once, when it's known to be the page to show: the words, then the product. */
	@media (prefers-reduced-motion: no-preference) {
		.enter {
			animation: enter 600ms cubic-bezier(0.22, 1, 0.36, 1) both;
		}
		.enter-late {
			animation-delay: 120ms;
		}
	}
	@keyframes enter {
		from {
			opacity: 0;
			transform: translateY(10px);
		}
	}
</style>
