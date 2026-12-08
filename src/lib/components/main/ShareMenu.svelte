<script lang="ts">
	import FileText from '@lucide/svelte/icons/file-text';
	import Link from '@lucide/svelte/icons/link';
	import LogIn from '@lucide/svelte/icons/log-in';
	import Share2 from '@lucide/svelte/icons/share-2';
	import { page } from '$app/state';
	import { buildSummary } from '$lib/share/summary';
	import { accounts } from '$lib/state/accounts.svelte';
	import { app } from '$lib/state/app.svelte';
	import { dismissable } from '$lib/ui/dismissable';
	import { keepInView } from '$lib/ui/keepInView';
	import { menu } from '$lib/ui/menu';
	import { copyText, toast } from '$lib/ui/toast.svelte';

	let open = $state(false);

	/** The short link when signed in; the long one otherwise, or when a short one can't be had. */
	const link = () => app.shortShareLink(page.url.origin);

	/** Set for a signed-out visitor whose link an account would shorten: both lengths. */
	const shorter = $derived(open ? app.shorterLinkOffer(page.url.origin) : null);

	// The link is made as the menu opens (and again once someone signs in, when it turns short),
	// so it's usually there by the time it's asked for.
	$effect(() => {
		void accounts.user;
		if (open) void link();
	});

	const signInForShorter = async () => {
		open = false;
		if (!(await accounts.signIn())) return;
		// Back where they were, one click from the short link.
		open = true;
		toast.show('Signed in. The links you copy are short now.');
	};

	const copyLink = () => {
		copyText(link(), 'Link copied');
		open = false;
	};

	const copySummary = () => {
		if (!app.event || !app.best || !app.grid) return;
		// Everything but the link is read now, in case the setup changes while the link is made.
		const summary = {
			event: app.event,
			best: app.best,
			sets: app.meetingSets,
			perWeek: app.perWeek,
			duration: app.duration,
			zone: app.grid.zone,
			group: app.groupLabel ?? undefined
		};
		copyText(
			link().then((link) => buildSummary({ ...summary, link })),
			'Summary copied'
		);
		open = false;
	};
</script>

<div class="relative" {@attach open ? dismissable(() => (open = false)) : undefined}>
	<button
		class="btn btn-primary h-8 px-3 text-13"
		onclick={() => (open = !open)}
		aria-haspopup="menu"
		aria-expanded={open}
		data-tour="share"
	>
		<Share2 class="size-3.5 pointer-coarse:size-4.5" aria-hidden="true" />
		Share
	</button>
	{#if open}
		<div
			class="popover absolute top-full right-0 z-30 mt-1.5 max-h-[calc(100dvh-8rem)] w-72 overflow-y-auto p-1"
			role="menu"
			aria-label="Share"
			{@attach keepInView}
			{@attach menu(() => (open = false))}
		>
			<button
				class="flex w-full gap-3 rounded-lg px-3 py-2.5 text-left hover:bg-subtle"
				role="menuitem"
				onclick={copyLink}
			>
				<Link class="mt-0.5 size-4 shrink-0 text-fg-2" aria-hidden="true" />
				<span>
					<span class="block text-13 font-medium">Copy link</span>
					<span class="block text-xs text-fg-3"
						>Opens this event with your roles and meeting length{app.selection.length
							? `, and your picked time${app.selection.length > 1 ? 's' : ''}`
							: ''}.</span
					>
				</span>
			</button>
			<button
				class="flex w-full gap-3 rounded-lg px-3 py-2.5 text-left hover:bg-subtle"
				role="menuitem"
				onclick={copySummary}
			>
				<FileText class="mt-0.5 size-4 shrink-0 text-fg-2" aria-hidden="true" />
				<span>
					<span class="block text-13 font-medium">Copy summary</span>
					<span class="block text-xs text-fg-3"
						>The best times as text for Slack, Discord, or email.</span
					>
				</span>
			</button>
			{#if shorter}
				<div class="my-1 border-t border-line" role="separator"></div>
				<button
					class="flex w-full gap-3 rounded-lg px-3 py-2.5 text-left hover:bg-subtle disabled:opacity-60"
					role="menuitem"
					disabled={accounts.busy}
					onclick={signInForShorter}
				>
					<LogIn class="mt-0.5 size-4 shrink-0 text-fg-2" aria-hidden="true" />
					<span>
						<span class="block text-13 font-medium">Sign in for a shorter link</span>
						<span class="block text-xs text-fg-3 tabular-nums"
							>{shorter.short} characters instead of {shorter.long}.</span
						>
					</span>
				</button>
			{/if}
		</div>
	{/if}
</div>
