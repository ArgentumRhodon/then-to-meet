<script lang="ts">
	import Compass from '@lucide/svelte/icons/compass';
	import { prefersReducedMotion } from 'svelte/motion';
	import { slide } from 'svelte/transition';
	import { tour } from '$lib/state/tour.svelte';

	/**
	 * Offers the tour to someone who hasn't seen it: a banner across the top of the event, the first
	 * thing on the page, so it's read before anything else. It asks rather than starting on its own:
	 * most people open an event to add their times or read the answer, and shouldn't have to get
	 * past a walkthrough first.
	 */
	const id = $props.id();

	let { class: className = '' }: { class?: string } = $props();
</script>

{#if tour.offered}
	<section
		class="border-b border-line bg-accent-soft {className}"
		aria-labelledby="{id}-title"
		transition:slide={{ duration: prefersReducedMotion.current ? 0 : 200 }}
	>
		<!-- Centered as one group, so on a wide screen the buttons stay beside the question. -->
		<div class="flex flex-wrap items-center justify-center gap-x-4 gap-y-1.5 px-4 py-2">
			<p class="flex min-w-0 items-center gap-2 text-sm text-pretty">
				<Compass class="size-4.5 shrink-0 text-accent-fg" aria-hidden="true" />
				<span>
					<strong id="{id}-title" class="font-semibold">New to ThenToMeet?</strong>
					Take a one-minute tour of this page.
				</span>
			</p>
			<div class="flex items-center gap-1">
				<button class="btn btn-primary btn-sm" onclick={() => tour.start({ hint: true })}>
					Take the tour
				</button>
				<button class="btn btn-ghost btn-sm" onclick={() => tour.decline()}>No thanks</button>
			</div>
		</div>
	</section>
{/if}
