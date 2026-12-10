<script lang="ts">
	import Crown from '@lucide/svelte/icons/crown';
	import Eye from '@lucide/svelte/icons/eye';
	import MessageSquare from '@lucide/svelte/icons/message-square';
	import Search from '@lucide/svelte/icons/search';
	import History from '@lucide/svelte/icons/history';
	import X from '@lucide/svelte/icons/x';
	import { page } from '$app/state';
	import { splitSignIns } from '$lib/analysis/signIns';
	import { findYou } from '$lib/analysis/you';
	import { inviteLink } from '$lib/share/invite';
	import { buildReminder } from '$lib/share/reminder';
	import { accounts } from '$lib/state/accounts.svelte';
	import { app } from '$lib/state/app.svelte';
	import { groups, membersIn } from '$lib/state/groups.svelte';
	import type { Person, Role } from '$lib/types';
	import { tick } from 'svelte';
	import AccountMark from '$lib/ui/AccountMark.svelte';
	import Avatar from '$lib/ui/Avatar.svelte';
	import { layout } from '$lib/ui/layout.svelte';
	import { copyText } from '$lib/ui/toast.svelte';
	import GroupBar from './GroupBar.svelte';
	import Section from './Section.svelte';
	import SelectionBar from './SelectionBar.svelte';

	const NEXT: Record<Role, Role> = { required: 'optional', optional: 'skip', skip: 'required' };
	const LABEL: Record<Role, string> = {
		required: 'Required',
		optional: 'Optional',
		skip: 'Skipped'
	};
	let { startOpen = true }: { startOpen?: boolean } = $props();

	const CHIP: Record<Role, string> = {
		required: 'bg-secondary-soft text-secondary-fg border-transparent',
		optional: 'border-line-strong text-fg-2',
		skip: 'border-dashed border-field-border text-fg-3'
	};

	let query = $state('');
	/** Anchor for shift-click ranges. */
	let lastChecked: number | null = null;

	const people = $derived(app.event?.people ?? []);
	/** The group open for editing: the list shows everyone, and its checkboxes are membership. */
	const editing = $derived(app.editingGroup ? app.group : undefined);
	const members = $derived(new Set(editing?.members));
	const inView = $derived(!editing && app.group ? membersIn(app.group, people) : people);
	const visible = $derived.by(() => {
		const q = query.trim().toLowerCase();
		return q ? inView.filter((p) => p.name.toLowerCase().includes(q)) : inView;
	});

	const counts = $derived.by(() => {
		const c = { required: 0, optional: 0, skip: 0 };
		for (const p of inView) c[app.roleOf(p.id)]++;
		return c;
	});
	const customized = $derived(people.some((p) => app.roleOf(p.id) !== 'required'));
	/**
	 * Nobody to group, select or search yet. Saved groups still show, so they can be opened and
	 * deleted, but a brand new event doesn't lead with controls for people who aren't there.
	 */
	const nobody = $derived(!people.length && !groups.items.length);

	/** The viewer's own entry, marked in the list so they needn't hunt for their name. */
	const youId = $derived(
		app.event ? findYou(app.event, accounts.user?.uid, accounts.lastName)?.id : undefined
	);

	const names = $derived(new Map(people.map((p) => [p.id, p.name])));
	const added = $derived(new Set(app.changes.added));
	const updated = $derived(new Set(app.changes.updated));
	/** "Mei, Diego, and 2 others" */
	const nameList = (ids: number[]) => {
		const shown = ids.slice(0, ids.length > 3 ? 2 : 3).map((id) => names.get(id) ?? 'Someone');
		const rest = ids.length - shown.length;
		if (rest) shown.push(`${rest} other${rest === 1 ? '' : 's'}`);
		return shown.length > 1
			? `${shown.slice(0, -1).join(', ')}${shown.length > 2 ? ',' : ''} and ${shown.at(-1)}`
			: shown[0];
	};
	const newCount = $derived(added.size + updated.size);
	/** Who still needs to respond, minus empty sign-ins that look like someone who did. */
	const signIns = $derived(splitSignIns(app.event?.noTimes ?? [], people));

	const summary = $derived(
		[
			newCount && `${newCount} new`,
			counts.required && `${counts.required} required`,
			counts.optional && `${counts.optional} optional`,
			counts.skip && `${counts.skip} skipped`,
			app.group &&
				people.length > inView.length &&
				`${people.length - inView.length} outside ${app.group.name}`,
			app.onlySelected && `${inView.length - app.selected.size} not shown`
		]
			.filter(Boolean)
			.join(' · ')
	);

	/** Who runs a ThenToMeet event, marked by name so it's clear who to ask. */
	const managerLabel = (person: Person): string | null => {
		const event = app.event;
		if (event?.source !== 'thentomeet' || !person.uid) return null;
		if (person.uid === event.ownerId) return 'Owner';
		return event.adminUids?.includes(person.uid) ? 'Admin' : null;
	};

	/**
	 * The owner and admins see which names are tied to an account, as only those can be made admins.
	 * Everyone else doesn't need to know who signed in.
	 */
	const showAccounts = $derived(app.event?.source === 'thentomeet' && accounts.manages(app.event));
	const verifiedTitle = (person: Person): string =>
		app.event && accounts.owns(app.event) && person.uid !== app.event.ownerId
			? `Responded signed in, so ${person.name} can be made an admin`
			: 'Responded signed in';

	/** Whether a person's checkbox is on: in the group being edited, or else selected. */
	const isChecked = (id: number) => (editing ? members.has(id) : app.selected.has(id));

	/** After a control removes itself, focus moves on to the next stable one. */
	const focusNext = async (selector: string) => {
		await tick();
		document.querySelector<HTMLElement>(selector)?.focus();
	};

	const setChecked = (ids: number[], on: boolean) => {
		if (editing) {
			if (on) groups.addMembers(editing.id, ids);
			else groups.removeMembers(editing.id, ids);
			return;
		}
		const next = new Set(app.selected);
		for (const id of ids) {
			if (on) next.add(id);
			else next.delete(id);
		}
		app.setSelected(next);
	};

	/** Checkbox click; shift-click sets the whole range since the last one. */
	const check = (e: MouseEvent, index: number) => {
		const person = visible[index];
		const anchor = lastChecked === null ? -1 : visible.findIndex((p) => p.id === lastChecked);
		const range =
			e.shiftKey && anchor >= 0
				? visible.slice(Math.min(anchor, index), Math.max(anchor, index) + 1)
				: [person];
		setChecked(
			range.map((p) => p.id),
			!isChecked(person.id)
		);
		lastChecked = person.id;
	};

	const visibleMembers = $derived(visible.filter((p) => members.has(p.id)).length);
	const allMembers = $derived(visible.length > 0 && visibleMembers === visible.length);
	const indeterminate = (node: HTMLInputElement) => {
		node.indeterminate = visibleMembers > 0 && !allMembers;
	};
</script>

<Section
	title="People"
	count={people.length}
	note={summary}
	{startOpen}
	collapsible={!layout.sideColumn}
	tour="people"
>
	{#snippet actions()}
		{#if customized}
			<button
				class="btn btn-ghost btn-sm"
				onclick={() => {
					app.resetRoles();
					// The button goes once everyone is required again; on to the list it changed.
					focusNext('[aria-label$="everyone shown"]');
				}}>Reset roles</button
			>
		{/if}
	{/snippet}

	<!-- The status region is always there, so a note that arrives with a live update is read out. -->
	<div role="status">
		{#if newCount}
			<div
				class="mx-3 mb-2 flex items-start gap-2 rounded-lg bg-subtle py-2 pr-2 pl-3 text-xs text-fg-2"
			>
				<History class="h-4 w-3.5 shrink-0" aria-hidden="true" />
				<p class="min-w-0 flex-1">
					Since your last visit:
					{#if added.size}
						<strong class="font-semibold text-fg">{nameList(app.changes.added)}</strong>
						responded{updated.size ? ';' : '.'}
					{/if}
					{#if updated.size}
						<strong class="font-semibold text-fg">{nameList(app.changes.updated)}</strong>
						changed their times.
					{/if}
				</p>
				<button
					class="-my-1 flex size-6 shrink-0 items-center justify-center rounded hover:bg-subtle pointer-coarse:-my-2 pointer-coarse:size-9"
					onclick={() => {
						app.dismissChanges();
						// The note goes; the group chips come next.
						focusNext('[aria-label="Show a group"] button');
					}}
					aria-label="Dismiss"
				>
					<X class="size-3.5 pointer-coarse:size-4.5" />
				</button>
			</div>
		{/if}
	</div>

	{#if !nobody}
		<GroupBar {people} />
	{/if}

	{#if people.length > 8}
		<div class="relative px-4 pt-2">
			<Search
				class="pointer-events-none absolute top-1/2 left-7 mt-1 size-3.5 -translate-y-1/2 text-fg-3"
				aria-hidden="true"
			/>
			<input
				class="input h-8 pl-8 text-13 pointer-coarse:text-base"
				type="search"
				placeholder="Find a person"
				aria-label="Find a person"
				bind:value={query}
			/>
		</div>
	{/if}

	<div class="pt-2">
		{#if editing}
			<div class="flex h-9 items-center gap-2 px-4">
				<input
					type="checkbox"
					class="size-4 shrink-0 cursor-pointer accent-accent pointer-coarse:size-5"
					checked={allMembers}
					onchange={() =>
						setChecked(
							visible.map((p) => p.id),
							!allMembers
						)}
					disabled={!visible.length}
					aria-label={allMembers
						? `Take everyone shown out of ${editing.name}`
						: `Put everyone shown in ${editing.name}`}
					{@attach indeterminate}
				/>
				<span class="text-xs text-fg-2 tabular">
					{membersIn(editing, people).length} of {people.length} in {editing.name}
				</span>
			</div>
		{:else if !nobody}
			<SelectionBar {people} {visible} />
		{/if}
	</div>

	<!-- Best times lives beside the heatmap, so a long list can use the whole sidebar. -->
	<ul class="px-2 pb-3">
		{#each visible as person, index (person.id)}
			{@const role = app.roleOf(person.id)}
			{@const pinned = app.pinnedPerson === person.id}
			{@const selected = isChecked(person.id)}
			{@const manager = managerLabel(person)}
			<!-- The owner and admins are marked as such, which already means an account. -->
			{@const verified = showAccounts && !!person.uid && !manager}
			{@const you = person.id === youId}
			<!-- Dimmed when skipped, left out of a view of just the selected people, or outside the group
			     being edited. -->
			{@const dim = editing ? !selected : role === 'skip' || (app.onlySelected && !selected)}
			<!-- The tour points at the first person to show what a role is, while roles are showing. -->
			<li
				data-tour={index === 0 && !editing ? 'person' : undefined}
				class="group flex min-h-10 items-center gap-2 rounded-lg px-2 py-1 transition-colors pointer-coarse:min-h-11 {pinned
					? 'bg-accent-soft/40 ring-1 ring-accent-strong ring-inset'
					: selected
						? 'bg-subtle'
						: 'hover:bg-subtle'}"
			>
				<input
					type="checkbox"
					class="size-4 shrink-0 cursor-pointer accent-accent pointer-coarse:size-5"
					checked={selected}
					onclick={(e) => check(e, index)}
					aria-label={editing
						? `${person.name}${you ? ' (you)' : ''} is in ${editing.name}`
						: `Select ${person.name}${you ? ' (you)' : ''}${verified ? ', signed in' : ''}`}
				/>
				<!-- The name selects the person, like the checkbox. Showing only their times on the grid
				     is the eye button's job, so a stray click never changes what the heatmap means. -->
				<!-- Dimming is done with the text color and the avatar, not opacity on the name, so the
				     name stays readable (4.5:1). -->
				<button
					class="flex min-w-0 flex-1 items-center gap-2 self-stretch text-left pointer-coarse:-my-1"
					aria-hidden="true"
					tabindex={-1}
					onclick={(e) => check(e, index)}
				>
					<Avatar id={person.id} name={person.name} class={dim ? 'opacity-55' : ''} />
					<span class="flex min-w-0 flex-1 items-center gap-2">
						<!-- The viewer's own name is a filled tag, so it's found without a separate "You". Dimmed,
						     it goes soft rather than fading, so the name stays readable. -->
						<span
							dir="auto"
							title={you ? `${person.name} (you)` : person.name}
							class="truncate text-13 {you
								? `rounded-full px-2 font-semibold ${dim ? 'bg-accent-soft text-accent-fg' : 'bg-accent text-on-accent'}`
								: `font-medium ${dim ? 'text-fg-3' : ''}`} {role === 'skip' && !editing
								? 'line-through'
								: ''}"
						>
							{person.name}
						</span>
						<!-- One mark for an account and an admin, so making someone an admin (or not) animates
						     between the two: the same shield as the Make admin button. -->
						{#if verified || manager === 'Admin'}
							<AccountMark
								class="-ml-1 size-3.5"
								admin={manager === 'Admin'}
								title={manager === 'Admin' ? 'Admin: manages this event' : verifiedTitle(person)}
							/>
						{:else if manager === 'Owner'}
							<span class="-ml-1 shrink-0 text-fg-3" title="Owner: runs this event">
								<Crown class="size-3.5" aria-hidden="true" />
							</span>
						{/if}
						{#if added.has(person.id)}
							<span
								class="shrink-0 rounded-full bg-accent-soft px-2 text-11 font-semibold text-accent-fg"
								>New</span
							>
						{:else if updated.has(person.id)}
							<span class="shrink-0 rounded-full bg-warn-soft px-2 text-11 font-semibold text-warn"
								>Updated</span
							>
						{/if}
					</span>
				</button>
				{#if layout.showHeatmap}
					<button
						class="btn btn-sm btn-icon shrink-0 {pinned
							? 'bg-accent text-on-accent hover:bg-accent-hover'
							: 'btn-ghost pointer-fine:opacity-0 pointer-fine:group-hover:opacity-100 pointer-fine:focus-visible:opacity-100'}"
						aria-pressed={pinned}
						aria-label="Show only {person.name}’s times on the grid"
						title={pinned ? 'Show everyone again' : `Show only ${person.name}’s times`}
						onclick={() => (app.pinnedPerson = pinned ? null : person.id)}
					>
						<Eye class="size-3.5 pointer-coarse:size-4.5" aria-hidden="true" />
					</button>
				{/if}
				<!-- Roles step aside while a group is edited, so every click in the list is about who's in it. -->
				{#if !editing}
					<button
						class="h-6 shrink-0 rounded-full border px-2 text-11 font-medium transition-colors hover:border-line-strong pointer-coarse:h-8 pointer-coarse:px-3 pointer-coarse:text-xs {CHIP[
							role
						]}"
						onclick={() => app.setRole(person.id, NEXT[role])}
						aria-label="{person.name} is {LABEL[role].toLowerCase()}. Change to {LABEL[
							NEXT[role]
						].toLowerCase()}"
						title="Change to {LABEL[NEXT[role]].toLowerCase()}"
					>
						{LABEL[role]}
					</button>
				{/if}
			</li>
		{:else}
			<li class="px-2 py-3 text-13 text-fg-3">
				{#if query.trim()}
					No one matches that search.
				{:else if app.group?.members.length === 0}
					No one is in {app.group.name} yet.
				{:else if app.group}
					No one in {app.group.name} is in this event anymore.
				{:else}
					No one has added times yet.
				{/if}
			</li>
		{/each}
	</ul>

	{#if signIns.waiting.length || signIns.extras.length}
		<div class="mx-4 mb-4 space-y-2 rounded-lg bg-subtle py-2 pr-2 pl-3 text-xs">
			{#if signIns.waiting.length}
				<div class="flex items-start gap-2">
					<p class="min-w-0 flex-1 text-fg-2">
						<span class="font-medium text-fg"
							>{app.event?.source === 'thentomeet' ? 'Joined' : 'Signed in'} without adding times:</span
						>
						{signIns.waiting.map((p) => p.name).join(', ')}
					</p>
					<button
						class="btn btn-secondary btn-sm shrink-0"
						onclick={() =>
							copyText(
								buildReminder(
									app.event!,
									signIns.waiting,
									inviteLink(page.url.origin, app.event!.id)
								),
								'Reminder copied'
							)}
						title="Copy a message asking them to add their times"
					>
						<MessageSquare class="size-3.5 pointer-coarse:size-4.5" aria-hidden="true" />
						Copy reminder
					</button>
				</div>
			{/if}
			{#if signIns.extras.length}
				<!-- Left out of the list and the reminder, but shown on request in case a match is wrong. -->
				<details class="text-fg-2">
					<summary class="cursor-pointer py-1 select-none hover:text-fg pointer-coarse:py-2">
						{signIns.extras.length} extra sign-in{signIns.extras.length === 1 ? '' : 's'} left out
					</summary>
					<p class="mt-1 mb-1">
						These signed in without adding times, but look like someone who did:
					</p>
					<ul class="space-y-1">
						{#each signIns.extras as { person, like } (person.id)}
							<li>
								<span class="text-fg">{person.name}</span> → {like.name}
							</li>
						{/each}
					</ul>
				</details>
			{/if}
		</div>
	{/if}
</Section>
