# Dispatch for iPhone

Answer agents, watch runs and merge work from your phone, through the hosted
relay. No VPN, and no Dispatch token on the phone. The design is in
`docs/specs/2026-11-06-remote-access-design.md`.

## Run it

You need Xcode for a device or simulator build.

```sh
pnpm install
pnpm --filter "@dispatch/mobile^..." run build   # @dispatch/client and @dispatch/remote
cd apps/mobile
pnpm ios                                         # expo run:ios
```

To check the app bundles without Xcode (CI runs this on every PR that touches
the app or a package it uses):

```sh
moon run mobile:build                            # expo export for iOS into dist/
```

The colours come from the desktop's tokens. After changing
`packages/ui/src/styles/tokens.css`, regenerate them (a test fails until you
do):

```sh
moon run mobile:theme
```

Then pair: on the Mac open Dispatch › Settings › Devices and choose **Show
code** under iPhone (or run `dispatch phone pair` in your project), and scan the
code from the app. A phone can pair with several Macs and switch between them in
Settings. Until the hosted relay is up, run one locally and point the daemon at
it:

```sh
bun run apps/remote-relay/src/main.ts                # listens on :8080
DISPATCH_REMOTE_RELAY=ws://<your-mac's-ip>:8080 dispatchd
```

## What it does

- **Needs you:** tool approvals, scope requests, questions, and the Overseer's
  proposed actions. The tab's badge counts them.
- **Runs:** the tasks ready to start, each with Start, then live runs, each with
  its log. **New** writes a task: the first line is its title, and Save and
  start runs it straight away.
- **Board:** from the Runs tab, every task by status, read-only. A card opens
  its newest run.
- **A run:** Stop (the agent finishes its step and commits) or Cancel while it
  is live; once finished, Merge, Open PR, Send back with a note for the agent to
  pick up, or Discard; Archive takes a finished run off the Runs list.
- **Overseer:** the Mac's current Overseer conversation, streaming as it writes,
  with cards to confirm its actions and allow its tool calls. The tools it ran
  fold behind one line; tap it to see them.
- **Review:** the merge queue, with Remove and (for a merge held on your
  checkout) Try again; then finished runs to merge or discard, with Merge all
  when there are several; then what the queue merged or failed lately.
- **Settings:** Tasks, Board, Milestones and Docs to browse; the Mac in use and
  how the link is doing, switching between paired Macs, pairing another and
  forgetting one; notifications; appearance, the tab the app opens on, haptics,
  and whether the Runs tab lists archived runs; help (report a problem on
  GitHub, share diagnostics to paste into a report, reset settings); and the
  app's version, build, iOS version and relay.
  - **Tasks:** every task, searchable, as Open, Done or All. A task shows its
    description, runs and comments; you can comment, start a ready task, or mark
    a draft ready.
  - **Milestones:** each fan-out's state, what has landed and what it spent. A
    milestone lists its tasks wave by wave, with Start, Pause, Resume and Stop.
  - **Docs:** team docs, your own, or the unreviewed ones, with search. A doc
    reads a page at a time, with Mark reviewed when it has changes.

When the Mac is asleep or Dispatch is not running there, every screen says so in
one banner that names the Mac and keeps its last data on screen. The app
reconnects on its own, and at once when it comes back to the front.

## Notifications

Turn them on in Settings › Notifications; iOS asks for permission then, not at
first launch. You choose what to hear about: an agent needs you, a run fails, a
run is ready for review. Several at once arrive as one notification, and a tap
opens what it was about. Notifications never show a tool's input or a question's
text, since they appear on the lock screen.

All of them are local notifications for now: Apple's push service needs a paid
developer account, so there is no `aps-environment` entitlement and the app
signs with a free Personal Team.

- **App open or just closed:** the daemon's event stream says when decisions or
  runs change, and the app looks for news straight away (`src/news.ts`).
- **App closed:** iOS wakes the app now and then (at least 15 minutes apart, at
  times iOS picks) to connect through the relay and look (`src/background.ts`).
  It does not run in Low Power Mode, with Background App Refresh off, or after
  the app is swiped away.

What counts as news is in `src/notify.ts`, and matches the daemon's notifier
(`packages/server/src/mobile/notifier.ts`), which will send real push once the
app can receive it. The phone keeps a small baseline per Mac in the keychain;
the first look at a Mac only seeds it. Pairing keys and settings are kept "on
this device, after first unlock" so the background check can read them while the
phone is locked.

Notifications and the background check are native modules, so a build from
before them needs rebuilding (`pnpm ios`, or `bash scripts/iphone.sh`).

## Send a page from Safari

Until the app has its own share extension, an iOS Shortcut can send a page into
a new task. Make a shortcut that shows in the share sheet, takes Safari web
pages, and opens this URL, with each value URL-encoded:

```text
dispatch-remote://task/new?title=<page title>&url=<page URL>
```

`text=<anything>` works too. The link only fills in the New task screen. Nothing
is saved or started until you tap.
