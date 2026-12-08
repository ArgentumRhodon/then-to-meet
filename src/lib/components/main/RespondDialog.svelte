<script lang="ts">
	import CircleAlert from '@lucide/svelte/icons/circle-alert';
	import Lock from '@lucide/svelte/icons/lock';
	import { onMount, untrack } from 'svelte';
	import { findYou } from '$lib/analysis/you';
	import { InvalidInput, PasswordRequired, responseKey, WrongPassword } from '$lib/events/model';
	import { accounts } from '$lib/state/accounts.svelte';
	import { app } from '$lib/state/app.svelte';
	import { formatZone } from '$lib/analysis/format';
	import { heatColor } from '$lib/ui/heat';
	import PasswordInput from '$lib/ui/PasswordInput.svelte';
	import { toast } from '$lib/ui/toast.svelte';
	import AvailabilityPicker from './AvailabilityPicker.svelte';

	let { onclose, startName }: { onclose: () => void; startName?: string } = $props();

	const event = $derived(app.event!);
	const grid = $derived(app.grid!);

	let dialog = $state<HTMLDialogElement>();
	// svelte-ignore state_referenced_locally
	let name = $state(startName || accounts.lastName || accounts.user?.name || '');
	let password = $state('');
	let selected = $state.raw<ReadonlySet<number>>(new Set());
	let busy = $state(false);
	let error = $state<string | null>(null);
	let passwordError = $state<string | null>(null);
	/** Whether this person has marked times by hand, which typing a known name then won't replace. */
	let dirty = false;
	let prefilledFor: number | null = null;

	onMount(() => dialog?.showModal());

	const key = $derived(name.trim() ? responseKey(name) : '');
	/** The person this name belongs to, as on When2Meet: the same name is the same person. */
	const existing = $derived(
		key ? [...event.people, ...event.noTimes].find((p) => responseKey(p.name) === key) : undefined
	);

	/**
	 * Everyone else's times, to mark yours against. Whoever's being edited is left out, so the bar
	 * beside a time never counts the marks being made on it.
	 */
	const others = $derived.by(() => {
		const self = existing?.id;
		const total = event.people.filter((p) => p.id !== self).length;
		if (!total) return null;
		return {
			total,
			counts: event.slots.map((slot) => slot.available.filter((id) => id !== self).length)
		};
	});
	/** The scale the bars use, a step per person up to a handful. */
	const scale = $derived.by(() => {
		if (!others) return [];
		const steps = Math.min(others.total, 5);
		return Array.from({ length: steps }, (_, i) =>
			heatColor(Math.round(((i + 1) / steps) * others.total), others.total)
		);
	});

	const slotsOf = (personId: number): Set<number> => {
		const slots = new Set<number>();
		event.slots.forEach((slot, i) => {
			if (slot.available.includes(personId)) slots.add(i);
		});
		return slots;
	};

	// Typing a name that's already there shows that person's times, ready to change.
	$effect(() => {
		const id = existing?.id ?? null;
		untrack(() => {
			if (id === prefilledFor) return;
			const hadPrefill = prefilledFor !== null;
			prefilledFor = id;
			if (dirty) return;
			if (id !== null) selected = slotsOf(id);
			else if (hadPrefill) selected = new Set();
		});
	});

	/**
	 * Whether the name entered can be taken out of the event from here: the entry this account
	 * added, or one with a password (which is then asked for). A name with no account and no
	 * password can't be shown to be anyone's, so only the owner and admins remove it, and that
	 * goes for one this account took over after it was added (`claimed`) too; they can remove
	 * anyone. The rules decide in the end.
	 */
	const own = $derived(!!existing?.uid && existing.uid === accounts.user?.uid && !existing.claimed);
	const removable = $derived(!!existing && (own || accounts.manages(event) || !!existing.locked));
	const needsPassword = $derived(!!existing?.locked && !own && !accounts.manages(event));
	/** Whether the name entered is the person at the keyboard, as far as the app can tell. */
	const isSelf = $derived(
		!!existing && findYou(event, accounts.user?.uid, accounts.lastName)?.id === existing.id
	);
	/** Removing asks once more, in place of the dialog's buttons. */
	let confirming = $state(false);

	const askToRemove = () => {
		error = passwordError = null;
		if (needsPassword && !password) {
			passwordError = 'Enter this name’s password to remove it.';
			document.getElementById('respond-password')?.focus();
			return;
		}
		confirming = true;
	};

	const remove = async () => {
		if (busy || !existing) return;
		const { name: removed } = existing;
		const self = isSelf;
		error = passwordError = null;
		busy = true;
		try {
			const found = await accounts.leaveEvent(event.id, removed, password || undefined);
			if (!app.live) await app.refresh();
			toast.show(
				!found
					? `${removed} was already gone`
					: self
						? 'You’re no longer in this event'
						: `${removed} was removed from this event`
			);
			onclose();
		} catch (e) {
			confirming = false;
			if (e instanceof PasswordRequired || e instanceof WrongPassword) passwordError = e.message;
			else error = e instanceof Error ? e.message : 'Couldn’t remove that name. Try again.';
		} finally {
			busy = false;
		}
	};

	const setSelected = (next: Set<number>) => {
		dirty = true;
		selected = next;
	};

	const allSlots = () => new Set(event.slots.map((_, i) => i));

	const save = async (e: SubmitEvent) => {
		e.preventDefault();
		if (busy) return;
		error = passwordError = null;
		if (!name.trim()) {
			error = 'Enter your name.';
			return;
		}
		busy = true;
		try {
			const { personId } = await accounts.respond(event.id, {
				name,
				available: [...selected].map((i) => event.slots[i].time),
				password: password || undefined
			});
			accounts.lastName = name.trim();
			// Your own change isn't news to you; a live event already has it, and others are pulled.
			app.noteOwn(personId);
			if (!app.live) await app.refresh();
			toast.show(existing ? 'Times updated' : 'Times added');
			onclose();
		} catch (e) {
			if (e instanceof PasswordRequired || e instanceof WrongPassword) passwordError = e.message;
			else if (e instanceof InvalidInput) error = e.message;
			else if (e instanceof Error && e.name === 'NativeEventNotFound') error = e.message;
			else error = "Couldn't save your times. Check your connection and try again.";
		} finally {
			busy = false;
		}
	};
</script>

<dialog
	bind:this={dialog}
	class="m-auto flex max-h-[calc(100dvh-1.5rem)] w-[min(52rem,calc(100vw-1.5rem))] flex-col overflow-hidden rounded-xl border border-line bg-panel p-0 text-fg shadow-pop backdrop:bg-black/50"
	aria-labelledby="respond-title"
	{onclose}
	oncancel={(e) => {
		if (busy) e.preventDefault();
	}}
>
	<form class="flex min-h-0 flex-1 flex-col" onsubmit={save}>
		<header class="border-b border-line px-5 py-4">
			<h2 id="respond-title" class="text-base display">
				{existing ? `Edit ${existing.name}’s times` : 'Add your times'}
			</h2>
			<p class="mt-0.5 text-13 text-fg-2">
				Drag across the times you’re free.
				<!-- Weekly events aren't tied to a zone, so there's nothing to say about one. -->
				{#if !event.weekly}Times are in {formatZone(grid.zone, event.slots[0]?.time)}.{/if}
			</p>
		</header>

		<div class="min-h-0 flex-1 overflow-y-auto px-5 py-4">
			<div class="grid gap-4 sm:grid-cols-2">
				<div>
					<label for="respond-name" class="field-label mb-1.5">Your name</label>
					<!-- The dialog opens on the name, not on the scrolling area around it. -->
					<!-- svelte-ignore a11y_autofocus -->
					<input
						id="respond-name"
						autofocus
						class="input"
						type="text"
						autocomplete="name"
						maxlength="60"
						required
						aria-describedby="respond-name-help"
						bind:value={name}
					/>
					<p id="respond-name-help" class="mt-1.5 text-xs text-fg-3">
						{#if existing && accounts.user && !existing.uid}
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
						aria-invalid={passwordError !== null}
						aria-describedby="respond-password-help"
						bind:value={password}
						oninput={() => (passwordError = null)}
					/>
					<p
						id="respond-password-help"
						class="mt-1.5 text-xs {passwordError ? 'text-danger' : 'text-fg-3'}"
						role={passwordError ? 'alert' : undefined}
					>
						{#if passwordError}
							{passwordError}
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

			<div class="mt-5">
				<div class="mb-2 flex flex-wrap items-center gap-2">
					<span class="text-xs text-fg-2 tabular">
						{selected.size}
						{selected.size === 1 ? 'slot' : 'slots'} marked
					</span>
					<span class="ml-auto flex gap-1">
						<button
							type="button"
							class="btn btn-ghost btn-sm"
							onclick={() => selected.size < event.slots.length && setSelected(allSlots())}
							aria-disabled={selected.size === event.slots.length}
						>
							Select all
						</button>
						<button
							type="button"
							class="btn btn-ghost btn-sm"
							onclick={() => selected.size && setSelected(new Set())}
							aria-disabled={selected.size === 0}
						>
							Clear
						</button>
					</span>
				</div>
				{#if others}
					<p class="mb-2 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-fg-3">
						<span class="flex items-center gap-1.5" aria-hidden="true">
							<span>0</span>
							<span class="flex gap-0.5">
								{#each scale as color, i (i)}
									<span class="h-3 w-1.5 rounded-[2px]" style:background={color}></span>
								{/each}
							</span>
							<span class="tabular">{others.total}</span>
						</span>
						<span>
							{others.total === 1
								? 'The bar on each time shows when the other person is free.'
								: `The bar on each time shows how many of the ${others.total} others are free.`}
						</span>
					</p>
				{/if}
				<AvailabilityPicker {grid} {selected} {others} onchange={setSelected} />
			</div>
		</div>

		<footer class="flex flex-wrap items-center gap-2 border-t border-line px-5 py-3">
			{#if confirming && existing}
				<p class="min-w-0 flex-1 text-13 text-fg-2" role="alert">
					{isSelf
						? 'Remove yourself and your times from this event?'
						: `Remove ${existing.name} and their times from this event?`}
				</p>
				<button
					type="button"
					class="btn btn-secondary"
					onclick={() => (confirming = false)}
					disabled={busy}
					{@attach (node) => node.focus()}
				>
					Keep
				</button>
				<button
					type="button"
					class="btn bg-danger text-on-danger hover:opacity-90"
					onclick={remove}
					disabled={busy}
				>
					{busy ? 'Removing…' : 'Remove'}
				</button>
			{:else}
				{@render actions()}
			{/if}
		</footer>
	</form>
</dialog>

{#snippet actions()}
	{#if removable}
		<button type="button" class="btn btn-ghost text-danger" onclick={askToRemove} disabled={busy}>
			{isSelf ? 'Remove me' : 'Remove from event'}
		</button>
	{:else if isSelf}
		<!-- A name with no account or password can't be shown to be yours, so it isn't yours to remove. -->
		<p class="text-xs text-fg-3">To leave, ask the event’s owner to remove you.</p>
	{/if}
	{#if error}
		<p class="flex min-w-0 flex-1 items-start gap-1.5 text-13 text-danger" role="alert">
			<CircleAlert class="mt-0.5 size-4 shrink-0" aria-hidden="true" />
			<span>{error}</span>
		</p>
	{:else}
		<span class="flex-1"></span>
	{/if}
	<button type="button" class="btn btn-secondary" onclick={() => dialog?.close()} disabled={busy}>
		Cancel
	</button>
	<button type="submit" class="btn btn-primary" disabled={busy}>
		{busy ? 'Saving…' : 'Save times'}
	</button>
{/snippet}
