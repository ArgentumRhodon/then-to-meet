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
	import Sun from '@lucide/svelte/icons/sun';
	import { tick } from 'svelte';
	import { formatOffset, zonePlace } from '$lib/analysis/format';
	import { accounts } from '$lib/state/accounts.svelte';
	import { app } from '$lib/state/app.svelte';
	import { theme, type ThemePref } from '$lib/state/theme.svelte';
	import { tour } from '$lib/state/tour.svelte';
	import { dismissable } from './dismissable';
	import { keepInView } from './keepInView';
	import { menu } from './menu';
	import TimezoneList from './TimezoneList.svelte';

	const OPTIONS = [
		{ value: 'dark', label: 'Dark', icon: Moon },
		{ value: 'light', label: 'Light', icon: Sun },
		{ value: 'system', label: 'System', hint: 'Match your device', icon: Monitor }
	] as const;

	let open = $state(false);
	const id = $props.id();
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
		class="btn btn-secondary h-8 gap-1.5 px-2.5 text-13"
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
			class="popover absolute top-full right-0 z-30 mt-1.5 max-h-[calc(100dvh-8rem)] w-72 overflow-y-auto"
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
					<p class="eyebrow">Timezone</p>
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
							<p class="eyebrow px-2.5 pt-1.5 pb-1" aria-hidden="true">Account</p>
							{#if accounts.user}
								<div class="px-2.5 py-1.5">
									<span class="block truncate text-13">
										{accounts.user.name ?? accounts.user.email}
									</span>
									{#if accounts.user.name && accounts.user.email}
										<span class="block truncate text-11 text-fg-3">{accounts.user.email}</span>
									{/if}
								</div>
								<button
									class="flex w-full items-center gap-2.5 rounded-md px-2.5 py-1.5 text-left hover:bg-subtle disabled:opacity-60 pointer-coarse:py-2.5"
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
							{:else}
								<button
									class="flex w-full items-center gap-2.5 rounded-md px-2.5 py-1.5 text-left hover:bg-subtle disabled:opacity-60 pointer-coarse:py-2.5"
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
										<span class="block text-11 text-fg-3">Keep and import your events</span>
									</span>
								</button>
							{/if}
						</div>
						<div class="my-1 border-t border-line" role="separator"></div>
					{/if}
					<div role="group" aria-labelledby="{id}-theme">
						<p id="{id}-theme" class="eyebrow px-2.5 pt-1.5 pb-1">Theme</p>
						{#each OPTIONS as option (option.value)}
							<button
								class="flex w-full items-center gap-2.5 rounded-md px-2.5 py-1.5 text-left hover:bg-subtle pointer-coarse:py-2.5"
								role="menuitemradio"
								aria-checked={theme.pref === option.value}
								onclick={() => choose(option.value)}
							>
								<option.icon
									class="size-4 shrink-0 text-fg-2 pointer-coarse:size-5"
									aria-hidden="true"
								/>
								<span class="flex-1">
									<span class="block text-13">{option.label}</span>
									{#if 'hint' in option}<span class="block text-11 text-fg-3">{option.hint}</span
										>{/if}
								</span>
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
						<div role="group" aria-labelledby="{id}-zone">
							<p id="{id}-zone" class="eyebrow px-2.5 pt-1.5 pb-1">Timezone</p>
							<button
								bind:this={zoneItem}
								class="flex w-full items-center gap-2.5 rounded-md px-2.5 py-1.5 text-left hover:bg-subtle disabled:opacity-60 disabled:hover:bg-transparent pointer-coarse:py-2.5"
								role="menuitem"
								disabled={weekly}
								onclick={() => (view = 'timezone')}
							>
								<Globe class="size-4 shrink-0 text-fg-2 pointer-coarse:size-5" aria-hidden="true" />
								<span class="min-w-0 flex-1">
									{#if weekly}
										<span class="block text-13">No timezone</span>
										<span class="block text-11 text-fg-3">Weekly events aren’t tied to one</span>
									{:else}
										<span class="block truncate text-13">{zonePlace(app.zone)}</span>
										<span class="block text-11 text-fg-3 tabular">{formatOffset(app.zone)}</span>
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
					<div role="group" aria-labelledby="{id}-help">
						<p id="{id}-help" class="eyebrow px-2.5 pt-1.5 pb-1">Help</p>
						<button
							class="flex w-full items-center gap-2.5 rounded-md px-2.5 py-1.5 text-left hover:bg-subtle pointer-coarse:py-2.5"
							role="menuitem"
							onclick={takeTour}
						>
							<Compass class="size-4 shrink-0 text-fg-2 pointer-coarse:size-5" aria-hidden="true" />
							<span class="flex-1">
								<span class="block text-13">Take the tour</span>
								<span class="block text-11 text-fg-3">
									{hasEvent
										? 'A quick walkthrough of this page'
										: 'A quick walkthrough, on a demo event'}
								</span>
							</span>
						</button>
					</div>
				</div>
			{/if}
		</div>
	{/if}
</div>
