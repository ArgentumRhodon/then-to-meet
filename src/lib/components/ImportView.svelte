<script lang="ts">
	import CircleAlert from '@lucide/svelte/icons/circle-alert';
	import ExternalLink from '@lucide/svelte/icons/external-link';
	import Import from '@lucide/svelte/icons/import';
	import { onMount } from 'svelte';
	import { goto } from '$app/navigation';
	import { page } from '$app/state';
	import { formatDay } from '$lib/analysis/format';
	import { accounts } from '$lib/state/accounts.svelte';
	import { localZone } from '$lib/state/app.svelte';
	import { recent } from '$lib/state/recent.svelte';
	import { userData } from '$lib/state/userData';
	import type { W2MEvent } from '$lib/types';
	import SettingsMenu from '$lib/ui/SettingsMenu.svelte';
	import { toast } from '$lib/ui/toast.svelte';
	import Wordmark from '$lib/ui/Wordmark.svelte';
	import { fetchPoll } from '$lib/w2m/fetch';
	import { eventUrl } from '$lib/w2m/id';

	/**
	 * What a link to a When2Meet poll opens: the way to import it. ThenToMeet only works on its own
	 * events, so a poll is copied into one (the importer's) and that's what opens.
	 * Someone who already imported this poll is taken straight to their copy.
	 */
	let { id }: { id: string } = $props();

	let poll = $state.raw<W2MEvent | null>(null);
	let error = $state<string | null>(null);
	let loading = $state(true);
	let importing = $state(false);
	/** Whether someone who arrived signed in has been checked for a copy of their own. */
	let checked = $state(false);

	const load = async () => {
		loading = true;
		error = null;
		try {
			poll = await fetchPoll(id);
		} catch (e) {
			error = e instanceof Error ? e.message : String(e);
		} finally {
			loading = false;
		}
	};
	onMount(() => void load());

	/** The link to a copy, with whatever setup the link to the poll carried: people keep their IDs. */
	const copyLink = (copyId: string) =>
		page.url.searchParams.get('e') === id
			? `/${page.url.search.replace(`e=${id}`, `e=${copyId}`)}`
			: `/?e=${copyId}`;

	$effect(() => {
		if (!accounts.user) return;
		let current = true;
		accounts.findImport(id).then((copy) => {
			if (!current) return;
			// An import under way opens the copy itself, once all of it is written.
			if (copy && !importing) void goto(copyLink(copy), { replaceState: true });
			else checked = true;
		});
		return () => (current = false);
	});

	/** Nothing is offered until it's known whether there's a copy to go to instead. */
	const ready = $derived(
		!loading && accounts.resolved && (!accounts.user || checked || importing || !accounts.enabled)
	);

	const summary = $derived.by(() => {
		if (!poll) return '';
		const count = `${poll.people.length} ${poll.people.length === 1 ? 'person' : 'people'} responded`;
		if (poll.weekly) return `${count} · days of the week`;
		if (!poll.slots.length) return count;
		const zone = localZone();
		const first = formatDay(poll.slots[0].time, zone, false);
		const last = formatDay(poll.slots[poll.slots.length - 1].time, zone, false);
		return `${count} · ${first === last ? first : `${first} – ${last}`}`;
	});

	/** Copies the poll into the signed-in account (signing in first), then opens the copy. */
	const importNow = async () => {
		if (!ready || !poll || importing || accounts.busy) return;
		importing = true;
		try {
			if (!accounts.user && !(await accounts.signIn())) return;
			const copy = await accounts.importWhen2Meet(poll);
			if (!copy) return;
			// A poll that was on the recent list leaves it for the copy to take its place.
			recent.forget(poll.id);
			// A new copy starts with nothing saved: one imported before and deleted since had the
			// same ID, and its setup would mark everyone here as new.
			if (copy.created) await userData.dropEvent(copy.id);
			toast.show(copy.created ? 'Imported to ThenToMeet' : 'Opened your copy of this poll');
			await goto(copyLink(copy.id), { replaceState: true });
		} finally {
			importing = false;
		}
	};
</script>

<div class="flex min-h-dvh flex-col">
	<header class="mx-auto flex h-16 w-full max-w-6xl items-center justify-between px-5 sm:px-8">
		<Wordmark href="/" title="Back to start" />
		<SettingsMenu />
	</header>

	<main class="mx-auto flex w-full max-w-lg flex-1 flex-col justify-center px-5 pt-6 pb-16">
		<h1 class="text-3xl display text-balance">Import this When2Meet poll</h1>
		<p class="mt-3 text-15 text-pretty text-fg-2">
			ThenToMeet works on events of its own. Importing copies the poll, with everyone’s times as
			they are now, into an event you own. You can pull in later changes from When2Meet whenever you
			like.
		</p>

		<div class="card mt-6 p-4">
			{#if error}
				<div class="flex items-start gap-2 text-sm text-danger" role="alert">
					<CircleAlert class="mt-0.5 size-4 shrink-0" aria-hidden="true" />
					<span class="flex-1">{error}</span>
				</div>
				<button class="btn btn-secondary btn-sm mt-3" onclick={load}>Try again</button>
			{:else if !ready || !poll}
				<p class="animate-pulse text-sm text-fg-2" role="status">Loading poll…</p>
			{:else}
				<p class="truncate text-15 font-medium text-fg" dir="auto" title={poll.title}>
					{poll.title}
				</p>
				<p class="mt-0.5 text-13 text-fg-2">{summary}</p>
			{/if}
		</div>

		<div class="mt-4 flex flex-wrap gap-2">
			{#if accounts.enabled}
				<button
					class="btn btn-primary h-11 gap-2 px-5"
					onclick={importNow}
					aria-disabled={!ready || !poll || importing || accounts.busy}
				>
					<Import class="size-4 pointer-coarse:size-5" aria-hidden="true" />
					{importing ? 'Importing…' : accounts.user ? 'Import poll' : 'Sign in and import'}
				</button>
			{/if}
			<a
				class="btn btn-secondary h-11 gap-2 px-4"
				href={eventUrl(id)}
				target="_blank"
				rel="noopener noreferrer"
			>
				<ExternalLink class="size-4 text-fg-2 pointer-coarse:size-5" aria-hidden="true" />
				Open on When2Meet<span class="sr-only"> (opens in new tab)</span>
			</a>
		</div>

		{#if !accounts.enabled}
			<p class="mt-3 text-13 text-fg-3">
				This ThenToMeet isn’t set up to hold events, so polls can’t be imported here.
			</p>
		{/if}
	</main>
</div>
