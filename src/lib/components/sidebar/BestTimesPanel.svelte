<script lang="ts">
	import X from '@lucide/svelte/icons/x';
	import { blockers, type TimeBlock } from '$lib/analysis/bestTimes';
	import { DURATION_STEP, MIN_DURATION } from '$lib/analysis/duration';
	import { formatDuration } from '$lib/analysis/format';
	import type { MeetingSet, MeetingsPerWeek } from '$lib/analysis/meetingSets';
	import { tick } from 'svelte';
	import { app } from '$lib/state/app.svelte';
	import { layout } from '$lib/ui/layout.svelte';
	import PickedTime from '../main/PickedTime.svelte';
	import BlockCard from './BlockCard.svelte';
	import DurationPicker from './DurationPicker.svelte';
	import Section from './Section.svelte';
	import SetCard from './SetCard.svelte';

	const LIMIT = 4;

	const PER_WEEK: { value: MeetingsPerWeek; label: string; phrase: string }[] = [
		{ value: 1, label: 'Once', phrase: 'once a week' },
		{ value: 2, label: 'Twice', phrase: 'twice a week' },
		{ value: 3, label: '3 times', phrase: 'three times a week' }
	];

	let expanded = $state<Record<string, boolean>>({});

	/** Meeting two or three times a week lists sets of times instead of single ones. */
	const sets = $derived(app.meetingSets);
	const results = $derived(sets ?? app.best);
	const considered = $derived(results?.considered ?? 0);
	/**
	 * Nobody has responded. That's a state of its own, not "everyone is skipped": there's no one to
	 * mark required or optional, and no meeting length that would turn up a time.
	 */
	const empty = $derived(!app.shown?.people.length);
	const phrase = $derived(PER_WEEK.find((p) => p.value === app.perWeek)!.phrase);

	type Result = TimeBlock | MeetingSet;

	interface Group {
		key: string;
		title: string;
		items: Result[];
	}

	/**
	 * Only results that work for everyone, or for every required person when some are optional. For
	 * two or three meetings a week, that's at every meeting.
	 */
	const shown = $derived.by(() => {
		if (!results) return [];
		const out: Group[] = [{ key: 'everyone', title: 'Everyone', items: results.everyone }];
		if (results.requiredCount && results.requiredCount < results.considered) {
			out.push({ key: 'required', title: 'All required people', items: results.required });
		}
		return out.filter((group) => group.items.length);
	});
	const total = $derived(shown.reduce((n, g) => n + g.items.length, 0));

	const names = $derived(new Map((app.shown?.people ?? []).map((p) => [p.id, p.name])));
	/** With no one required, a near miss is one optional person short; skipping them fixes it. */
	const unblock = $derived(
		results?.requiredCount
			? { role: 'optional' as const, label: 'Make optional' }
			: { role: 'skip' as const, label: 'Skip' }
	);
	/** When nothing fits, the people who are the only one missing from the most near misses. */
	const suggestions = $derived(results ? blockers(results.near).slice(0, 3) : []);
	const who = $derived(
		results?.requiredCount && results.requiredCount < results.considered
			? 'all required people'
			: 'everyone'
	);
	/** What to try with roles when no one person is to blame, given who's already optional. */
	const roleHint = $derived.by(() => {
		if (!results) return '';
		const required = results.requiredCount;
		if (!required) return 'No one is required. Mark who has to be there as required.';
		if (required === results.considered) return 'Try marking someone as optional.';
		if (required > 1) return 'Try marking someone else as optional.';
		const only = app.shown?.people.find((p) => app.effectiveRoleOf(p.id) === 'required');
		return `Nothing fits ${only?.name ?? 'the one required person'} either.`;
	});
	const plural = (n: number, one: string) => `${n} ${one}${n === 1 ? '' : 's'}`;

	/**
	 * Runs a "Nothing fits" fix, whose button goes away with the box, then puts focus on the first
	 * result it found, or on what's left of the box if it still found nothing.
	 */
	let body = $state<HTMLElement>();
	const tryFix = async (fix: () => void) => {
		fix();
		await tick();
		body?.querySelector<HTMLElement>('[data-result] button, [data-nothing-fits] button')?.focus();
	};

	/** The results in a sentence, read out when the search changes (the list itself isn't live). */
	const announcement = $derived.by(() => {
		if (!results) return '';
		if (empty) return 'No responses yet.';
		if (considered === 0) return 'Everyone is skipped.';
		const meeting = `a ${formatDuration(app.duration)} meeting${sets ? ` ${phrase}` : ''}`;
		if (!total) return `Nothing fits ${who} for ${meeting}.`;
		return `${plural(total, sets ? 'option' : 'best time')} for ${meeting}${app.viewLabel ? `, ${app.viewLabel} only` : ''}.`;
	});
</script>

<!-- Outside the section, so it's listening even while best times is folded away. -->
<p class="sr-only" aria-live="polite">{announcement}</p>

<Section
	title="Best times"
	count={empty ? undefined : total}
	collapsible={!layout.sideColumn}
	tour="best"
>
	{#if empty}
		<!-- The page shows the way to invite people in place of results (see Workspace) and leaves
		     this panel out; this is only for a moment between the two. -->
		<p class="px-4 pb-5 text-13 text-pretty text-fg-2">No responses yet.</p>
	{:else}
		<div class="space-y-4 px-4 pb-5" bind:this={body}>
			<!-- Without the heatmap, a time opened from a shared link shows up here instead. -->
			{#if !layout.showHeatmap && app.selectedBlocks.length}
				<PickedTime />
			{/if}

			<!-- Both controls read the same: label above, full-width segments. Under the heatmap there's
		     width to set them side by side; in a column of their own they stack. -->
			<div
				class="space-y-3 sm:grid sm:grid-cols-2 sm:space-y-0 sm:gap-x-6 lg:block lg:space-y-3"
				data-tour="length"
			>
				<DurationPicker />
				<div class="space-y-1.5">
					<span id="per-week-label" class="block text-13 text-fg-2">Meetings a week</span>
					<div
						class="grid grid-cols-3 rounded-lg bg-subtle p-0.5"
						role="group"
						aria-labelledby="per-week-label"
					>
						{#each PER_WEEK as option (option.value)}
							<button
								class="h-7 rounded-md text-xs font-medium whitespace-nowrap transition-colors pointer-coarse:h-9 {app.perWeek ===
								option.value
									? 'seg-on'
									: 'text-fg-2 hover:text-fg'}"
								aria-pressed={app.perWeek === option.value}
								onclick={() => app.setPerWeek(option.value)}
							>
								{option.label}
							</button>
						{/each}
					</div>
				</div>
			</div>

			{#if app.viewLabel}
				<button
					class="inline-flex h-7 max-w-full items-center gap-1 rounded-lg bg-subtle pr-2 pl-2.5 text-xs font-medium text-fg pointer-coarse:h-9"
					onclick={() => app.showEveryone()}
					title="Show times for everyone"
				>
					<span class="truncate">{app.viewLabel} only</span>
					<X class="size-3.5 shrink-0 pointer-coarse:size-4.5" aria-hidden="true" />
				</button>
			{/if}

			{#if results && considered === 0}
				<p class="text-13 text-fg-2">
					Everyone is skipped. Mark someone as required or optional to find times.
				</p>
			{:else if results && total === 0}
				{@const shorter = Math.max(
					MIN_DURATION,
					Math.floor(app.duration / 2 / DURATION_STEP) * DURATION_STEP
				)}
				<!-- The problem, then each way out as a row: what it would change, and the button for it. -->
				<div class="rounded-lg bg-subtle text-13" data-nothing-fits>
					<p class="px-3 pt-3 pb-2 font-medium text-pretty text-fg">
						Nothing fits {who} for a {formatDuration(app.duration)} meeting{sets
							? ` ${phrase}`
							: ''}
					</p>
					<ul class="divide-y divide-line border-t border-line">
						{#each suggestions as blocker (blocker.id)}
							<li class="flex items-center gap-3 px-3 py-2">
								<span class="min-w-0 flex-1 text-xs leading-snug text-pretty text-fg-2">
									<span class="tabular">{plural(blocker.count, sets ? 'option' : 'time')}</span>
									{blocker.count === 1 ? 'works' : 'work'} for {who} but
									<strong class="font-medium text-fg">{names.get(blocker.id)}</strong>
								</span>
								<button
									class="btn btn-secondary btn-sm shrink-0"
									onclick={() => tryFix(() => app.setRole(blocker.id, unblock.role))}
								>
									{unblock.label}
								</button>
							</li>
						{:else}
							<li class="px-3 py-2 text-xs text-fg-2">{roleHint}</li>
						{/each}
						{#if app.duration > MIN_DURATION}
							<li class="flex items-center gap-3 px-3 py-2">
								<span class="min-w-0 flex-1 text-xs leading-snug text-fg-2">
									A shorter meeting might fit
								</span>
								<button
									class="btn btn-secondary btn-sm shrink-0"
									onclick={() => tryFix(() => app.setDuration(shorter))}
								>
									Try {formatDuration(shorter)}
								</button>
							</li>
						{/if}
						{#if app.perWeek > 1}
							{@const fewer = PER_WEEK[app.perWeek - 2]}
							<li class="flex items-center gap-3 px-3 py-2">
								<span class="min-w-0 flex-1 text-xs leading-snug text-fg-2">
									Fewer meetings might fit
								</span>
								<button
									class="btn btn-secondary btn-sm shrink-0"
									onclick={() => tryFix(() => app.setPerWeek(fewer.value))}
								>
									Try {fewer.phrase}
								</button>
							</li>
						{/if}
					</ul>
				</div>
			{/if}

			{#each shown as group, g (group.key)}
				{@const open = expanded[group.key]}
				<!-- The tour points at the first list: the times that work for the most people. -->
				<div data-tour={g === 0 ? 'results' : undefined}>
					<h3 class="mb-2 text-xs font-semibold text-fg">
						{group.title}
						<span class="ml-1 font-normal text-fg-3 tabular">{group.items.length}</span>
					</h3>
					<ul class="grid items-start gap-2 sm:grid-cols-2 lg:grid-cols-1">
						{#each open ? group.items : group.items.slice(0, LIMIT) as item (item.id)}
							{#if sets}
								<SetCard set={item as MeetingSet} />
							{:else}
								<BlockCard block={item as TimeBlock} />
							{/if}
						{/each}
					</ul>
					{#if group.items.length > LIMIT}
						<button
							class="btn btn-ghost btn-sm mt-1.5 w-full"
							onclick={() => (expanded[group.key] = !open)}
						>
							{open ? 'Show fewer' : `Show ${group.items.length - LIMIT} more`}
						</button>
					{/if}
				</div>
			{/each}
		</div>
	{/if}
</Section>
