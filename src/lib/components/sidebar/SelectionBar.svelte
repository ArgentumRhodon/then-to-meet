<script lang="ts">
	import Check from '@lucide/svelte/icons/check';
	import ChevronDown from '@lucide/svelte/icons/chevron-down';
	import Plus from '@lucide/svelte/icons/plus';
	import FolderPlus from '@lucide/svelte/icons/folder-plus';
	import Funnel from '@lucide/svelte/icons/funnel';
	import X from '@lucide/svelte/icons/x';
	import { accounts } from '$lib/state/accounts.svelte';
	import { app } from '$lib/state/app.svelte';
	import { groups } from '$lib/state/groups.svelte';
	import type { PeopleGroup, Person, Role } from '$lib/types';
	import { dismissable } from '$lib/ui/dismissable';
	import { menu } from '$lib/ui/menu';
	import { toast } from '$lib/ui/toast.svelte';
	import SelectionManage from './SelectionManage.svelte';

	let {
		people,
		visible
	}: {
		people: Person[];
		/** The people currently listed (after group filter and search). */
		visible: Person[];
	} = $props();

	const active = $derived(app.group);

	const ROLES: { value: Role; label: string }[] = [
		{ value: 'required', label: 'Required' },
		{ value: 'optional', label: 'Optional' },
		{ value: 'skip', label: 'Skipped' }
	];

	let groupMenu = $state(false);

	const count = $derived(app.selected.size);
	const selectedPeople = $derived(people.filter((p) => app.selected.has(p.id)));
	const visibleSelected = $derived(visible.filter((p) => app.selected.has(p.id)).length);
	const allVisible = $derived(visible.length > 0 && visibleSelected === visible.length);
	/** The role everyone selected shares, if they all share one. */
	const sharedRole = $derived.by(() => {
		const roles = new Set(selectedPeople.map((p) => app.roleOf(p.id)));
		return roles.size === 1 ? [...roles][0] : null;
	});

	const toggleAll = () => {
		const ids = new Set(app.selected);
		for (const p of visible) {
			if (allVisible) ids.delete(p.id);
			else ids.add(p.id);
		}
		app.setSelected(ids);
	};

	/** How many of the selected people are already in a group. */
	const inGroup = (group: PeopleGroup) => {
		const members = new Set(group.members);
		return selectedPeople.filter((p) => members.has(p.id)).length;
	};

	/** Adds the selected people to a group, or takes them out if they're all in it already. */
	const toggleIn = (group: PeopleGroup) => {
		const who = count > 1 ? count : selectedPeople[0].name;
		if (inGroup(group) === count) {
			groups.removeMembers(group.id, app.selected);
			toast.show(`Took ${who} out of ${group.name}`);
			// They've left the group on screen, so there's nothing left to act on.
			if (active?.id === group.id) {
				groupMenu = false;
				app.setSelected([]);
			}
		} else {
			groups.addMembers(group.id, app.selected);
			toast.show(`Added ${who} to ${group.name}`);
		}
	};

	/**
	 * The admin steps of the tour that point here: removing people is for the owner and admins of a
	 * stored event, choosing admins for the owner alone (see SelectionManage).
	 */
	const tourSteps = $derived.by(() => {
		const event = app.event;
		if (event?.source !== 'thentomeet' || !accounts.manages(event)) return undefined;
		return accounts.owns(event) ? 'admin-remove admin-choose' : 'admin-remove';
	});

	const indeterminate = (node: HTMLInputElement) => {
		node.indeterminate = visibleSelected > 0 && !allVisible;
	};
</script>

<div
	class="flex min-h-9 items-center gap-2 px-4 py-1 pointer-coarse:min-h-11"
	data-tour={tourSteps}
>
	<input
		type="checkbox"
		class="size-4 shrink-0 cursor-pointer accent-accent pointer-coarse:size-5"
		checked={allVisible}
		onchange={toggleAll}
		disabled={!visible.length}
		aria-label={allVisible ? 'Deselect everyone shown' : 'Select everyone shown'}
		{@attach indeterminate}
	/>
	{#if count}
		<span class="text-xs font-medium text-fg tabular">{count} selected</span>
		<button class="btn btn-ghost btn-sm ml-auto" onclick={() => app.setSelected([])}>
			<X class="size-3.5 pointer-coarse:size-4.5" aria-hidden="true" />
			Clear
		</button>
	{:else}
		<span class="text-xs text-fg-3">Select Participants</span>
	{/if}
</div>

{#if count}
	<div class="mx-3 mb-1 space-y-2 rounded-lg border border-line bg-subtle p-2">
		<div class="grid grid-cols-2 gap-2">
			<!-- A quick look at just these people, like a group without saving one. -->
			<button
				class="btn btn-sm w-full {app.onlySelected ? 'btn-primary' : 'btn-secondary'}"
				aria-pressed={app.onlySelected}
				onclick={() => app.showOnlySelected(!app.onlySelected)}
				title={app.onlySelected
					? 'Show everyone again'
					: 'Narrow the heatmap and best times to just these people'}
			>
				<Funnel class="size-3.5 pointer-coarse:size-4.5" aria-hidden="true" />
				Just them
			</button>
			<div
				class="relative"
				{@attach groupMenu ? dismissable(() => (groupMenu = false)) : undefined}
			>
				<button
					class="btn btn-secondary btn-sm w-full"
					onclick={() => (groupMenu = !groupMenu)}
					aria-haspopup="menu"
					aria-expanded={groupMenu}
				>
					<FolderPlus class="size-3.5 pointer-coarse:size-4.5" aria-hidden="true" />
					Group
					<ChevronDown class="size-3 text-fg-3 pointer-coarse:size-3.5" aria-hidden="true" />
				</button>
				{#if groupMenu}
					<!-- Hangs left from the button: it sits in the sidebar's right half, and the sidebar clips
					     anything wider than itself. -->
					<div
						class="popover absolute top-full right-0 z-30 mt-1 max-h-[calc(100dvh-128px)] w-56 overflow-y-auto p-1"
						role="menu"
						aria-label="Groups"
						{@attach menu(() => (groupMenu = false))}
					>
						{#each groups.items as group (group.id)}
							{@const n = inGroup(group)}
							<button
								class="flex min-h-8 w-full items-center gap-2 rounded-md px-3 py-1 text-left text-13 hover:bg-subtle pointer-coarse:min-h-10"
								role="menuitemcheckbox"
								aria-checked={n === count ? 'true' : n ? 'mixed' : 'false'}
								onclick={() => toggleIn(group)}
								title={n === count
									? `Take them out of ${group.name}`
									: n
										? `Add the other ${count - n} to ${group.name}`
										: `Add them to ${group.name}`}
							>
								<!-- A check only when they're all in it. Some of them in it is said in words: a
								     dash there read as "take them out". -->
								<span
									class="flex size-3.5 shrink-0 items-center justify-center text-accent-fg pointer-coarse:size-4.5"
								>
									{#if n === count}
										<Check class="size-3.5 pointer-coarse:size-4.5" aria-hidden="true" />
									{/if}
								</span>
								<span class="min-w-0 flex-1 truncate">{group.name}</span>
								{#if n && n < count}
									<span class="shrink-0 text-xs text-fg-3 tabular">{n} of {count} in it</span>
								{/if}
							</button>
						{/each}
						{#if groups.items.length}<div
								class="my-1 border-t border-line"
								role="separator"
							></div>{/if}
						<button
							class="flex min-h-8 w-full items-center gap-2 rounded-md px-3 py-1 text-left text-13 font-medium text-accent-fg hover:bg-subtle pointer-coarse:min-h-10"
							role="menuitem"
							onclick={() => {
								groupMenu = false;
								app.newGroup();
							}}
						>
							<Plus class="size-3.5 shrink-0 pointer-coarse:size-4.5" aria-hidden="true" />
							<span class="truncate">
								New group with {count === 1 ? selectedPeople[0]?.name : `these ${count}`}
							</span>
						</button>
					</div>
				{/if}
			</div>
		</div>
		<div
			class="grid grid-cols-3 gap-1 rounded-lg bg-surface p-1 ring-1 ring-line"
			role="group"
			aria-label="Role for selected people"
		>
			{#each ROLES as role (role.value)}
				<button
					class="h-6 rounded-md px-2 text-xs font-medium transition-colors pointer-coarse:h-9 {sharedRole ===
					role.value
						? 'seg-on'
						: 'text-fg-2 hover:bg-subtle hover:text-fg'}"
					aria-pressed={sharedRole === role.value}
					onclick={() => app.setRoles(app.selected, role.value)}
				>
					{role.label}
				</button>
			{/each}
		</div>
		<SelectionManage {selectedPeople} />
	</div>
{/if}
