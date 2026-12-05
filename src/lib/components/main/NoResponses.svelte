<script lang="ts">
	import Copy from '@lucide/svelte/icons/copy';
	import ExternalLink from '@lucide/svelte/icons/external-link';
	import UserPlus from '@lucide/svelte/icons/user-plus';
	import { page } from '$app/state';
	import { inviteLink } from '$lib/share/invite';
	import { app } from '$lib/state/app.svelte';
	import { copyText } from '$lib/ui/toast.svelte';
	import { eventUrl } from '$lib/w2m/id';

	/**
	 * What an event with nobody in it shows where its results would be: there's nothing to rank or
	 * draw yet, so the useful thing is the way to get responses. ThenToMeet's own events are
	 * answered through their link; a When2Meet poll is answered on When2Meet.
	 */
	const event = $derived(app.event!);
	const native = $derived(event.source === 'thentomeet');
	const link = $derived(inviteLink(page.url.origin, event.id));
	const id = $props.id();
</script>

<div class="card p-4 shadow-card" role="group" aria-labelledby="{id}-title">
	<div class="flex items-start gap-3">
		<div
			class="flex size-9 shrink-0 items-center justify-center rounded-lg bg-accent-soft text-accent-fg"
		>
			<UserPlus class="size-4.5" aria-hidden="true" />
		</div>
		<div class="min-w-0">
			<p id="{id}-title" class="text-sm font-semibold text-fg">No responses yet</p>
			<p class="mt-0.5 text-13 text-pretty text-fg-2">
				{#if native}
					Send people this link. Anyone with it can add their times, no account needed.
				{:else}
					Nobody has added times to this poll. People respond on When2Meet, and their times show up
					here.
				{/if}
			</p>
		</div>
	</div>

	{#if native}
		<div class="mt-3 flex gap-2">
			<label for="{id}-link" class="sr-only">Link to this event</label>
			<!-- Read-only, and selected on focus, so it can also be copied by hand. -->
			<input
				id="{id}-link"
				class="input h-9 min-w-0 flex-1 text-13 text-fg-2"
				type="text"
				readonly
				value={link}
				onfocus={(e) => e.currentTarget.select()}
			/>
			<button class="btn btn-primary shrink-0" onclick={() => copyText(link, 'Link copied')}>
				<Copy class="size-4 pointer-coarse:size-5" aria-hidden="true" />
				Copy link
			</button>
		</div>
	{:else}
		<a
			class="btn btn-secondary mt-3"
			href={eventUrl(event.id)}
			target="_blank"
			rel="noopener noreferrer"
		>
			<ExternalLink class="size-4 text-fg-2 pointer-coarse:size-5" aria-hidden="true" />
			Open on When2Meet<span class="sr-only"> (opens in new tab)</span>
		</a>
	{/if}
</div>
