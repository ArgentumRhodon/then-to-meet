<script lang="ts">
	import CircleAlert from '@lucide/svelte/icons/circle-alert';
	import Plus from '@lucide/svelte/icons/plus';
	import Share from '@lucide/svelte/icons/share';
	import ListOrdered from '@lucide/svelte/icons/list-ordered';
	import UserCheck from '@lucide/svelte/icons/user-check';
	import { untrack } from 'svelte';
	import { openEvent } from '$lib/navigation';
	import { accounts } from '$lib/state/accounts.svelte';
	import { app } from '$lib/state/app.svelte';
	import { dashboard } from '$lib/state/dashboard.svelte';
	import { recent } from '$lib/state/recent.svelte';
	import SettingsMenu from '$lib/ui/SettingsMenu.svelte';
	import { DEMO_ID } from '$lib/w2m/id';
	import Dashboard from './home/Dashboard.svelte';
	import LinkInput from './LinkInput.svelte';

	const features = [
		{
			icon: UserCheck,
			title: "Choose who's required",
			body: 'Mark who has to be there, who would be nice to have, and who to skip.'
		},
		{
			icon: ListOrdered,
			title: 'Find the best times',
			body: 'See every window that fits your meeting needs, plus near misses.'
		},
		{
			icon: Share,
			title: 'Share the results',
			body: "Once you've found a meeting time that works for you, share it with others or add it to your calendar."
		}
	];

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
	<header class="mx-auto flex w-full max-w-5xl items-center justify-between px-5 py-4">
		<span class="text-15 font-semibold tracking-tight">ThenToMeet</span>
		<SettingsMenu />
	</header>

	{#if returning}
		<Dashboard />
	{:else}
		<main class="mx-auto flex w-full max-w-5xl flex-1 flex-col px-5 pt-10 pb-16 sm:pt-20">
			<div class="mx-auto w-full max-w-xl text-center">
				<h1
					class="text-3xl font-semibold tracking-tight text-balance sm:text-[2.5rem] sm:leading-[1.1]"
				>
					Find the time that actually works
				</h1>
				<p class="mt-4 text-base text-pretty text-fg-2">
					{#if accounts.enabled}
						Paste a When2Meet link or create an event of your own, then choose who’s required, rank
						the best meeting times, and share the result.
					{:else}
						Paste a When2Meet link to choose who’s required, rank the best meeting times, and share
						the result.
					{/if}
				</p>
			</div>

			<div class="mx-auto mt-8 w-full max-w-xl">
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
				<!-- Starting an event is the other way in, so it's a button of its own rather than a link
				     in the small print. The demo stays a link: it's a look around, not a way to start. -->
				<div
					class="mt-4 flex flex-wrap items-center justify-center gap-x-4 gap-y-2 text-sm text-fg-2"
				>
					{#if accounts.enabled}
						<span>No poll yet?</span>
						<a class="btn btn-secondary" href="/new">
							<Plus class="size-4 text-fg-2 pointer-coarse:size-5" aria-hidden="true" />
							Create an event
						</a>
					{:else}
						<span>No link handy?</span>
					{/if}
					<button
						class="font-medium text-accent-fg underline underline-offset-4 pointer-coarse:py-2"
						onclick={() => openEvent(DEMO_ID)}
					>
						{accounts.enabled ? 'or try a demo event' : 'Try a demo event'}
					</button>
				</div>
			</div>

			<section class="mt-16 grid gap-4 sm:grid-cols-3" aria-labelledby="features-heading">
				<h2 id="features-heading" class="sr-only">Features</h2>
				{#each features as feature (feature.title)}
					<div class="card p-5">
						<div
							class="flex size-9 items-center justify-center rounded-lg bg-accent-soft text-accent-fg"
						>
							<feature.icon class="size-4.5" aria-hidden="true" />
						</div>
						<h3 class="mt-4 text-sm font-semibold">{feature.title}</h3>
						<p class="mt-1.5 text-sm text-fg-2">{feature.body}</p>
					</div>
				{/each}
			</section>
		</main>
	{/if}

	<footer class="mx-auto w-full max-w-5xl px-5 py-6 text-xs text-fg-2">
		ThenToMeet reads public When2Meet polls. It isn’t affiliated with When2Meet.
	</footer>
</div>
