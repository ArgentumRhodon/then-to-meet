<script lang="ts">
	import { afterNavigate } from '$app/navigation';
	import { contactEmail } from '$lib/contact';
	import { accountsEnabled, appCheckSettings } from '$lib/firebase/config';
	import { pulseTarget } from '$lib/ui/pulse';
	import SettingsMenu from '$lib/ui/SettingsMenu.svelte';
	import Wordmark from '$lib/ui/Wordmark.svelte';

	/*
	 * What ThenToMeet keeps and who else handles it, in plain words. Every line here describes
	 * what the code does: change one when the other changes (the data model is in HANDOFF.md, the
	 * deletion in `$lib/events/account.ts`). The date below moves with the text.
	 */
	const UPDATED = 'December 8, 2026';

	/** A ThenToMeet without Firebase has no events of its own, no sign-in and nothing saved. */
	const stores = accountsEnabled();
	/** reCAPTCHA runs only where App Check is set up. */
	const checksBrowser = appCheckSettings() !== null;
	const email = contactEmail();

	// A link that points at one part of the page (the delete-account note's "See what stays")
	// gets that part highlighted for a moment on arrival.
	afterNavigate(pulseTarget);
</script>

<svelte:window onhashchange={pulseTarget} />

<svelte:head>
	<title>Privacy · ThenToMeet</title>
	<meta
		name="description"
		content="What ThenToMeet keeps when you add times or sign in, who else handles it, and how to delete it."
	/>
</svelte:head>

<div class="flex min-h-dvh flex-col">
	<header class="mx-auto flex h-16 w-full max-w-6xl items-center justify-between px-5 sm:px-8">
		<Wordmark href="/" />
		<SettingsMenu />
	</header>

	<main class="mx-auto w-full max-w-2xl flex-1 px-5 pt-6 pb-16 sm:pt-10">
		<h1 class="text-3xl display">Privacy at ThenToMeet</h1>
		<p class="mt-2 text-15 text-pretty text-fg-2">
			What ThenToMeet keeps, who else handles it, and how to remove it.
		</p>
		<p class="mt-1 text-13 text-fg-3">Updated {UPDATED}</p>

		{#if !stores}
			<div class="card mt-8 p-5 text-15 text-pretty text-fg-2">
				This ThenToMeet has no sign-in and saves nothing. It shows the demo, and remembers in your
				browser whether you’ve seen the tour.
			</div>
		{:else}
			<ul class="card mt-8 divide-y divide-line text-15">
				<li class="px-5 py-4">No ads, no analytics, and nothing sold.</li>
				<li class="px-5 py-4">
					Other people see the name you put on an event, never your Google details.
				</li>
				<li class="px-5 py-4">You can delete your account and its events from Settings.</li>
			</ul>

			<section aria-labelledby="times">
				<h2 id="times">Times you add to an event</h2>
				<p>
					An event keeps the name you type and the times you mark. Anyone with the event’s link can
					see them, and so can anyone that link is passed to.
				</p>
				<p>
					If you set a password for your name, only a scrambled form of it is kept, which can’t be
					turned back into the password. An event stays until its owner deletes it.
				</p>
			</section>

			<section aria-labelledby="sign-in">
				<h2 id="sign-in">Google sign-in</h2>
				<p>
					Signing in is optional. It’s needed to create an event, import a poll or copy short links.
					Google tells ThenToMeet your name, email address, profile picture and an account ID, which
					are used to sign you in and to show which account you’re using.
				</p>
				<p>
					Times you add while signed in are tied to your account, so only you can change them. The
					name field starts with your Google name; other people see whatever you leave in it.
				</p>
				<p>
					An account also saves your theme, the events you’ve opened and how you set each one up
					(who’s required, the meeting length), so they come back on your next visit.
				</p>
			</section>

			<section aria-labelledby="imports">
				<h2 id="imports">Imported When2Meet polls</h2>
				<p>
					Importing a poll copies its names and times from when2meet.com into a ThenToMeet event.
					The people in it may never have visited ThenToMeet. The event’s owner can remove any of
					them, and deleting the event deletes the copy.
				</p>
			</section>

			<section aria-labelledby="links">
				<h2 id="links">Short links and previews</h2>
				<p>
					A short link keeps the setup it opens (the event, who’s required, any picked times) and
					not who made it. Short links are kept so they go on working.
				</p>
				<p>
					An app that previews a link you paste gets the event’s title and a picture of when people
					are free.
				</p>
			</section>

			<section aria-labelledby="browser">
				<h2 id="browser">Storage in your browser</h2>
				<p>
					ThenToMeet sets no cookies of its own. It keeps one note in your browser: whether you’ve
					seen the tour. When you sign in, Google’s Firebase keeps you signed in with storage of its
					own there{checksBrowser ? ', and the bot check below may set a Google cookie' : ''}.
				</p>
			</section>

			<section aria-labelledby="companies">
				<h2 id="companies">Companies that handle the data</h2>
				<dl>
					<div>
						<dt>Google Firebase</dt>
						<dd>Stores events, accounts and saved settings, and runs the sign-in.</dd>
					</div>
					{#if checksBrowser}
						<div>
							<dt>Google reCAPTCHA</dt>
							<dd>
								Checks that requests come from a real browser, to keep bots out, using information
								about your device and browser. This site is protected by reCAPTCHA and the Google
								<a class="link" href="https://policies.google.com/privacy" rel="noopener"
									>Privacy Policy</a
								>
								and
								<a class="link" href="https://policies.google.com/terms" rel="noopener"
									>Terms of Service</a
								> apply.
							</dd>
						</div>
					{/if}
					<div>
						<dt>Vercel</dt>
						<dd>
							Hosts the site and, as any host does, receives your IP address and the pages you ask
							for.
						</dd>
					</div>
					<div>
						<dt>When2Meet</dt>
						<dd>Contacted only to fetch a poll that’s being imported or updated.</dd>
					</div>
					<div>
						<dt>Google Calendar</dt>
						<dd>
							The Google Calendar button opens Google with the event’s title, time and link. Nothing
							goes there until you press it.
						</dd>
					</div>
				</dl>
			</section>

			<section aria-labelledby="removing">
				<h2 id="removing">Removing your data</h2>
				<dl>
					<div>
						<dt>Your times in an event</dt>
						<dd>
							Open the event, edit your times and choose Remove me. That works for a name tied to
							your account or protected by your password. A name with neither is removed by the
							event’s owner or an admin.
						</dd>
					</div>
					<div>
						<dt>An event you own</dt>
						<dd>Open it and choose Delete event. Everyone’s times in it go with it.</dd>
					</div>
					<div>
						<dt>Your account</dt>
						<dd>
							Choose Delete account in Settings. That deletes the events you own, the times you
							added to other events, your saved settings and your sign-in with ThenToMeet.
						</dd>
					</div>
					<div id="stays" data-pulse>
						<dt>What stays</dt>
						<dd>
							A name that was in an event before you took it over, from an imported poll for
							example, stays in that event for its owner to remove. So do short links, which don’t
							say who made them.
						</dd>
					</div>
				</dl>
			</section>
		{/if}

		{#if email}
			<section aria-labelledby="contact">
				<h2 id="contact">Contact</h2>
				<p>
					For a question about your data, or to have something removed that you can’t remove
					yourself, write to <a class="link" href="mailto:{email}">{email}</a>.
				</p>
			</section>
		{/if}
	</main>

	<footer class="mx-auto w-full max-w-6xl px-5 py-6 text-13 text-fg-3 sm:px-8">
		Not affiliated with When2Meet.
	</footer>
</div>

<style>
	section {
		margin-top: calc(var(--spacing) * 10);
		scroll-margin-top: calc(var(--spacing) * 6);
	}
	h2 {
		font-size: 1.125rem;
		font-weight: 600;
		letter-spacing: -0.01em;
		color: var(--color-fg);
	}
	section p,
	dd {
		margin-top: calc(var(--spacing) * 2);
		font-size: var(--text-15);
		line-height: 1.6;
		text-wrap: pretty;
		color: var(--color-fg-2);
	}
	dl > div {
		margin-top: calc(var(--spacing) * 4);
		scroll-margin-top: calc(var(--spacing) * 24);
	}
	dt {
		font-size: var(--text-15);
		font-weight: 500;
		color: var(--color-fg);
	}
	dd {
		margin-top: calc(var(--spacing) * 1);
	}
</style>
