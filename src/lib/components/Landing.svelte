<script lang="ts">
	import CircleAlert from '@lucide/svelte/icons/circle-alert';
	import Plus from '@lucide/svelte/icons/plus';
	import { untrack } from 'svelte';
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

	/**
	 * Anyone with events to come back to gets them instead of the introduction, including someone
	 * signed in whose events are still loading.
	 */
	const returning = $derived(
		recent.items.length > 0 ||
			dashboard.yours.length > 0 ||
			(!!accounts.user && (recent.loading || dashboard.loading))
	);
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
		>
			<div class="enter min-w-0">
				<h1 class="text-4xl leading-[1.08] display text-balance sm:text-5xl">
					{#if accounts.enabled}
						Scheduling polls that rank the best times to meet
					{:else}
						Ranked meeting times for any When2Meet poll
					{/if}
				</h1>
				<p class="mt-5 max-w-md text-base text-pretty text-fg-2 sm:text-[1.0625rem]">
					{#if accounts.enabled}
						Paste a When2Meet link or start your own event. Mark who has to be there, and ThenToMeet
						lists every time that fits, best first.
					{:else}
						Paste a When2Meet link. Mark who has to be there, and ThenToMeet lists every time that
						fits, best first.
					{/if}
				</p>

				<div class="mt-8 max-w-md">
					<LinkInput size="lg" autofocus onsubmit={openEvent} />
					{#if app.error}
						<div
							class="mt-3 flex items-start gap-2 rounded-lg bg-danger-soft px-3 py-2.5 text-sm text-danger"
							role="alert"
						>
							<CircleAlert class="mt-0.5 size-4 shrink-0" aria-hidden="true" />
							<span>{app.error}</span>
						</div>
					{/if}
					{#if accounts.enabled}
						<a class="btn btn-secondary mt-3 h-12 w-full text-base" href="/new">
							<Plus class="size-4 text-fg-2 pointer-coarse:size-5" aria-hidden="true" />
							Create an event
						</a>
					{/if}
				</div>
			</div>

			<div class="enter enter-late min-w-0">
				<DemoPreview onopen={() => openEvent(DEMO_ID)} />
			</div>
		</main>
	{/if}

	<footer class="mx-auto w-full max-w-6xl px-5 py-6 text-13 text-fg-3 sm:px-8">
		Not affiliated with When2Meet.
	</footer>
</div>

<style>
	/* The start page arrives once: the words, then the product. */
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
