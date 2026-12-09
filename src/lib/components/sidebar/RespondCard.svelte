<script lang="ts">
	import CircleAlert from '@lucide/svelte/icons/circle-alert';
	import Lock from '@lucide/svelte/icons/lock';
	import Pencil from '@lucide/svelte/icons/pencil';
	import { guessRosterName } from '$lib/analysis/guessName';
	import { findYou } from '$lib/analysis/you';
	import { accounts } from '$lib/state/accounts.svelte';
	import { app } from '$lib/state/app.svelte';
	import { respond } from '$lib/state/respond.svelte';
	import { layout } from '$lib/ui/layout.svelte';
	import Avatar from '$lib/ui/Avatar.svelte';
	import PasswordInput from '$lib/ui/PasswordInput.svelte';

	const event = $derived(app.event!);

	/** Who "you" are in this event; the people list marks the same entry. */
	const you = $derived(findYou(event, accounts.user?.uid, accounts.lastName));
	/** Whether you've marked any times; an entry without any is still asked to. */
	const answered = $derived(!!you && event.people.some((p) => p.id === you.id));
	const others = $derived(event.people.filter((p) => p.id !== you?.id).length);
	/**
	 * Which step of the tour points here. On an imported poll, someone the app can't place yet may
	 * already be on the list, so the tour says how to take that name up instead.
	 */
	const tourStep = $derived(event.importedFrom && !you ? 'claim' : 'respond');
	/**
	 * On an imported poll, the name on its roster that the signed-in account's name fits best,
	 * which the dialog starts on. Nobody when two fit equally well.
	 */
	const guess = $derived(
		event.importedFrom && !you ? guessRosterName(event, accounts.user?.name) : undefined
	);

	/** Starts marking times on the heatmap, as you, the guess at you, or the name last used. */
	const begin = () =>
		respond.start(you?.name ?? guess?.name ?? (accounts.lastName || accounts.user?.name || ''), {
			guessed: !you && !!guess
		});

	const existing = $derived(respond.existing);
	/** Where the grid is from here: beside the card on wide screens, under it on narrow ones. */
	const where = $derived(layout.sideColumn ? 'on the heatmap' : 'on the grid below');
	const marked = $derived(respond.times.size);
	const slots = $derived(app.event?.slots.length ?? 0);

	/** Saves, or takes them to whatever stopped it: a name to fill in, or a password. */
	const save = async () => {
		if (await respond.save()) return;
		const field = respond.passwordError
			? 'respond-password'
			: !respond.name.trim()
				? 'respond-name'
				: null;
		if (field) document.getElementById(field)?.focus();
	};
</script>

<section class="border-b border-line p-4" aria-labelledby="respond-card-title" data-tour={tourStep}>
	{#if respond.active}
		{@render editing()}
	{:else if you && answered}
		<div class="flex items-center gap-3">
			<Avatar id={you.id} name={you.name} size={32} />
			<h2 id="respond-card-title" class="min-w-0 flex-1 truncate text-13 font-medium">
				You’re in as {you.name}
			</h2>
			<button class="btn btn-secondary btn-sm" onclick={begin}>
				<Pencil class="size-3.5 text-fg-2" aria-hidden="true" />
				Edit times
			</button>
		</div>
	{:else}
		<div class="rounded-xl border border-accent/30 bg-accent-soft/50 p-4">
			<h2 id="respond-card-title" class="text-base display">
				{you ? `${you.name}, you haven’t added any times` : 'When are you free?'}
			</h2>
			<p class="mt-1 text-13 text-fg-2">
				{#if others}
					{others}
					{others === 1 ? 'person has' : 'people have'} added their times.
				{:else}
					Nobody has added times yet.
				{/if}
				{#if !accounts.user}No account needed.{/if}
			</p>
			<button class="btn btn-primary mt-3 w-full" onclick={begin}>
				<Pencil class="size-4" aria-hidden="true" />
				Add your times
			</button>
		</div>
	{/if}
</section>

{#snippet editing()}
	<!-- Every control for marking times, in one place: who, the marks, then save or cancel. The rest
	     of the page steps aside until it's done (see Workspace). -->
	<form
		onsubmit={(e) => {
			e.preventDefault();
			save();
		}}
	>
		<h2 id="respond-card-title" class="text-base display">
			{existing ? `Editing ${existing.name}’s times` : 'Adding your times'}
		</h2>
		<p class="mt-0.5 text-13 text-fg-2">Drag across the times you’re free {where}.</p>

		<div class="mt-4 grid gap-4 sm:grid-cols-2 lg:grid-cols-1">
			<div>
				<label for="respond-name" class="field-label mb-1.5">Your name</label>
				<!-- Where an edit starts: focused as it opens, which on a narrow screen also brings the
				     form into view. -->
				<input
					id="respond-name"
					{@attach (node) => node.focus()}
					class="input"
					type="text"
					autocomplete="name"
					maxlength="60"
					required
					aria-invalid={!!respond.error && !respond.name.trim()}
					aria-describedby="respond-name-help"
					value={respond.name}
					oninput={(e) => respond.setName(e.currentTarget.value)}
				/>
				<p id="respond-name-help" class="mt-1.5 text-xs text-fg-3">
					{#if respond.guessedName && existing && respond.name === respond.guessedName}
						<!-- An imported poll's roster, matched against the account's name. -->
						Matched to your account’s name. Saving ties these times to your account. Not you? Type your
						name instead.
					{:else if existing && accounts.user && !existing.uid}
						<!-- How a name that came over from When2Meet becomes this account's. -->
						This name is already here, so you’re editing its times. Saving ties them to your account.
					{:else if existing}
						This name is already here, so you’re editing its times.
					{:else}
						A name that’s already here edits that person’s times.
					{/if}
				</p>
			</div>
			<div>
				<label for="respond-password" class="field-label mb-1.5 flex! items-center gap-1.5">
					Password
					{#if existing?.locked}
						<Lock class="size-3" aria-label="This name has a password" />
					{:else if !existing}
						<span class="font-normal text-fg-3">(optional)</span>
					{/if}
				</label>
				<PasswordInput
					id="respond-password"
					autocomplete={existing?.locked ? 'current-password' : 'new-password'}
					maxlength={100}
					disabled={!!existing && !existing.locked}
					required={existing?.locked}
					aria-invalid={respond.passwordError !== null}
					aria-describedby="respond-password-help"
					bind:value={respond.password}
					oninput={() => (respond.passwordError = null)}
				/>
				<p
					id="respond-password-help"
					class="mt-1.5 text-xs {respond.passwordError ? 'text-danger' : 'text-fg-3'}"
					role={respond.passwordError ? 'alert' : undefined}
				>
					{#if respond.passwordError}
						{respond.passwordError}
					{:else if existing?.locked}
						Enter this name’s password to change its times or remove it.
					{:else if existing}
						This name has no password. One can only be set when a name is first added.
					{:else}
						Stops others changing your times. It can only be set now, so don’t reuse one that
						matters.
					{/if}
				</p>
			</div>
		</div>

		<div class="mt-4 flex items-center gap-2 rounded-lg bg-subtle py-1 pr-1 pl-3">
			<span class="size-3 shrink-0 rounded-sm bg-fg" aria-hidden="true"></span>
			<span class="min-w-0 flex-1 text-13 text-fg tabular" aria-live="polite">
				{marked}
				{marked === 1 ? 'time' : 'times'} marked
			</span>
			<button
				type="button"
				class="btn btn-ghost btn-sm"
				onclick={() => respond.selectAll()}
				aria-disabled={marked === slots}
			>
				Select all
			</button>
			<button
				type="button"
				class="btn btn-ghost btn-sm"
				onclick={() => respond.clear()}
				aria-disabled={marked === 0}
			>
				Clear
			</button>
		</div>

		{#if respond.error}
			<p class="mt-3 flex items-start gap-1.5 text-13 text-danger" role="alert">
				<CircleAlert class="mt-0.5 size-4 shrink-0" aria-hidden="true" />
				<span>{respond.error}</span>
			</p>
		{/if}

		<!-- Enter in a field saves too. -->
		<div class="mt-4 grid grid-cols-[auto_1fr] gap-2">
			<button
				type="button"
				class="btn btn-secondary"
				onclick={() => respond.stop()}
				disabled={respond.busy}
			>
				Cancel
			</button>
			<button type="submit" class="btn btn-primary" disabled={respond.busy}>
				{respond.busy ? 'Saving…' : 'Save times'}
			</button>
		</div>
	</form>

	{#if respond.confirming && existing}
		<div class="mt-4 rounded-lg bg-danger-soft p-3" role="alert">
			<p class="text-13 text-fg">
				{respond.isSelf
					? 'Remove yourself and your times from this event?'
					: `Remove ${existing.name} and their times from this event?`}
			</p>
			<div class="mt-2.5 flex justify-end gap-2">
				<button
					type="button"
					class="btn btn-secondary btn-sm"
					onclick={() => (respond.confirming = false)}
					disabled={respond.busy}
					{@attach (node) => node.focus()}
				>
					Keep
				</button>
				<button
					type="button"
					class="btn btn-sm bg-danger text-on-danger hover:opacity-90"
					onclick={() => respond.remove()}
					disabled={respond.busy}
				>
					{respond.busy ? 'Removing…' : 'Remove'}
				</button>
			</div>
		</div>
	{:else if respond.removable}
		<button
			type="button"
			class="btn btn-ghost btn-sm mt-4 -ml-2 text-danger"
			onclick={() => {
				if (!respond.askToRemove()) document.getElementById('respond-password')?.focus();
			}}
			disabled={respond.busy}
		>
			{respond.isSelf ? 'Remove me from this event' : 'Remove from event'}
		</button>
	{:else if respond.isSelf}
		<!-- A name with no account or password can't be shown to be yours, so it isn't yours to remove. -->
		<p class="mt-4 text-xs text-fg-3">To leave, ask the event’s owner to remove you.</p>
	{/if}
{/snippet}
