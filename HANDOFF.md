# Handoff: ThenToMeet accounts and Firebase (branch `v2.0-users`)

Updated 2026-10-04. Rounds one and two (accounts, imports, live updates, owner controls, password
change/removal, the emulator rules tests) are committed. The latest round, uncommitted, is: the
availability picker's touch mode and sticky headers, **Update from When2Meet**, **Transfer
ownership**, stale recents, **abuse limits** and **lower read costs**.

> **2026-12-06 (uncommitted): two design changes, and `firestore.rules` changed, so redeploy it.**
> (1) When2Meet polls are no longer opened as they are: a poll's link leads to an import page, and
> the imported copy is what opens. (2) Groups belong to the event, not to an account. Both are
> described under "Import-only When2Meet, and groups on the event" below, which wins over anything
> older in this file that says otherwise. Until the new rules are deployed, saving a group is
> refused for everyone but the event's owner and admins (the app says it couldn't save).
>
> **2026-12-05 (uncommitted): `firestore.rules` changed, so redeploy it.** A password is now chosen
> only when a name is first added (Add your times) and can only be changed after that:
> **Add password…** / `addPassword` and **Remove the password** / `removePassword` are gone, and
> the rules refuse giving a password to an entry that's already there, or taking one off, for
> everyone (see "Passwords"). The new client works against the old rules, but until the new ones
> are deployed the old ones still let someone lock a passwordless name (or unlock their own) by
> writing to Firestore directly.
>
> **2026-10-06 round: `firestore.rules` changed once more** (adding a password to an entry that
> has none, which the 2026-12-05 round above took out again). The same round also: draws the
> heatmap and the picker's rows in proportion to the slot length (a 15-minute slot is the old row
> height, 30 minutes twice that, an hour four times; `Grid.slotSeconds`), puts the create page's
> time selects beside the calendar from the `sm` breakpoint up, makes the days of the week
> draggable (`WeekdayPicker`), drops the "N dates, M slots" line, adds `PasswordInput` (show/hide
> eye) to every password field, and stops deleting a group that's empty when Done is pressed.
>
> **Home dashboard (2026-10-06, uncommitted, no rules change):** the start page is now a dashboard
> for anyone with events to come back to. See "Home dashboard" below.
>
> **`firestore.rules` changed earlier too and must be redeployed together with the new client**
> (`npm run firebase:deploy`, or paste it into the console). Joining an event is now one write that
> bumps the event's counters and names the new response in a `lastJoin` field; the new client sends
> that, and the old rules refuse it (and the new rules refuse an old client's join). Deploy both at
> once. Details under "Abuse limits".

## What this work is

ThenToMeet used to only read When2Meet polls. It now has events of its own, backed by Firebase
Auth + Firestore. Until 2026-12-06 a poll could also still be opened directly; now it has to be
imported (see "Import-only When2Meet, and groups on the event").

- With no `PUBLIC_FIREBASE_*` env there is nowhere to keep events, so only the demo opens.
- ThenToMeet events are turned into the same `W2MEvent` shape When2Meet polls parse into, so the
  heatmap, best times, groups, sharing and link previews work on them unchanged.
- Firebase project ID is `then-to-meet`. The user filled the web config into `.env` themselves
  (don't print or commit it; `.env*` is gitignored except `.env.example`).

## Decisions the user made (don't relitigate)

1. **Client-only Firebase, no Admin SDK.** I first built a server-authoritative version (service
   account, session cookies, API routes). The user asked why the Admin SDK was needed and chose
   client-only because "security doesn't need to be particularly tight". It was all removed.
   Don't reintroduce a service account, server-side writes, or session cookies.
2. **Rules emulate When2Meet.** An event's link is all anyone needs: anyone can read, add themselves
   by name (no account), and edit anyone's times by entering their name. An account is only needed to
   create an event (which makes you its owner) and for "your events".
3. **Optional per-entry passwords**, set when an entry is created, like When2Meet, **and only
   then**. An "Add password…" action for names without one existed from 2026-10-06 to 2026-12-05;
   the user had it removed: "That invites people to lock names that aren't theirs. Let's save
   passwords for time-entry only." Don't bring it back in any form (not for the account that
   claimed the name, not for owners or admins). Since a removed password could then never be put
   back, the user also had **removing** a password dropped the same day: a password can be
   changed, and otherwise stays until the entry goes (removed by the owner or an admin, or by
   its own person leaving; see "Leaving an event").
4. **Imports are per-user snapshots.** Importing a When2Meet poll gives _that user_ their own copy
   (ID = hash of uid + poll ID), idempotent per user. Importing never makes anyone else a participant.
   The user explicitly liked this.
5. **No browser storage.** Theme, heatmap palette, recent events and per-event setup live in the
   account in Firestore (groups live on the event since 2026-12-06, decision 8). Signed-out visitors keep state in memory for the visit only. No `localStorage`, with
   two exceptions: the first sign-in on a browser moves any older saved data into the account and
   clears it, and `ttm:toured` marks that the tour was taken or declined in this browser (the user
   asked for this one, 2026-12-05; see "Tour").
6. Look and feel decisions from earlier work are in the memory file `thentomeet-v2-direction.md`
   (dark default, etc.). The rocket palette was replaced on 2026-12-05 by a neutral theme with one
   green accent (from the heatmap's ramp) and IBM Plex type: the tokens and their reasons are at the top of `app.css`. Pressed
   segments are ink (`.seg-on`), the accent is kept for the one main action and focus, marks drawn on the heatmap are ink,
   and there are no uppercase "eyebrow" labels. The heatmap follows the theme. Keep new UI
   consistent with them.
7. The user approved installing a portable JDK (see "How to run") so the emulator can run here.
8. **When2Meet polls must be imported, and groups are saved on the event** (2026-12-06). The user:
   "I don't want to 'support' when2meet events separately anymore. Instead, people who open
   when2meet events in thentomeet must import them to use the app with that data. Let's also
   ensure groups are saved on the event, it makes no sense to save that to a user." Don't bring
   back opening a poll directly, or per-account groups. Nothing is carried over from before
   this: the user, later the same day, "I don't need groups to survive across versions because
   this app is still unreleased." Don't add migrations for it.

## Architecture map

```
src/lib/firebase/        config.ts (public env, accountsEnabled), client.ts (browser Auth + Firestore,
                         emulator switch), user.ts (SessionUser type)
src/lib/events/          model.ts      Firestore doc types, toEvent (docs -> W2MEvent), importDocs,
                                       parseNewEvent/parseName/parseResponse/parsePassword, errors
                         id.ts         native vs When2Meet ID helpers
                         store.ts      create / import / submitResponse / list / load / watchNativeEvent
                         manage.ts     owner controls (deleteEvent, deleteEntry) and changePassword
                         password.ts   PBKDF2 secret + nonce/proof (see "Passwords")
                         slots.ts      buildSlots: dates/weekdays + hours -> slot times (DST-safe)
                         userModel.ts  validators for per-user data (settings, per-event prefs, groups)
                         userStore.ts  Firestore calls for users/{uid}/...
                         legacy.ts     reads what older versions kept in localStorage
src/lib/state/           accounts.svelte.ts  Auth state + wrappers (created in the browser only)
                         userData.ts         debounced, de-duplicated writes of per-user data; every
                                             load waits on sign-in AND on the legacy migration
                         migrate.ts          one-time localStorage -> account move
                         session.ts          syncAccount(): applies saved settings on sign-in/out
                         app.svelte.ts       also follows native events live (#startWatching/#onLive)
                         recent.svelte.ts    recent list + each event's overview + `pulses` (counts)
                         dashboard.svelte.ts the account's events for the home page (cached 2 min)
                         theme / recent / groups  save through userData
src/lib/analysis/overview.ts    buildOverview: what a dashboard card shows, from the event as set up
src/lib/server/events/load.ts   loadEvent(): dispatches to When2Meet or reads Firestore as a
                                signed-out visitor (for link previews), with a 10s deadline
src/lib/components/main/        Heatmap (also where times are marked; see "Marking times on the
                                heatmap"), EventHeader, ManageMenu (owner-only: delete event),
                                PasswordDialog
src/lib/state/respond.svelte.ts the edit in progress: name, password, save, remove (RespondCard
                                is its form)
src/lib/components/sidebar/SelectionManage.svelte  the "Manage" section of the selection card:
                                Remove… (owner) and Password… (one locked person)
src/lib/ui/ConfirmDialog.svelte generic confirm for destructive actions
src/lib/ui/brand.ts             the logo's geometry: the "to" mark (exact) and the one-line lockup's
                                letters (outlines traced from static/brand/*.png, the artwork as
                                supplied). Wordmark.svelte draws it; the preview image's header too.
                                static/favicon.*, apple-touch-icon.png and brand/share.png (the
                                link preview for non-event pages) were drawn from the same shapes.
src/lib/components/new/         DatePicker.svelte;  src/routes/new/+page.svelte  (create event)
src/lib/components/home/        Dashboard, EventCard, MiniHeatmap (Landing.svelte picks it or the intro)
firestore.rules / firestore.indexes.json / firebase.json
rules-tests/                    emulator tests (see "How to run"); vitest.rules.config.ts
```

Request flow: `app.load(id)` -> `fetchEvent`: native IDs read Firestore through `accounts.loadEvent`;
the demo comes from `/api/event/demo`; a When2Meet ID is refused (the page shows `ImportView` for
it and never calls `load`). `+page.server.ts` and `og.png` use `loadEvent`, which knows native
IDs and the demo only.
After a native event loads, `app.#startWatching` subscribes (`watchNativeEvent`: the event doc plus its
responses collection, coalesced per microtask). `#onLive` ignores snapshots whose content didn't
change (`sameContent`), applies real ones through the same `#apply` the manual refresh uses (so
pins, "new responses" markers and recents behave identically), and toasts what changed, except the
browser's own saves (`noteOwn`). If the listener errors, `live` goes false and the header's
one-minute polling takes over; a deleted event sets "This event was deleted."

## Data model

```
events/{eventId}                  ownerId, title, weekly, slotSeconds, slots[], nextPersonId,
                                  responseCount, memberUids[], source, createdAt, updatedAt,
                                  groups? (the event's groups of people as JSON text, anyone can write them),
                                  lastJoin? (response key of the last joiner; see "Abuse limits")
events/{eventId}/responses/{key}  personId, name, uid|null, claimed?, available[], updatedAt, salt?, nonce?, proof?
events/{eventId}/secrets/{key}    secret   (nobody can read it; only the rules)
users/{uid}                       theme, heat
users/{uid}/events/{eventId}      prefs{}, title, people, openedAt   (openedAt 0 = off the recent list),
                                  groups[] only from before 2026-12-06, and no longer read,
                                  overview{}  (what the home page shows; see "Home dashboard")
```

- Native event IDs are 20-char Firestore auto-IDs (no hyphen); When2Meet's are `\d+-\w+`.
- `{key}` = `responseKey(name)` = `n:` + lowercase, whitespace-collapsed, URL-encoded name. The same
  name is the same person (When2Meet semantics). Imports use it too, with a `~<personId>` suffix if two
  people would collide.
- `memberUids` = owner + signed-in people who responded; powers the "your events" query (index in
  `firestore.indexes.json`). A signed-in responder's `uid` is stored on the response; entering a name no
  account has claimed (e.g. an imported person's) claims it.
- Weekly events use When2Meet's convention: 1970 timestamps whose UTC wall clock is the time.
- `W2MEvent.ownerId` (native only) lets the UI show owner controls (`accounts.owns(event)`).

## Passwords (the subtle part)

There is no server, so the rules enforce them. Rules can't see plaintext, and a hash in the public
response could be copied and replayed, so it's a challenge-response (`password.ts` explains it):

- `secrets/{key}.secret` = PBKDF2-SHA256(password, public salt), 100k rounds. Unreadable.
- The public response holds `salt` and `nonce`. Each change sends a new `nonce` and
  `proof = sha256hex(secret + '|' + currentNonce + '|' + newNonce)`. `firestore.rules` recomputes it with
  `hashing.sha256(...).toHexString().lower()` using `get()` on the secret doc.
  **`toHexString()` returns UPPERCASE in the rules engine**, hence `.lower()`. This was a real bug.
- **Change:** one transaction updates the response (new salt, new nonce, proof from the OLD secret) and
  the secret (new value). The rules allow a salt change only with a valid proof AND a changed secret in
  the same write, and the secrets `update` rule independently requires a salt change plus that proof.
- **Remove: not possible** (decision 3; `removePassword`, its `'remove'` proof and the rules
  branches for it were taken out 2026-12-05). No response `update` goes from a salt to no salt, and
  only the owner and admins can delete a secret, which `deleteEntry` does along with the entry.
  Entries whose password was removed before then still hold the removal's `proof` with no salt;
  they're ordinary passwordless entries and the rules treat them as such.
- **Set: only with a new entry** (`submitResponse`, the Add-your-times dialog). The response `create`
  rule wants the secret in the same write, and the secrets `create` rule wants an entry that didn't
  exist before the write and has a salt after it. There is **no way to give a password to an entry
  that's already there** (decision 3): the response `update` rule has no branch that goes from no
  salt to a salt, whoever asks (a visitor, the account that claimed the name, the owner, an admin),
  and `submitResponse` refuses a password for an existing passwordless name with `InvalidInput`
  before asking the rules. Consequences, all intended: an imported person's name can't be locked,
  and the only route to a password for a name that has none (or to none for a name that has one)
  is the owner or an admin removing the entry and the person adding it again.
- Owners can delete an entry together with its secret (`deleteEntry` does both), which frees the name.
- UI: **Password…** (selection card, one person selected who has a password; nothing shows for a
  name without one) opens `PasswordDialog`, which takes the current password and a new one, and
  nothing else. In `RespondDialog` the password field is optional for a new name, required for a
  locked one, and disabled for an existing name without one. Every password field is a
  `PasswordInput` with a show/hide eye button.
- The proof format must match between `password.ts` and the rules exactly. `rules-tests/` proves it.

## Per-user data writes

`userData.queueEvent(eventId, fields)` batches changes (1.5s), skips values Firestore already holds,
drops writes if the signed-in user changed, flushes on page hide / event switch, and toasts once per
visit on failure. Event docs are written with `mergeFields` so maps like `roles` are replaced whole
(a plain merge would never delete a role). Every `userData.load*` first awaits `signedInUid()`, which
runs `migrateLegacy(uid)` once per account: reading `ttm:*` / `linkMemory` keys (`legacy.ts`), saving
only fields the account lacks (`onlyNew`), then clearing those keys, and keeping them if any save
failed. The gate matters: a default saved before the migration would overwrite migrated data.

## How to run and check

```bash
npm run dev          # .claude/launch.json also has "dev" on port 5180
npm run check        # svelte-check: 0 errors expected
npm test             # 453 pass, 2 skipped (live When2Meet tests)
npm run test:rules   # 193 emulator tests (needs Java on PATH; see below)
npm run build
npm run firebase:deploy   # pushes firestore.rules + indexes only (not hosting); or paste the rules
                          # into the console. After editing firestore.rules, REDEPLOY.
```

- **Java for the emulator**: as of 2026-12-06 `java` (Oracle JDK 25) is on PATH and the portable
  JDK below is gone, so `npm run test:rules` runs as it is. Before that it was a portable Microsoft
  OpenJDK 21 at `C:\Users\ritlu\.jdk\jdk-21.0.12.1+1`
  (outside OneDrive; not on PATH). To run the rules tests from PowerShell with one like it:
  `$env:PATH = "C:\Users\ritlu\.jdk\jdk-21.0.12.1+1\bin;" + $env:PATH; npm run test:rules`.
  First run downloads `firebase-tools` (npx) and the Firestore emulator jar. CI has a `rules` job
  (`actions/setup-java`, Temurin 21).
- `rules-tests/` use the real modular SDK against the Auth + Firestore emulators with `firestore.rules`
  from `firebase.json`; each "client" is a separate Firebase app (anonymous sign-in, or none). Hand-made
  attack writes sit next to tests that drive the real store code, so a denial is trustworthy only because
  the matching legitimate write is asserted to succeed. **When a rule test "passes" by being denied,
  make sure the positive twin passes first.** `firestore-debug.log` is written to the repo root
  (gitignored) and is useful: it shows which rule line errored.
- **After `npm run test:rules` check that no `java.exe` is left on port 8080**
  (`Get-NetTCPConnection -LocalPort 8080`). On this machine the emulator sometimes outlives the run,
  and the next run then fails with "port taken". Stop that PID only if it started during your run.
- **Emulators already running** (say, your own `npm run emulators`) hold ports 8080/9099, so
  `test:rules` can't start its own. Don't point the tests at them: every test wipes the database.
  `rules-tests/helpers.ts` follows `FIRESTORE_EMULATOR_HOST` / `FIREBASE_AUTH_EMULATOR_HOST`, which
  `emulators:exec` sets, so run the `test:rules` command by hand with `--config <copy>` added,
  where the copy of firebase.json uses other ports and absolute paths to the rules and indexes.
- `debug()` output from rules did not show up in the emulator log; bisect by editing the rule instead
  (restore with `git checkout firestore.rules`, but only if there are no unsaved real changes).
- A real When2Meet poll for manual checks: `38870872-X4Rvz` (from the repo's live-check workflow).
- **Checking in a browser without touching the real project**: `npm run emulators`, then the
  `dev-emulators` launch config (port 5182, `.env.emulators`). The Google popup doesn't open in
  the Claude browser pane; sign in from the console instead, with the page's own copies of the
  modules: find the `firebase_auth` and `firebase/client` URLs in
  `performance.getEntriesByType('resource')`, import both, and call
  `signInAnonymously(getClientAuth())`. Stop the emulators afterwards (see the port note above).
- To render native-event UI without Firestore, inject state from the browser console:
  `const { app } = await import('/src/lib/state/app.svelte.ts'); app.event = {... source: 'thentomeet' ...}`
  (and `accounts.user = {...}` for owner UI; the Firebase auth listener may reset it, so set it after
  the page settles). Browser consoles can't import bare package names; import the app's own modules by
  `/src/...` path. **Restart the dev server after editing a module you import this way**: Vite tags
  edited modules with `?t=...`, so your console import gets a different instance than the page.

## Import-only When2Meet, and groups on the event (2026-12-06)

**Polls are imported, not opened.** `routes/+page.svelte` shows `components/ImportView.svelte` for
a When2Meet ID (`isImportableId`) and resets the app instead of loading. The view fetches the poll
(`w2m/fetch.ts` -> `/api/event/[id]`, which now serves polls and the demo only), shows its title
and headcount, and **Import poll** (signing in first) copies it:

- `accounts.importWhen2Meet(poll)`: still decision 4, a per-account snapshot with a
  stable ID, so importing again finds the first copy. Someone who arrives signed in and already
  has a copy is sent straight to it (`accounts.findImport`).
- The copy opens with the link's own query string, the poll's ID swapped for the copy's: people
  keep their IDs, so `skip=`, `in=`, picked times and the rest still mean the same.
- Nothing an account saved under the poll's ID back when polls opened directly (setup, groups)
  goes into the copy; it starts clean. The poll does leave the recent list, and one still on
  someone's list shows "When2Meet · import to open".
- Server: `loadEvent` 404s a poll's ID, `+page.server.ts` returns the plain preview for one,
  `og.png` 404s. Gone from the UI: the header's Import button, "Open on When2Meet" for an empty
  poll, the When2Meet wording of the reminder. Kept: the header's **When2Meet** link on an
  imported event, and **Update from When2Meet** (`app.resyncImport`, via `fetchPoll`).
- An event with no `source` is now only ever the demo (or a poll on its way into an import).

**Groups are the event's.** `events/{id}.groups` (`EventDoc.groups`, `W2MEvent.groups`), read
through `events/groups.ts` `readGroups` (shape, names up to 40, at most 50, roles for members
only). No new group past 20 (`MAX_GROUPS`, lowered from 50 on 2026-12-09); an older event
with more keeps them all (`MAX_STORED_GROUPS`), so none are lost at its next save. Which group someone is viewing is still theirs (`prefs.group`).

- Rules: `changed().hasOnly(['groups']) && setsGroups()` lets anyone replace the groups and
  nothing else with them; a new event can't be created with any. They're stored as **one piece
  of JSON text** (`writeGroups`, at most `MAX_GROUPS_TEXT` = 200,000 characters, the same in the
  rules), not a list: rules can't loop over a list, so a list let anyone with the link put
  anything of any size in the event (see "Before release"). `readGroups` parses the text and
  keeps only what has the right shape. Tests: `rules-tests/groups.test.ts`.
- `state/groups.svelte.ts`: the screen shows the event's groups as last heard (`#saved`) with this
  browser's unsaved changes (`#edits`, per group, null = deleted) on top. Changes go out together
  800ms after the last one (`flush`, also on leaving the event and on page hide), applied to
  whatever the event holds by then, so a group someone else just made isn't written over. It is
  one `updateDoc` of the whole list, so two people changing groups in the same second can still
  lose one change; a transaction wasn't used because its result doesn't show locally at once.
- `app.#apply` calls `groups.sync(event.groups)` (live updates and refreshes), and `sameContent`
  compares groups so a snapshot that only changes them is applied. The demo's groups aren't
  shared (`shared: false`): they last the visit and `sync` ignores them.
- No migration: groups an account saved for itself before this are not moved onto the event
  (see decision 8). `UserEventData.groups` and the localStorage migration that fills it are
  still there, but nothing reads the field any more.
- Links: a link that names a group (`g=`) and whose roles match that group of the event's now
  opens as that group for anyone, not as a label. A link whose roles don't match (the group has
  changed, or there's no such group) is still a label (`sharedGroup`). See `app.load`.
- `app.newGroup` refuses a 51st group with a toast. The group editor says everyone with the link
  sees the groups.

## Marking times on the heatmap (2026-12-09, no rules change)

The user asked whether the heatmap should just be the way times are entered, and said to build
it. The edit-times dialog (`RespondDialog`, `AvailabilityPicker`) is gone. Where it's described
elsewhere in this file, read the new places below.

- **Add your times / Edit times** (`RespondCard`) calls `respond.start(name)`. The card turns into
  the one place for every control: name, password, the count marked with Select all / Clear,
  Cancel / Save times, and Remove me. The heatmap goes into editing with no bar of its own, and
  best times and people are hidden until it ends (people with `hidden`, so groups and checked
  people survive), because controls spread across the page read as confusing. On phones the
  heatmap is hidden normally and shows while editing, right under the card.
- **The draft is `app.draft`** (`{ name, times }`, times as slot start seconds). `app.shown` is
  the event with it applied (`events/draft.ts` `applyDraft`: the name picks the person, as saving
  does; a new name gets the next free id; a blank one is listed as "Someone new"). Best times,
  attendance, roles' group membership, the tooltip and the best-time cards read `app.shown`;
  the people list, saving, sharing and the home page's overview read `app.event` (the overview
  is null while a draft is open, so unsaved marks never reach it).
- **Drawing**: no green at all while editing, as the user asked: unmarked times are the empty
  colour, your marks are solid ink, and there's no tooltip. (Stripes over the heat came first and
  lost contrast; then solid marks over the heat, which still showed green.) Best times in the
  sidebar still update as you mark. Rows shrink to fit the room the grid has
  (`quarterHeight` in `Heatmap.svelte`, down to 4px a row, 6px on touch). On narrow screens the
  scroller's height is set from the full-size grid, capped at 75dvh, so it doesn't follow the rows.
- **Input**: a press marks or clears (the opposite of the first cell) the rectangle dragged over,
  by finger too: the grid fits on screen while marking, so there's no Drag to paint switch any
  more (a drag scrolling the page instead read as broken); the page scrolls from the time labels,
  day names and bars. Space/Enter toggles the keyboard's cell and Shift+arrow carries its mark. Picking times is off while editing.
- Editing stops (unsaved) when the event's id changes; a live update to the same event keeps it.

## Leaving an event (2026-12-06, rules changed: redeploy)

The user: "Make it so people can remove themselves from a meeting." The control is in the
edit-times dialog (`RespondDialog.svelte`, footer left: **Remove me**, or **Remove from event**
when the name entered isn't known to be the viewer), with a confirmation in place of the buttons.

Only an entry that can be shown to be yours:

- the entry an account **added**: that account, no password asked;
- an entry with a password: anyone who gives it;
- any other name (no account and no password, someone else's account, or one an account took
  over after it was added: see `claimed` in "Before release"): only the owner or an admin. I first let anyone with the link remove a name with no account or password, since they
  can already rewrite its times; the user turned that down the same day: "Names with no accounts
  or passwords must be removed by admins." Don't loosen it. The dialog tells such a person to
  ask the owner.

`manage.ts` `leaveEvent` is one transaction: the response (and its secret) is deleted and the
event's `responseCount` drops by one and names the entry in `lastLeave: { key, nonce?, proof? }`.
The rules mirror joining (`leavesWithResponse` on the event, `leaves` on the response): the count
can't fall without the one named entry going, or the entry go without the count. A delete
carries no data, so a locked entry's proof travels in `lastLeave` (`provesPasswordToLeave`,
same formula as an edit's proof). An account leaving its only entry is taken off `memberUids`
(`removesOnlySelf`; never the owner, and the app keeps admins), so the event leaves its list.
A secret is deletable in the write that deletes its entry. Tests: `rules-tests/leave.test.ts`.

Not done: the home page's list of the account's events is read at most every 2 minutes, so an
event just left can still be listed there for that long.

## Before release (2026-12-06, rules changed: redeploy)

The user asked whether the app was safe to release to real people with Google accounts. The
review's answer and what's still theirs to do are in the conversation; what changed in code:

- **A name an account takes over is marked `claimed`, for good, and isn't its to remove.**
  Signed in, entering a name that's already there with no account ties it to the account (how an
  imported person gets theirs). That made the rule "names with no accounts or passwords must be
  removed by admins" a two-step formality: take the name over, then remove it as your own
  (confirmed in the emulator). The rules now require `claimed: true` on the write that takes a
  name over, refuse it on a new entry, never let it change back, and let an account delete only
  an entry of its own that isn't marked. `submitResponse` sets it; `leaveEvent` and the dialog's
  `own` go by it; `Person.claimed`. With a password the entry is still removed with the
  password. I had proposed stopping takeovers altogether; this keeps them (imports depend on
  them) and closes the same hole.
- **Anyone with the link could write anything of any size** into an event's `updatedAt` or
  `groups`, or a response's `available` (confirmed: 500 KB of text went in). Now: `updatedAt`
  must be a number wherever a non-owner writes it (`stamped()`, and `validResponse`); a
  response's `available` must be made of the event's own `slots` (`hasOnly`, read with
  `getAfter` so an import's batch still works); groups are bounded text (above).
  Tests: `rules-tests/limits.test.ts` ("what anyone with the link may write").
- **`src/hooks.server.ts`**: every response gets `X-Frame-Options: DENY`,
  `frame-ancestors 'none'`, `nosniff` and a referrer policy; everything but the plain start
  page and `/new` gets `X-Robots-Tag: noindex, nofollow`, since an event is as private as its
  link. Link unfurlers don't go by that header.
- **`npm audit fix`** (lockfile only): SvelteKit 2.70.4, Vite 8.4.1 and two transitive packages.
  What's left needs major upgrades and doesn't apply here: SvelteKit 3 (advisories for form
  actions, prerendering and remote functions, none of which the app uses), Firebase 13 (a gRPC
  _server_ issue; this is a client), satori (escaping of text; the preview image draws no user
  text, and it's held at 0.32 for the reason in `heatmapImage.ts`).

- **App Check (2026-12-07), browser side only.** The user made a score-based reCAPTCHA key and
  registered its site key in the Firebase console under "Fraud Defense (formerly known as
  reCAPTCHA Enterprise)"; the console marks the classic v3 option as deprecated, so the client
  uses `ReCaptchaEnterpriseProvider` (it was `ReCaptchaV3Provider` for an hour). The secret key
  isn't used. `firebase/config.ts` `appCheckSettings` reads
  `PUBLIC_FIREBASE_APPCHECK_SITE_KEY` (off when unset); `firebase/client.ts` `startAppCheck`
  starts it right after the app is made, in a browser only and not with the emulators.
  `PUBLIC_FIREBASE_APPCHECK_DEBUG=true` is honoured in dev only (debug token for localhost).
  Not tried against the real project: I don't have the key.
- **The server's way through App Check** (`src/lib/server/firebase.ts`, 2026-12-07). The user:
  "I want recaptcha to prevent excess signups and link copies", which for short links means
  enforcing App Check on Firestore. The server reads Firestore as a signed-out visitor for link
  previews (`+page.server.ts`, `og.png`) and short links (`/s/[code]`) and has no browser to
  run reCAPTCHA in, so enforcing would refuse it and turn every short link into an error.
  `serverDb()` (what `server/links.ts` and `server/events/load.ts` now use) hands the web SDK a
  `CustomProvider` that swaps a **debug token** kept in the private setting
  `FIREBASE_APPCHECK_SERVER_TOKEN` for an App Check token (`exchangeDebugToken`, with the
  site's origin as referrer in case the API key is limited to it; a failure is logged without
  the token and not retried for a minute, since the method has a tight quota). Unset, nothing
  changes. It's not the SDK's own debug mode, which prints the token to the log. I offered
  three ways (this, no server reads at all, a service account) and recommended this one; the
  user didn't pick, then asked for enforcement, so this is what's built. It's a secret on the
  host, and Firebase means debug tokens for development and CI: if the user objects, the
  alternative without secrets is to resolve short links in the browser and accept plain link
  previews. Tested with the real SDK running without a browser (`server/firebase.test.ts`),
  not against the real project. **Enforce for Firestore only once the token is set on the host
  and the deployed site shows verified requests.**
- **Sign-ups.** App Check for Authentication is in preview and may need the project upgraded
  to Identity Platform (the docs page for it wouldn't load; the console says when you press
  Enforce). With only Google sign-in enabled, an account already takes a real Google account.

Not done, and the user's call: any limit beyond App Check on how fast events, links and
responses can be created (rules can't rate-limit); a privacy page (which should now mention
reCAPTCHA); deleting an account's saved
settings or the account. Console checks only they can make: only Google sign-in enabled, the
production domain authorized, the OAuth consent screen published, the API key restricted, a
budget alert.

## Short links need an account (2026-12-08, rules changed: redeploy)

The user: "Let's make short links signed-in only and do full-length links on normal users."
App Check keeps scripts out but puts no cap on how many links one visitor makes, so making one
now takes an account (Google sign-in is the limit).

- `firestore.rules`: `links` create is `signedIn() && validLink()`. Opening one stays open to
  everyone, so links already shared keep working.
- `share/shorten.ts` `shortLink(origin, query, signedIn)`: signed out, it returns the long link
  and never touches Firestore. `app.shortShareLink` passes a check that waits for
  `accounts.ready`.
- The Share menu (`main/ShareMenu.svelte`) shows a signed-out visitor a third row under a
  hairline, "Sign in for a shorter link", with the two lengths as its second line
  (`app.shorterLinkOffer`). It signs in, reopens the menu, and says so in a toast. It isn't
  shown on the demo, with accounts off, or before it's known who's signed in.
- The link buttons on the picked-time panel and the suggested-time cards (`PickedTime`,
  `BlockCard`, `SetCard`) copy through `ui/copyShareLink.ts`. The user: "Those will likely be
  used the most." The first long link a signed-out visitor copies in a visit gets a toast that
  says "Link copied" with a **Sign in to shorten** button; later copies get the plain toast (my
  choice, so it isn't a ten-second toast on every copy; the Share menu row stays). The button
  signs in, then copies the short link over the long one ("Short link copied"), or says "Signed
  in. Copy the link again for the short one." when the browser won't copy that long after the
  click.
- Tests: `share/shorten.test.ts`, `ui/copyShareLink.test.ts` (both new),
  `rules-tests/links.test.ts`.

## Privacy page and account deletion (2026-12-08, no rules change)

The user: "Build the privacy page and the account deletion. Use the taste skill."

- **`/privacy`** (`routes/privacy/+page.svelte`): what's kept, who else handles it, how to
  remove it. Every line describes what the code does, so change it when the data model or the
  deletion changes, and move its `UPDATED` date. The reCAPTCHA entry shows only with App Check
  set up; a ThenToMeet without Firebase gets one short paragraph. The contact line comes from
  `PUBLIC_CONTACT_EMAIL` (`lib/contact.ts`) and is left out when that's unset: **the user has to
  set it** (I didn't put their address on a public page unasked). Linked from the Settings menu
  and the start page's footer; indexable (`hooks.server.ts`). It names Vercel as the host. Not
  legal advice, and I said so.
- **Delete account** (Settings menu, under Sign out) opens `ui/DeleteAccountDialog.svelte`,
  which counts what the account has (`accounts.holdings`) and says it before the button.
  `accounts.deleteAccount()` asks Google to confirm who it is first
  (`reauthenticateWithPopup`: Firebase refuses to delete an account that hasn't signed in
  lately, and finding that out with the data gone would leave an empty account), then
  `deleteAccountData` (`events/account.ts`), then `deleteUser`. `accounts.closing` stops
  `userData` saving anything back meanwhile. A failure part-way says so and can be retried.
- **What `deleteAccountData` does** (all of it allowed by the rules as they were): deletes the
  events the account owns, with everyone's times (my choice; the dialog gives the count and
  says to transfer an event first to keep it); in other people's events steps down as admin and
  removes the entries the account added; deletes `users/{uid}` and its `events`. **What it
  leaves**: a name the account took over (`claimed`, or kept under an import's key), which was
  the event's first and still carries the uid; short links (no owner recorded); the uid in
  `memberUids` of an event where such a name stays or that the account once owned and handed
  on. The privacy page says the first two.
- Tests: `rules-tests/account.test.ts` (against the emulator), `state/accounts.delete.test.ts`
  (the order of the steps and each failure), `lib/contact.test.ts`. Not exercised: Google's
  re-sign-in window itself (the preview pane blocks pop-ups; the dialog showed the error and
  deleted nothing).
- Python on this machine reads and writes cp1252 by default: an edit script that inserts a
  curly apostrophe writes a byte that isn't UTF-8. Use `PYTHONUTF8=1` and `encoding='utf-8'`.

## UI placement rule (the user's "single purpose" rule)

Controls live with what they act on. Actions on people go in the selection card's Manage section
(`SelectionManage.svelte`); event-level admin goes in the owner-only header `ManageMenu`; the
Add-your-times dialog is only for your own name, password and times. The user rejected admin controls
inside that dialog. Apply this to every new control (see memory `feedback-single-purpose-ui`).

## Gotchas learned the hard way

- **The working copy is CRLF** (git `core.autocrlf=true`, index is LF). `npx prettier --write src`
  flips every file to LF and makes ~40 untouched files look modified. Format only files you changed.
  `git diff --name-only` shows the real changes; `git status` may show extra stat-noise entries.
- Scripts that match multi-line strings in existing files silently fail against CRLF. Use the Edit
  tool for those. Backslashes (`\s`, `\u...`) and apostrophes get mangled when passed through shell
  heredocs / `node -e`; write such scripts with the Write tool into the scratchpad, then run them.
- Never import from `$lib/server/*` in client code (use `import type` only where needed).
- Server-rendered pages always render signed-out (Auth lives in the browser). Don't put per-user state
  in global singletons that SSR would share across requests.
- A signed-in user who chose the light theme sees a brief dark flash while settings load. Accepted.
- `src/lib/server/og/heatmapImage.test.ts` ("fits long days...") can time out (5s) when the machine is
  busy (e.g. while the emulator runs). It passes when rerun alone. Not related to this work.
- `.env` holds the user's real web config. Leave it alone.

## Not built yet (suggested order)

Done since the last handoff: the picker's touch mode (tap marks on release; "Drag to paint" toggle) and sticky headers (the grid scrolls inside its own box),
**Update from When2Meet** (`planResync` in `model.ts`, `resyncWhen2Meet` in `manage.ts`, owner menu),
**Transfer ownership** (`transferOwnership`, `TransferDialog`; needs no rules change: owners can already
update their event), and stale recents (an event found missing is dropped from the account's recent
list when it's opened, when it's deleted while open, and, for ThenToMeet IDs, on sign-in via
`findMissingEvents`, since replaced by `peekEvents`). Tests: `syncTransfer.test.ts` (rules), `planResync` in `model.test.ts`,
`recent.test.ts`, and the new cases in `app.live.test.ts`.

1. Co-owners were replaced by
   **admins** (user's choice, 2026-10-05; see below). A transfer only checks in the client that the new owner responded; the rules would let
   an owner write any `ownerId`, which is within the "not particularly tight" stance.
2. Re-sync never removes people who left the poll, and a poll whose slot length or weekly/dated kind
   changed is refused. It only adds the poll's new times.
3. Per-account limits (how many events someone can create, how much a user document can hold) can't be
   enforced without a server; the limits below are per event.

## Admins

The user asked for admins instead of co-owners: "every control other than the owner's ability to
delete the event". Since an admin who could transfer the event could take it and then delete it,
transferring and choosing admins also stay with the owner; an admin can step down.

- Data: `adminUids` on the event (missing = none), carried to `W2MEvent.adminUids` by `toEvent`.
  `sameContent` compares `ownerId` and `adminUids`, so live updates redraw when they change.
- Rules: `managesData()` (owner or admin) replaces the owner checks on response create/delete and
  secret delete. Event updates: `adminUpdates()` lets an admin change anything but `ownerId`, and
  `adminUids` only by removing themselves. Event delete is still owner-only.
- Client: `setAdmin` in `manage.ts` (checks the person responded and isn't the owner),
  `accounts.administers()` / `manages()`. `deleteEntry` keeps admins in `memberUids`; a transfer to an
  admin takes them off `adminUids`.
- UI: **Make admin / Remove admin** in `SelectionManage` (owner only; one selected person with a uid);
  `ManageMenu` shows to admins with Update from When2Meet and **Step down as admin…**; Transfer and
  Delete are owner-only. `PeoplePanel` labels the Owner and Admins.
- Tests: `rules-tests/admins.test.ts`.

## Abuse limits and read costs

- `firestore.rules`: a new event's fields are checked for type and size (`validNewEvent`). An event holds
  at most 500 people (`MAX_RESPONSES` in `model.ts`, the literal 500 in the rules) unless its owner adds more.
- **Joining is atomic.** A non-owner's new response must have `personId == event.nextPersonId`, the event
  update in the same write must move `nextPersonId` and `responseCount` up by exactly one, and its
  `lastJoin` must be that response's key (`joins()` / `joinsWithResponse()`). So counters can't move
  without a response, a batch can't add several responses for one bump (each key must equal the single
  `lastJoin`), and the cap can't be dodged or lowered by a visitor. The owner is exempt (imports,
  resync, adding people past the cap). Edits only touch `updatedAt`.
- **Concurrent joins**: the loser of a race holds a stale `nextPersonId`, which the rules refuse as a
  permission error rather than a retry; `submitResponse` retries a refused join a few times
  (`JOIN_RETRIES`). Password failures (`locked`) are not retried.
- The client says "This event is full" before asking the rules (`InvalidInput`).
- **Rules tests**: hand-written writes that used to create a response alone now go through
  `joinBatch` in `rules-tests/helpers.ts`, so a denial is for the reason the test names. Keep using it.
- **Reads**: a native event opens by following it (`#openNative` in `app.svelte.ts`): the listener's
  first snapshot is the load, so a visit costs one read per response instead of two. If the listener
  can't start or stalls (15s), it falls back to a plain read and polling. `watchNativeEvent` ignores
  cache-only first snapshots. `refresh()` is a no-op while live. A copy handed over by the server (first
  page load) is followed afterwards. The server caches ThenToMeet reads for 30s
  (`server/events/load.ts`) so a page and its preview image share one read; the page itself asks to
  re-read (`reread`) so someone who just saved doesn't get an older copy.
- Still true: a load reads every response, and the cap is what bounds that (500 reads).

## Home dashboard

The start page used to be the intro plus two short lists. Anyone with a recent event, or (signed in)
any event of their own, now gets `components/home/Dashboard.svelte` instead; first-time visitors still
get the intro. `Landing.svelte` decides, and shows neither until it knows which (2026-12-06): the
main area stays empty until Firebase has said who's signed in and, for an account, its recent list
and its own events have both been read (`recent.loaded`, `dashboard.readFor`), or 4 seconds pass.
Guessing either way flashed the wrong view on refresh, and the user reported both. The server
can't know who's signed in, so with Firebase configured the intro is server-rendered hidden.

**Creating an event is the primary action on both views (2026-12-06).** The user: "ThenToMeet no
longer stresses When2Meet, so creating your own event should be the primary action on the home page
now." "Create an event" / "New event" is the one filled button; the When2Meet field sits under it
with a visible label and an outlined button (`LinkInput`'s `quiet` and `label`), and no longer takes
focus when the page loads. The event switcher's popover keeps the filled button and the focus:
importing is all it's for.

- **Cards** (recent events, 6 then "Show all"): dates, when opened, a mini heatmap (a column per day,
  a cell per hour, themed like the real one), the next best time with who it works for and how
  many more, people, "N new", Owner/Admin, "You haven't added your times", "When2Meet". The header
  line totals what needs a look. Signed out, a banner says the list only lasts the visit.
- **More of your events**: the account's ThenToMeet events (`listEventsFor`, owner/admin/responded)
  that aren't already a card, as rows.
- **Overview** (`analysis/overview.ts`): built in `app.overview` from the event as the viewer has it
  set up (roles, group, length, meetings a week, zone), skipped while "only selected" narrows the view.
  `persist()` hands it to `recent.describe`, which keeps it on the recent item and queues it with the
  rest of the per-event data, so it costs no extra write. Times already passed are left out (dated
  polls) and filtered again when shown. `readOverview` validates it on the way back in.
- **No extra reads for the cards.** The overview rides along with the recent list's own query.
  "N new" compares the overview's `responses` with `recent.pulses[id].responseCount`, which comes from
  event documents read anyway: the sign-in check for deleted events (`peekEvents`, which replaced
  `findMissingEvents` and now also sums up what it reads), the account's list, and the open event
  itself (`pulseOf` in `recent.remember`). Counts younger than 2 minutes aren't read again.
- **Fewer reads for the account's list**: it was 50 documents on every visit to the start page, and
  is now 20 (`YOURS_MAX`), at most every 2 minutes (`dashboard.refresh`).
- A When2Meet poll left on a recent list from before polls had to be imported keeps its card as of
  the last visit, marked "import to open". Events opened before this shipped show a placeholder
  until opened again.

## UX round (2026-12-02, no rules or data change)

- **No responses is a state of its own.** An event nobody has answered used to fall through to the
  nearest branch everywhere: best times said "Everyone is skipped", the heatmap showed a `0 … 0
available` legend over a blank grid, and People led with group and selection controls for nobody.
  Now `components/main/NoResponses.svelte` says so and hands over the link (`share/invite.ts`:
  the bare `/?e=<id>`, none of the sharer's setup). It sits over the empty grid where the heatmap
  shows, and in Best times where it doesn't. A When2Meet poll gets "Open on When2Meet" instead.
- **Create form.** The submit button was `disabled` with no reason when only the name was missing.
  It's `aria-disabled` now; `missing` in `routes/new/+page.svelte` names what's left (name, days,
  hours) and a press moves focus there. The form is `novalidate`: `create` does the checking.
- **Others' times while adding yours.** `AvailabilityPicker` takes `others` (counts per slot, minus
  whoever is being edited) and draws the heatmap's color as a bar down each cell's left edge. The
  cell states only set `background-color`, which is what leaves the bar (a background image) alone.
- **People start folded below `lg`**, tablets included (`startOpen={layout.sideColumn}`), so the
  heatmap and best times lead wherever People has no column of its own.
- **Copy reminder** on a ThenToMeet event used to say "on When2Meet" and link
  `when2meet.com/?<native id>`. `buildReminder` takes the event's own link for those.
- The header's dot before the timezone is hidden when the timezone wraps to its own line
  (`zoneShift` in `EventHeader`; it's drawn shifted rather than laid out, so it can't flicker).
- The start page's "Create your own" text link is a "Create an event" button.

## Tour (2026-12-05, no rules change)

A walkthrough of an open event: the page dims but for the part a step is about, with a card beside
it (Next / Back / Esc, arrow keys).

- **Offered, not forced.** `components/tour/TourOffer.svelte` is a banner across the top of an open
  event (the workspace grid's `offer` row, empty otherwise) for anyone who hasn't taken or declined
  it. It was a card in the bottom corner first; the user found that too easy to miss. It never
  starts by itself: most visitors open a link to add their times. **Settings → Take the tour**
  replays it; from the start page that opens the demo event first (`tour.start` / `tour.arrived`).
- **"Seen" is kept in two places, and either is enough.** The account: `users/{uid}.toured`
  (`readSettings`), loaded in `syncAccount` → `tour.settle`. The browser: `localStorage`
  `ttm:toured` (`state/tourMemory.ts`), so someone who never signs in is asked once, not every
  visit. Each catches the other up in `settle`. The legacy migration doesn't touch the key.
- **Steps** are data in `ui/tour.ts` (`STEPS`), each naming a `data-tour` attribute in the page
  (`respond`, `person`, `groups`, `heatmap`, `length`, `results`, `share`). A step whose target
  isn't on screen is left out (no heatmap on a phone, no "add your times" on a When2Meet poll), and
  where two copies exist for different layouts the visible one is used. To add a step, add the
  attribute and an entry. `Section`'s `tour` prop marks its fold button (`data-tour-toggle`) so the
  tour can open People on narrow screens; it folds it back when it ends.
- `components/tour/Tour.svelte` is a full-window modal `<dialog>` (focus stays in the card, the page
  is inert, Escape ends it, and Workspace's own Escape handling already steps aside for an open
  dialog). It re-measures the target every frame, so scrolling, resizing and live updates are
  followed. `highlight` and `place` in `ui/tour.ts` are pure and tested (`tour.test.ts`).

### Claiming times and the admin part (2026-12-08, no rules change)

- **A `data-tour` attribute can name several steps**, with spaces between (`find` matches with
  `~=`). That's also how a step is kept for the people it applies to: the page only names it for
  them, and a step nobody names is left out like any other missing target.
- **`claim` takes the place of `respond`** on an imported poll for someone the app can't place yet
  (`RespondCard`: `event.importedFrom && !you`). It says how a name that came over from When2Meet
  becomes yours: Add your times, the same name, save; signed in, `submitResponse` ties it to the
  account. The respond dialog says so too, under the name, when a signed-in user has typed a name
  with no account on it ("Saving ties them to your account").
- **`ADMIN_STEPS`** are the owner's and admins' controls: `admin-remove` (everyone who manages)
  and `admin-choose` (owner) on the selection row (`SelectionBar`), then `admin-update` (imported
  polls), `admin-owner` (owner) or `admin-leave` (admin) on the Manage button (`ManageMenu`).
  Someone who manages the event is offered them on the tour's last step ("Tour admin controls",
  which appends them to the same run), and **Manage → Tour admin controls** runs them alone
  (`tour.startAdmin`, which doesn't count as having taken the tour). Nothing is offered where
  there's nothing to manage (the demo, someone else's event).

## Importing a poll again (2026-12-08, no rules change)

A copy's ID comes from the account and the poll (`importedEventId`), so a poll imported again after
its copy was deleted gets the same ID, and `users/{uid}/events/{id}` from the old copy was read as
the new one's. Its `prefs.seen` was empty by then (the live listener watched the responses go
before the event did), so everyone in the new copy was marked New. `ImportView` now calls
`userData.dropEvent(id)` after an import that created the copy: it deletes that document, forgets
what was queued and known for it, and stops a write already on its way out (`drops`). Also there:
the look-up for an existing copy no longer opens one while an import is still writing it.

## Where else the context lives

- `README.md`: "Accounts and Firebase" section (data model, setup, creating events, passwords, owner
  controls) and "Checks" (rules tests).
- Claude memory (project): `thentomeet-firebase-accounts.md`, `thentomeet-v2-direction.md`,
  `feedback-windows-line-endings.md`.
- Tests worth reading first: `rules-tests/passwords.test.ts` and `manage.test.ts` (attacks, the
  change flow, and adding or removing a password being refused), `src/lib/events/store.submit.test.ts` (join/edit/password flows against a
  fake), `src/lib/state/app.live.test.ts` (live updates), `migrate.test.ts`, `userData.test.ts`.
