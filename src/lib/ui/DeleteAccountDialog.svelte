<script lang="ts">
	import CircleAlert from '@lucide/svelte/icons/circle-alert';
	import { onMount } from 'svelte';
	import { goto } from '$app/navigation';
	import type { AccountHoldings } from '$lib/events/account';
	import { accounts } from '$lib/state/accounts.svelte';
	import { pulseTarget } from './pulse';
	import { toast } from './toast.svelte';

	/**
	 * The note before an account is deleted: what goes, counted from the account itself, and the
	 * button that does it. Events the account owns go for everyone, so that's said with a number
	 * and the way to keep one.
	 */
	let { onclose }: { onclose: () => void } = $props();

	let dialog = $state<HTMLDialogElement>();
	let busy = $state(false);
	let error = $state<string | null>(null);
	/** Null until counted. If the count can't be had, the note names the kinds without numbers. */
	let holdings = $state<AccountHoldings | null>(null);
	let counted = $state(false);

	onMount(() => {
		dialog?.showModal();
		accounts
			.holdings()
			.then((found) => (holdings = found))
			.catch(() => {})
			.finally(() => (counted = true));
	});

	const events = (n: number) => `${n} ${n === 1 ? 'event' : 'events'}`;

	/** Out of the way first, then to the part of the privacy page that says what stays. */
	const seeWhatStays = async (e: MouseEvent) => {
		// A new tab or window, if that's how it was clicked, keeps the note open here.
		if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || e.button !== 0) return;
		e.preventDefault();
		dialog?.close();
		await goto('/privacy#stays');
		// Already on that page at that address, nothing navigated, so the page didn't pulse it.
		pulseTarget();
	};

	const confirm = async () => {
		if (busy) return;
		busy = true;
		error = null;
		try {
			const report = await accounts.deleteAccount();
			// Null: they closed Google's window, so nothing happened and the note stays.
			if (!report) return;
			onclose();
			toast.show(
				report.kept
					? `Account deleted. ${report.kept === 1 ? 'One name' : `${report.kept} names`} you took over ${report.kept === 1 ? 'stays in its event' : 'stay in their events'}.`
					: 'Account deleted.'
			);
			await goto('/', { invalidateAll: true });
		} catch (e) {
			error = e instanceof Error ? e.message : 'Something went wrong. Try again.';
		} finally {
			busy = false;
		}
	};
</script>

<dialog
	bind:this={dialog}
	class="m-auto w-[min(26rem,calc(100vw-1.5rem))] rounded-xl border border-line bg-panel p-0 text-fg shadow-pop backdrop:bg-black/50"
	aria-labelledby="delete-account-title"
	aria-describedby="delete-account-body"
	{onclose}
	oncancel={(e) => {
		if (busy) e.preventDefault();
	}}
>
	<div class="px-5 pt-5 pb-4">
		<h2 id="delete-account-title" class="text-base font-semibold tracking-tight">
			Delete your account?
		</h2>
		<div id="delete-account-body" class="mt-1.5 text-sm text-fg-2">
			<p>This removes, for good:</p>
			<ul class="mt-2 list-disc space-y-1 pl-5 marker:text-fg-3" aria-busy={!counted}>
				<li>Your saved settings and your list of events</li>
				{#if !counted}
					<li class="text-fg-3">Counting your events…</li>
				{:else if !holdings}
					<li>Every event you own, with everyone’s times in it</li>
					<li>The times you added to other people’s events</li>
				{:else}
					{#if holdings.owned}
						<li>
							<span class="font-medium text-fg tabular-nums">{events(holdings.owned)}</span> you
							own, with everyone’s times in {holdings.owned === 1 ? 'it' : 'them'}
						</li>
					{/if}
					{#if holdings.joined}
						<li>
							The times you added to
							<span class="font-medium text-fg tabular-nums"
								>{holdings.joined}
								other {holdings.joined === 1 ? 'event' : 'events'}</span
							>
						</li>
					{/if}
				{/if}
			</ul>
			{#if !holdings || holdings.owned}
				<p class="mt-3">To keep an event, transfer it to someone else first.</p>
			{/if}
			<p class="mt-3">
				Google asks you to sign in once more to confirm.
				<a class="link" href="/privacy#stays" onclick={seeWhatStays}>See what stays</a>.
			</p>
		</div>
		{#if error}
			<p class="mt-3 flex items-start gap-1.5 text-13 text-danger" role="alert">
				<CircleAlert class="mt-0.5 size-4 shrink-0" aria-hidden="true" />
				<span>{error}</span>
			</p>
		{/if}
	</div>
	<div class="flex justify-end gap-2 border-t border-line px-5 py-3">
		<button type="button" class="btn btn-secondary" onclick={() => dialog?.close()} disabled={busy}>
			Cancel
		</button>
		<button
			type="button"
			class="btn bg-danger text-on-danger hover:opacity-90"
			onclick={confirm}
			disabled={busy}
		>
			{busy ? 'Deleting…' : 'Delete account'}
		</button>
	</div>
</dialog>
