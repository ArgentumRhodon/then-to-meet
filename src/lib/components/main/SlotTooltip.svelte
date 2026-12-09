<script lang="ts">
	import { formatDay, formatTimeRange } from '$lib/analysis/format';
	import { app } from '$lib/state/app.svelte';
	import Avatar from '$lib/ui/Avatar.svelte';
	import { heatColor } from '$lib/ui/heat';
	import { roleChip } from '$lib/ui/roleChip';

	let { slot }: { slot: number } = $props();

	// With any unsaved marks applied, as the results it shows were found on.
	const event = $derived(app.shown!);
	const zone = $derived(app.grid!.zone);
	const start = $derived(event.slots[slot].time);
	const free = $derived(new Set(event.slots[slot].available));

	const groups = $derived.by(() => {
		const available = [];
		const unavailable = [];
		const skipped = [];
		for (const person of event.people) {
			const role = app.effectiveRoleOf(person.id);
			if (role === 'skip') skipped.push(person);
			else if (free.has(person.id)) available.push({ ...person, role });
			else unavailable.push({ ...person, role });
		}
		return { available, unavailable, skipped };
	});
	const total = $derived(groups.available.length + groups.unavailable.length);

	/** Enough names to scan; a long list would run off the screen, and the tooltip can't scroll. */
	const LIMIT = 8;
	const shown = $derived(
		groups.unavailable.length > LIMIT + 1 ? groups.unavailable.slice(0, LIMIT) : groups.unavailable
	);
</script>

<div class="w-64 p-3">
	<div class="flex items-start justify-between gap-3">
		<div>
			<p class="text-xs text-fg-2">{formatDay(start, zone, event.weekly)}</p>
			<p class="text-sm font-semibold tabular">
				{formatTimeRange(start, start + event.slotSeconds, zone)}
			</p>
		</div>
		<p class="text-right">
			<span class="text-sm font-semibold tabular">{groups.available.length}/{total}</span>
			<span class="block text-xs text-fg-3">free</span>
		</p>
	</div>
	<div class="mt-2 h-1 overflow-hidden rounded-full bg-heat-0">
		<div
			class="h-full rounded-full"
			style:width="{total ? (groups.available.length / total) * 100 : 0}%"
			style:background={heatColor(groups.available.length, total)}
		></div>
	</div>

	{#if groups.unavailable.length}
		{#if app.attendance?.partial[slot]}
			<p class="mt-3 text-13 font-medium text-ok">All required can make it</p>
			<p class="mt-2 mb-1.5 text-xs text-fg-2">Optional, can’t make it</p>
		{:else}
			<p class="mt-3 mb-1.5 text-xs text-fg-2">Can’t make it</p>
		{/if}
		<ul class="space-y-1">
			{#each shown as person (person.id)}
				<li class="flex items-center gap-2 text-13">
					<Avatar id={person.id} name={person.name} size={18} />
					<span dir="auto" class="truncate rounded-full px-2 py-0.5 {roleChip(person.role)}"
						>{person.name}{#if person.role === 'optional'}<span class="sr-only">
								(optional)</span
							>{/if}</span
					>
				</li>
			{/each}
		</ul>
		{#if shown.length < groups.unavailable.length}
			<p class="mt-1 text-11 text-fg-3">and {groups.unavailable.length - shown.length} more</p>
		{/if}
	{:else if total}
		<p class="mt-3 text-13 font-medium text-ok">Everyone can make it</p>
	{/if}

	{#if groups.skipped.length}
		<p class="mt-3 text-11 text-fg-3">
			Skipped: {groups.skipped.length > 3
				? `${groups.skipped.length} people`
				: groups.skipped.map((p) => p.name).join(', ')}
		</p>
	{/if}
</div>
