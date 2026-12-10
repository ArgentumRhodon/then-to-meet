<!--
	@component
	The mark beside a name tied to an account: a check, and for an admin a shield around it (Lucide's
	shield-check, drawn by hand so its parts can move). Being made an admin snaps the check inside
	and draws the shield in around it; stepping down undraws it and the check springs back. Either
	way the mark ends on a small pop. Shown already in place, nothing moves: only a change animates,
	unless `enter` asks for the change to be played as it appears (as a toast saying so does).
-->
<script lang="ts">
	import { untrack } from 'svelte';

	let {
		admin = false,
		title,
		enter = false,
		mono = false,
		class: className = ''
	}: {
		admin?: boolean;
		title?: string;
		/** Appears in the other state and changes to `admin` a moment later, to show the change. */
		enter?: boolean;
		/** Drawn all in the text color, for a toast, rather than a green check and a gray shield. */
		mono?: boolean;
		/** Sizes and places the mark; it fills what it's given. */
		class?: string;
	} = $props();

	/** What's drawn, which follows `admin`: at once, or after a beat when entering. */
	let shown = $state(untrack(() => (enter ? !admin : admin)));
	/** Set once what's drawn has changed, so the pop plays for a change and not on load. */
	let changed = $state(false);

	$effect(() => {
		const target = admin;
		if (untrack(() => shown) === target) return;
		// Entering, the change waits until whatever is showing the mark has arrived.
		const wait = untrack(() => enter && !changed) ? 200 : 0;
		const timer = setTimeout(() => {
			shown = target;
			changed = true;
		}, wait);
		return () => clearTimeout(timer);
	});
</script>

<span class="inline-flex shrink-0 {className}" class:admin={shown} class:changed class:mono {title}>
	<svg
		class="size-full"
		viewBox="0 0 24 24"
		fill="none"
		stroke-linecap="round"
		stroke-linejoin="round"
		aria-hidden="true"
	>
		<path
			class="shield"
			pathLength="1"
			d="M20 13c0 5-3.5 7.5-7.66 8.95a1 1 0 0 1-.67-.01C7.5 20.5 4 18 4 13V6a1 1 0 0 1 1-1c2 0 4.5-1.2 6.24-2.72a1.17 1.17 0 0 1 1.52 0C14.51 3.81 17 5 19 5a1 1 0 0 1 1 1z"
		/>
		<path class="check" d="m9 12 2 2 4-4" />
	</svg>
</span>

<style>
	/* Overshoots its target and settles back, for the check's moves. */
	span {
		--spring: cubic-bezier(0.34, 1.35, 0.64, 1);
	}

	/* On its own the check is scaled up to the size of a plain check icon, its stroke thinned to
	   match; inside the shield it's the icon's own. */
	.check {
		stroke: var(--accent-fg);
		transform-origin: 12px 12px;
		transform: scale(2.4);
		stroke-width: 0.83;
		/* Springs back once the shield is nearly gone. */
		transition:
			transform 300ms var(--spring) 140ms,
			stroke-width 300ms var(--spring) 140ms;
	}
	.admin .check {
		transform: scale(1);
		stroke-width: 2;
		transition:
			transform 260ms var(--spring),
			stroke-width 260ms var(--spring);
	}

	/* The shield's outline draws along its length; hidden outright once undrawn, so its round caps
	   leave no dot behind. */
	.shield {
		stroke: var(--fg-3);
		stroke-width: 2;
		stroke-dasharray: 1 1;
		stroke-dashoffset: 1;
		opacity: 0;
		transition:
			stroke-dashoffset 180ms cubic-bezier(0.55, 0, 1, 0.45),
			opacity 0s linear 180ms;
	}
	.admin .shield {
		stroke-dashoffset: 0;
		opacity: 1;
		transition:
			stroke-dashoffset 320ms cubic-bezier(0.16, 1, 0.3, 1) 40ms,
			opacity 0s linear 40ms;
	}

	.mono .check,
	.mono .shield {
		stroke: currentColor;
	}

	/* The pop as it lands: bigger for becoming an admin. Two names, so each change restarts it. */
	.changed.admin svg {
		animation: pop-in 280ms ease-out 280ms;
	}
	.changed:not(.admin) svg {
		animation: pop-out 260ms ease-out 340ms;
	}
	@keyframes pop-in {
		40% {
			transform: scale(1.15);
		}
	}
	@keyframes pop-out {
		40% {
			transform: scale(1.08);
		}
	}
</style>
