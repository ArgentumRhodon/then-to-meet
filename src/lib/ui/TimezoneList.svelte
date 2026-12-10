<script lang="ts">
	import Check from '@lucide/svelte/icons/check';
	import { formatOffset } from '$lib/analysis/format';
	import { app, localZone } from '$lib/state/app.svelte';

	/** A searchable list of timezones; picking one switches the event's times to it. */
	let { onchoose }: { onchoose?: (zone: string) => void } = $props();

	let query = $state('');

	const local = localZone();

	const zones = (() => {
		try {
			const all = Intl.supportedValuesOf('timeZone');
			return all.includes('UTC') ? all : ['UTC', ...all];
		} catch {
			return ['UTC', local];
		}
	})();

	const place = (zone: string) => zone.split('/').pop()!.replaceAll('_', ' ');
	const region = (zone: string) => zone.split('/').slice(0, -1).join(' / ').replaceAll('_', ' ');

	const results = $derived.by(() => {
		const q = query.trim().toLowerCase().replaceAll(' ', '_');
		const list = q ? zones.filter((z) => z.toLowerCase().includes(q)) : zones;
		// Keep the viewer's own zone on top when it matches.
		return list.includes(local) ? [local, ...list.filter((z) => z !== local)] : list;
	});

	const choose = (zone: string) => {
		app.setZone(zone);
		onchoose?.(zone);
	};

	const focusOnMount = (node: HTMLInputElement) => node.focus();
</script>

<div class="border-b border-line p-2">
	<input
		class="input h-8 text-13 pointer-coarse:text-base"
		type="search"
		placeholder="Search city or region"
		aria-label="Search timezones"
		bind:value={query}
		{@attach focusOnMount}
		onkeydown={(e) => {
			if (e.key === 'Enter' && results[0]) choose(results[0]);
		}}
	/>
</div>
<!-- Plain buttons, not a listbox: a listbox's options can't hold buttons, and these need no arrow keys. -->
<ul class="max-h-72 overflow-y-auto p-1" aria-label="Timezones">
	{#each results as zone (zone)}
		<li>
			<button
				aria-current={zone === app.zone ? 'true' : undefined}
				class="flex min-h-8 w-full items-center gap-2 rounded-md px-3 py-1 text-left hover:bg-subtle pointer-coarse:min-h-10"
				onclick={() => choose(zone)}
			>
				<span class="min-w-0 flex-1">
					<span class="block truncate text-13 text-fg">
						{place(zone)}
						{#if zone === local}<span class="ml-1 text-11 text-accent-fg">Your timezone</span>{/if}
					</span>
					{#if region(zone)}<span class="block truncate text-11 text-fg-3">{region(zone)}</span
						>{/if}
				</span>
				<span class="text-11 text-fg-3 tabular">{formatOffset(zone)}</span>
				<Check
					class="size-3.5 shrink-0 pointer-coarse:size-4.5 {zone === app.zone
						? 'text-accent'
						: 'invisible'}"
					aria-hidden="true"
				/>
			</button>
		</li>
	{:else}
		<li class="px-3 py-3 text-13 text-fg-3">No timezones match.</li>
	{/each}
</ul>
