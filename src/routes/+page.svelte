<script lang="ts">
	import { afterNavigate, replaceState } from '$app/navigation';
	import { page } from '$app/state';
	import { untrack } from 'svelte';
	import ImportView from '$lib/components/ImportView.svelte';
	import Landing from '$lib/components/Landing.svelte';
	import LoadingView from '$lib/components/LoadingView.svelte';
	import Workspace from '$lib/components/Workspace.svelte';
	import { isImportableId } from '$lib/events/id';
	import { readShareParams } from '$lib/share/url';
	import { app } from '$lib/state/app.svelte';
	import type { PageProps } from './$types';

	let { data }: PageProps = $props();

	// The URL is the source of truth for which event is open; everything else syncs back into it.
	afterNavigate(({ to }) => {
		const share = readShareParams(to?.url ?? page.url);
		// A When2Meet poll isn't opened as it is; its link leads to importing it (see ImportView).
		if (!share.id || isImportableId(share.id)) {
			app.reset();
		} else if (share.id !== app.event?.id) {
			// On a first page load the server has usually fetched the event already.
			app.load(share.id, { ...share, event: data.event });
		}
	});

	// Keep the address bar shareable and remember this event's setup. The URL is read untracked:
	// navigating away changes it before afterNavigate closes the event, and rerunning then would
	// write the old event's link back over the new page's. It's compared with the address bar
	// itself, since replaceState doesn't update page.url: going back to the setup the page opened
	// with would otherwise look like no change and leave the last one showing.
	$effect(() => {
		if (!app.event || app.status !== 'ready') return;
		const search = app.search();
		untrack(() => {
			if (search !== location.search) replaceState(search, page.state);
		});
		app.persist();
	});

	const pendingId = $derived(readShareParams(page.url).id);
	const importId = $derived(pendingId && isImportableId(pendingId) ? pendingId : null);
	const name = $derived(app.event?.title ?? data.preview?.title);
	const title = $derived(
		importId
			? 'Import from When2Meet · ThenToMeet'
			: name
				? `${name} · ThenToMeet`
				: app.status === 'error' && app.error
					? 'Event not found · ThenToMeet'
					: 'ThenToMeet'
	);
</script>

<svelte:head>
	<title>{title}</title>
	<meta property="og:site_name" content="ThenToMeet" />
	<meta property="og:type" content="website" />
	<meta property="og:title" content={data.preview?.title ?? 'ThenToMeet'} />
	<meta
		property="og:description"
		content={data.preview?.description ??
			"One poll, the best time for every group: choose who's required, compare times, and share the result."}
	/>
	<!-- An event's heatmap, or the logo for a link that isn't to one. -->
	<meta property="og:image" content={data.image ?? `${page.url.origin}/brand/share.png`} />
	<meta property="og:image:type" content="image/png" />
	<meta property="og:image:width" content="1200" />
	<meta property="og:image:height" content="630" />
	<meta
		property="og:image:alt"
		content={data.image ? 'Heatmap of when people are free' : 'ThenToMeet'}
	/>
	<meta name="twitter:card" content="summary_large_image" />
</svelte:head>

{#if importId}
	{#key importId}
		<ImportView id={importId} />
	{/key}
{:else if app.event}
	<Workspace />
{:else if pendingId && app.status !== 'error'}
	<LoadingView />
{:else}
	<Landing />
{/if}
