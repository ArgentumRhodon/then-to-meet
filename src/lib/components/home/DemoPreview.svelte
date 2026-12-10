<script lang="ts">
	import ArrowRight from '@lucide/svelte/icons/arrow-right';
	import CalendarCheck from '@lucide/svelte/icons/calendar-check';
	import CalendarX from '@lucide/svelte/icons/calendar-x';
	import { findBestTimes, roleOf, slotAttendance } from '$lib/analysis/bestTimes';
	import { formatMinuteOfDay, formatTimeRange, formatWeekday } from '$lib/analysis/format';
	import { buildGrid } from '$lib/analysis/grid';
	import type { Role, Roles } from '$lib/types';
	import Avatar from '$lib/ui/Avatar.svelte';
	import { heatColor } from '$lib/ui/heat';
	import { DEMO_ZONE, demoEventHtml } from '$lib/w2m/demo';
	import { DEMO_ID } from '$lib/w2m/id';
	import { parseEvent } from '$lib/w2m/parse';

	/**
	 * The start page's picture of the product: the demo event, small, and working. Its roles are
	 * real buttons and the heatmap and best time answer them, run by the same code as an open event,
	 * so the page shows what ThenToMeet does rather than describing it.
	 */
	let { onopen }: { onopen: () => void } = $props();

	/** The meeting the preview looks for, in minutes. */
	const DURATION = 60;
	/** Pixels per slot row. */
	const ROW = 8;

	const NEXT: Record<Role, Role> = { required: 'optional', optional: 'skip', skip: 'required' };
	const LABEL: Record<Role, string> = {
		required: 'Required',
		optional: 'Optional',
		skip: 'Skipped'
	};
	const CHIP: Record<Role, string> = {
		required: 'bg-secondary-soft text-secondary-fg border-transparent',
		optional: 'border-line-strong text-fg-2',
		skip: 'border-dashed border-field-border text-fg-3'
	};

	const event = parseEvent(demoEventHtml(), DEMO_ID);
	const grid = buildGrid(event, DEMO_ZONE);

	let roles = $state<Roles>({});

	const attendance = $derived(slotAttendance(event, roles));
	/** Whether any time has everyone required but not everyone, which the heatmap stripes. */
	const anyPartial = $derived(attendance.partial.some(Boolean));
	const best = $derived(findBestTimes(event, grid, roles, DURATION));
	/** The first time everyone can make, or else the first that every required person can. */
	const top = $derived(best.everyone[0] ?? best.required[0] ?? null);

	/** Where the best time sits in its day's column, in rows. */
	const outline = $derived.by(() => {
		if (!top) return null;
		const rowOf = (slot: number) => {
			const day = grid.days[top.day];
			return grid.rows.findIndex((row) => day.slotByMinute.get(row.minute) === slot);
		};
		const from = rowOf(top.startSlot);
		return { day: top.day, top: from * ROW, height: (rowOf(top.endSlot) - from + 1) * ROW };
	});

	const fit = $derived.by(() => {
		if (!best.considered) return 'Everyone is skipped';
		if (!top) return 'Nothing fits a 1h meeting';
		if (top.tier === 'everyone') return 'Everyone can make it';
		return `All required can make it · ${top.attendees.length} of ${best.considered}`;
	});

	/** Every other hour gets a label, so the rail stays quiet. */
	const labels = $derived(
		grid.rows
			.map((row, i) => ({ row, i }))
			.filter(({ row }) => row.minute % 120 === 60)
			.map(({ row, i }) => ({ top: i * ROW, text: formatMinuteOfDay(row.minute) }))
	);
</script>

<div class="frame card overflow-hidden shadow-pop" role="group" aria-label="Demo event">
	<div class="flex h-12 items-center gap-2 border-b border-line pr-2 pl-4">
		<p class="min-w-0 flex-1 truncate text-13">
			<span class="font-medium">Design team sync</span>
			<span class="text-fg-3">· {event.people.length} people</span>
		</p>
		<button class="btn btn-secondary btn-sm" onclick={onopen}>
			Open the demo
			<ArrowRight class="size-3.5 pointer-coarse:size-4.5" aria-hidden="true" />
		</button>
	</div>

	<div class="grid sm:grid-cols-[13.5rem_minmax(0,1fr)]">
		<ul class="hidden border-r border-line p-2 sm:block" aria-label="People and their roles">
			{#each event.people as person (person.id)}
				{@const role = roleOf(roles, person.id)}
				<li class="flex h-9 items-center gap-2 px-2">
					<Avatar
						id={person.id}
						name={person.name}
						size={22}
						class={role === 'skip' ? 'opacity-55' : ''}
					/>
					<span
						class="min-w-0 flex-1 truncate text-13 {role === 'skip'
							? 'text-fg-3 line-through'
							: ''}"
					>
						{person.name.split(' ')[0]}
					</span>
					<button
						class="h-6 shrink-0 rounded-full border px-2 text-11 font-medium transition-colors hover:border-fg-3 {CHIP[
							role
						]}"
						onclick={() => (roles = { ...roles, [person.id]: NEXT[role] })}
						aria-label="{person.name} is {LABEL[role].toLowerCase()}. Change to {LABEL[
							NEXT[role]
						].toLowerCase()}"
					>
						{LABEL[role]}
					</button>
				</li>
			{/each}
		</ul>

		<div
			class="flex gap-2 bg-canvas px-4 pt-4 pb-3"
			role="img"
			aria-label="Heatmap of when people are free{anyPartial
				? ', striped where everyone required is free'
				: ''}"
		>
			<div
				class="relative w-10 shrink-0 font-mono text-[0.625rem] text-fg-3"
				style:margin-top="calc(var(--spacing) * 6)"
			>
				{#each labels as label (label.top)}
					<span
						class="absolute right-0 -translate-y-1/2 whitespace-nowrap"
						style:top="{label.top}px"
					>
						{label.text}
					</span>
				{/each}
			</div>
			<div class="min-w-0 flex-1">
				<div
					class="grid gap-1"
					style:grid-template-columns="repeat({grid.days.length}, minmax(0, 1fr))"
				>
					{#each grid.days as day, d (day.key)}
						<div class="min-w-0">
							<p class="h-6 truncate text-center text-11 text-fg-3">{day.weekday}</p>
							<div class="relative">
								<div class="overflow-hidden rounded-[5px]">
									{#each grid.rows as row (row.minute)}
										{@const slot = day.slotByMinute.get(row.minute)}
										<div
											class="cell"
											class:hour={row.hour}
											style:height="{ROW}px"
											class:partial={slot !== undefined && attendance.partial[slot]}
											style:--base={slot === undefined
												? 'transparent'
												: heatColor(attendance.counts[slot], attendance.total)}
										></div>
									{/each}
								</div>
								{#if outline?.day === d}
									<div
										class="pick"
										style:top="{outline.top}px"
										style:height="{outline.height}px"
									></div>
								{/if}
							</div>
						</div>
					{/each}
				</div>
				<!-- Always its height, so the card doesn't move as the stripes come and go. -->
				<p class="mt-2 flex h-3.5 items-center justify-end gap-2 text-11 text-fg-3">
					{#if anyPartial}
						<span class="partial h-2.5 w-4 rounded-[2px]" style:--base={heatColor(3, 4)}></span>
						All required free
					{/if}
				</p>
			</div>
		</div>
	</div>

	<div class="flex items-center gap-3 border-t border-line px-4 py-3" aria-live="polite">
		{#if top}
			<CalendarCheck class="size-4.5 shrink-0 text-accent-fg" aria-hidden="true" />
			<p class="min-w-0 flex-1 text-13">
				<span class="font-medium tabular">
					{formatWeekday(top.start, DEMO_ZONE)} · {formatTimeRange(top.start, top.end, DEMO_ZONE)}
				</span>
				<span class="text-fg-2">· {fit}</span>
			</p>
		{:else}
			<CalendarX class="size-4.5 shrink-0 text-fg-3" aria-hidden="true" />
			<p class="min-w-0 flex-1 text-13 text-fg-2">{fit}</p>
		{/if}
	</div>
</div>

<style>
	.cell {
		background: var(--base);
		transition: background-color 200ms ease-out;
	}
	/* Everyone required is free but someone optional is not: the real heatmap's stripes, with a tile
	   one row tall so they run unbroken down a column. */
	.partial {
		background:
			linear-gradient(
					135deg,
					var(--heat-high) 25%,
					transparent 25% 50%,
					var(--heat-high) 50% 75%,
					transparent 75%
				)
				0 0 / 8px 8px,
			linear-gradient(var(--heat-veil), var(--heat-veil)),
			var(--base, var(--heat-0));
	}
	.cell.hour:not(:first-child) {
		box-shadow: inset 0 1px 0 color-mix(in oklab, var(--canvas) 55%, transparent);
	}
	/* The best time, outlined like a picked time on the real heatmap. */
	.pick {
		position: absolute;
		inset-inline: 0;
		border-radius: 5px;
		box-shadow:
			0 0 0 2px var(--canvas),
			0 0 0 4px var(--fg);
		pointer-events: none;
	}
</style>
