<script lang="ts">
	import { MARK, WORDMARK } from './brand';

	/**
	 * The logo: the name on one line, with "to" as the mark. The letters take the text color, so
	 * it follows the theme. A link when it has somewhere to go (every page but the start page).
	 */
	let {
		href,
		title,
		onclick,
		compact = false
	}: {
		href?: string;
		title?: string;
		onclick?: (e: MouseEvent) => void;
		/** On a narrow screen, only the mark: for a bar that shares its row with other controls. */
		compact?: boolean;
	} = $props();
</script>

{#snippet mark()}
	{#each MARK.shapes as shape (shape.fill)}
		<path fill={shape.fill} d={shape.d} />
	{/each}
{/snippet}

{#snippet content()}
	{#if compact}
		<svg
			class="h-5 w-auto shrink-0 sm:hidden"
			viewBox="0 0 {MARK.width} {MARK.height}"
			role="img"
			aria-label="ThenToMeet"
		>
			{@render mark()}
		</svg>
	{/if}
	<svg
		class={['h-5 w-auto shrink-0', compact && 'max-sm:hidden']}
		viewBox="0 0 {WORDMARK.width} {WORDMARK.height}"
		role="img"
		aria-label="ThenToMeet"
	>
		<path fill="currentColor" fill-rule="evenodd" d={WORDMARK.letters} />
		<g transform="translate({WORDMARK.markX} {WORDMARK.markY})">{@render mark()}</g>
	</svg>
{/snippet}

{#if href}
	<a {href} {title} {onclick} class="inline-flex h-10 items-center rounded-md">
		{@render content()}
	</a>
{:else}
	<span class="inline-flex h-10 items-center">{@render content()}</span>
{/if}
