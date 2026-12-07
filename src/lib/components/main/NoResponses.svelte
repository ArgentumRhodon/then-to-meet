<script lang="ts">
	import Copy from '@lucide/svelte/icons/copy';
	import UserPlus from '@lucide/svelte/icons/user-plus';
	import { page } from '$app/state';
	import { inviteLink } from '$lib/share/invite';
	import { app } from '$lib/state/app.svelte';
	import { copyText } from '$lib/ui/toast.svelte';

	/**
	 * What an event with nobody in it shows where its results would be: there's nothing to rank or
	 * draw yet, so the useful thing is the way to get responses: the event's link, where anyone
	 * can add their times.
	 */
	const event = $derived(app.event!);
	const link = $derived(inviteLink(page.url.origin, event.id));
	const id = $props.id();
</script>

<div class="card p-4 shadow-card" role="group" aria-labelledby="{id}-title">
	<div class="flex items-start gap-3">
		<div class="flex size-9 shrink-0 items-center justify-center rounded-lg bg-subtle text-fg-2">
			<UserPlus class="size-4.5" aria-hidden="true" />
		</div>
		<div class="min-w-0">
			<p id="{id}-title" class="text-sm font-semibold text-fg">No responses yet</p>
			<p class="mt-0.5 text-13 text-pretty text-fg-2">
				Anyone with this link can add their times. No account needed.
			</p>
		</div>
	</div>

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
</div>
