<script lang="ts">
	import ArrowLeft from '@lucide/svelte/icons/arrow-left';
	import Check from '@lucide/svelte/icons/check';
	import ChevronRight from '@lucide/svelte/icons/chevron-right';
	import Compass from '@lucide/svelte/icons/compass';
	import Globe from '@lucide/svelte/icons/globe';
	import LogIn from '@lucide/svelte/icons/log-in';
	import LogOut from '@lucide/svelte/icons/log-out';
	import Monitor from '@lucide/svelte/icons/monitor';
	import Moon from '@lucide/svelte/icons/moon';
	import Settings from '@lucide/svelte/icons/settings';
	import ShieldCheck from '@lucide/svelte/icons/shield-check';
	import Sun from '@lucide/svelte/icons/sun';
	import Trash2 from '@lucide/svelte/icons/trash-2';
	import { tick } from 'svelte';
	import { formatOffset, zonePlace } from '$lib/analysis/format';
	import { accounts } from '$lib/state/accounts.svelte';
	import { app } from '$lib/state/app.svelte';
	import { theme, type ThemePref } from '$lib/state/theme.svelte';
	import { tour } from '$lib/state/tour.svelte';
	import DeleteAccountDialog from './DeleteAccountDialog.svelte';
	import { dismissable } from './dismissable';
	import { keepInView } from './keepInView';
	import { menu } from './menu';
	import TimezoneList from './TimezoneList.svelte';

	const OPTIONS = [
		{ value: 'dark', label: 'Dark', icon: Moon },
		{ value: 'light', label: 'Light', icon: Sun },
		{ value: 'system', label: 'Device', icon: Monitor }
	] as const;

	let open = $state(false);
	let view = $state<'main' | 'timezone'>('main');

	// Only an open event has times to show in a zone; the start page has none.
	const hasEvent = $derived(app.event !== null);
	const weekly = $derived(app.event?.weekly ?? false);

	const close = () => {
		open = false;
		view = 'main';
	};

	const toggle = () => {
		if (open) close();
		else open = true;
	};

	const signIn = async () => {
		if (await accounts.signIn()) close();
	};

	const signOut = async () => {
		close();
		await accounts.signOut();
	};

	/** The note that asks before an account is deleted, shown once the menu is out of the way. */
	let deleting = $state(false);
	const askDelete = () => {
		close();
		deleting = true;
	};

	const choose = (value: ThemePref) => {
		theme.set(value);
		close();
	};

	/** Runs the tour again, whether or not it's been seen. */
	const takeTour = () => {
		close();
		tour.start();
	};

	/** Coming back from the timezone list lands on the item that opened it. */
	let zoneItem = $state<HTMLButtonElement>();
	const backToMain = async () => {
		view = 'main';
		await tick();
		zoneItem?.focus();
	};
</script>

<div class="relative" {@attach open ? dismissable(close) : undefined}>
	<button
		class="btn btn-secondary h-8 gap-2 px-3 text-13"
		onclick={toggle}
		aria-haspopup="menu"
		aria-expanded={open}
		title="Account, theme, and timezone"
	>
		<Settings class="size-3.5 text-fg-2 pointer-coarse:size-4.5" aria-hidden="true" />
		Settings
	</button>
	{#if open}
		<div
			class="popover absolute top-full right-0 z-30 mt-2 max-h-[calc(100dvh-128px)] w-72 overflow-y-auto"
			role={view === 'main' ? 'menu' : undefined}
			aria-label="Settings"
			{@attach keepInView}
			{@attach menu(close)}
		>
			{#if view === 'timezone'}
				<div class="flex items-center gap-1 border-b border-line p-1">
					<button
						class="btn btn-ghost btn-icon size-7 shrink-0"
						onclick={backToMain}
						aria-label="Back to settings"
					>
						<ArrowLeft class="size-4 pointer-coarse:size-5" aria-hidden="true" />
					</button>
					<p class="text-13 font-medium">Timezone</p>
				</div>
				<TimezoneList onchoose={close} />
			{:else}
				<div class="p-1">
					{#if accounts.enabled}
						<div
							role="group"
							aria-label={accounts.user
								? `Account: ${accounts.user.name ?? accounts.user.email ?? 'signed in'}`
								: 'Account'}
						>
							{#if accounts.user}
								<div class="px-3 py-2">
									<span class="block truncate text-13">
										{accounts.user.name ?? accounts.user.email}
									</span>
									{#if accounts.user.name && accounts.user.email}
										<span class="block truncate text-xs text-fg-3">{accounts.user.email}</span>
									{/if}
								</div>
								<button
									class="flex min-h-8 w-full items-center gap-3 rounded-md px-3 py-1 text-left hover:bg-subtle disabled:opacity-60 pointer-coarse:min-h-10"
									role="menuitem"
									disabled={accounts.busy}
									onclick={signOut}
								>
									<LogOut
										class="size-4 shrink-0 text-fg-2 pointer-coarse:size-5"
										aria-hidden="true"
									/>
									<span class="text-13">Sign out</span>
								</button>
								<button
									class="flex min-h-8 w-full items-center gap-3 rounded-md px-3 py-1 text-left hover:bg-subtle disabled:opacity-60 pointer-coarse:min-h-10"
									role="menuitem"
									disabled={accounts.busy}
									onclick={askDelete}
								>
									<Trash2
										class="size-4 shrink-0 text-fg-2 pointer-coarse:size-5"
										aria-hidden="true"
									/>
									<span class="text-13">Delete account</span>
								</button>
							{:else}
								<button
									class="flex min-h-8 w-full items-center gap-3 rounded-md px-3 py-1 text-left hover:bg-subtle disabled:opacity-60 pointer-coarse:min-h-10"
									role="menuitem"
									disabled={accounts.busy}
									onclick={signIn}
								>
									<LogIn
										class="size-4 shrink-0 text-fg-2 pointer-coarse:size-5"
										aria-hidden="true"
									/>
									<span class="flex-1">
										<span class="block text-13">Sign in with Google</span>
									</span>
								</button>
							{/if}
						</div>
						<div class="my-1 border-t border-line" role="separator"></div>
					{/if}
					<div role="group" aria-label="Theme">
						{#each OPTIONS as option (option.value)}
							<button
								class="flex min-h-8 w-full items-center gap-3 rounded-md px-3 py-1 text-left hover:bg-subtle pointer-coarse:min-h-10"
								role="menuitemradio"
								aria-checked={theme.pref === option.value}
								onclick={() => choose(option.value)}
							>
								<option.icon
									class="size-4 shrink-0 text-fg-2 pointer-coarse:size-5"
									aria-hidden="true"
								/>
								<span class="flex-1 text-13">{option.label}</span>
								<Check
									class="size-3.5 shrink-0 pointer-coarse:size-4.5 {theme.pref === option.value
										? 'text-accent'
										: 'invisible'}"
									aria-hidden="true"
								/>
							</button>
						{/each}
					</div>
					{#if hasEvent}
						<div class="my-1 border-t border-line" role="separator"></div>
						<div role="group" aria-label="Timezone">
							<button
								bind:this={zoneItem}
								class="flex min-h-8 w-full items-center gap-3 rounded-md px-3 py-1 text-left hover:bg-subtle disabled:opacity-60 disabled:hover:bg-transparent pointer-coarse:min-h-10"
								role="menuitem"
								disabled={weekly}
								onclick={() => (view = 'timezone')}
							>
								<Globe class="size-4 shrink-0 text-fg-2 pointer-coarse:size-5" aria-hidden="true" />
								<span class="min-w-0 flex-1">
									{#if weekly}
										<span class="block text-13">No timezone</span>
										<span class="block text-xs text-fg-3">Weekly events have none</span>
									{:else}
										<span class="block truncate text-13">{zonePlace(app.zone)}</span>
										<span class="block text-xs text-fg-3 tabular">{formatOffset(app.zone)}</span>
									{/if}
								</span>
								{#if !weekly}
									<ChevronRight
										class="size-3.5 shrink-0 text-fg-3 pointer-coarse:size-4.5"
										aria-hidden="true"
									/>
								{/if}
							</button>
						</div>
					{/if}
					<div class="my-1 border-t border-line" role="separator"></div>
					<div role="group" aria-label="Help">
						<button
							class="flex min-h-8 w-full items-center gap-3 rounded-md px-3 py-1 text-left hover:bg-subtle pointer-coarse:min-h-10"
							role="menuitem"
							onclick={takeTour}
						>
							<Compass class="size-4 shrink-0 text-fg-2 pointer-coarse:size-5" aria-hidden="true" />
							<span class="flex-1 text-13"> Take tour </span>
						</button>
						<a
							class="flex min-h-8 w-full items-center gap-3 rounded-md px-3 py-1 text-left hover:bg-subtle pointer-coarse:min-h-10"
							role="menuitem"
							href="/privacy"
							onclick={close}
						>
							<ShieldCheck
								class="size-4 shrink-0 text-fg-2 pointer-coarse:size-5"
								aria-hidden="true"
							/>
							<span class="flex-1 text-13">Privacy</span>
						</a>
					</div>
				</div>
			{/if}
		</div>
	{/if}
</div>

{#if deleting}
	<DeleteAccountDialog onclose={() => (deleting = false)} />
{/if}
