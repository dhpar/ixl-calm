# IXL Calm

A local, low-arousal skin for [IXL](https://www.ixl.com) — built for one kid who finds
the default interface overwhelming, not for the world.

It hides the pressure mechanics (timer, score that drops, question counters, failure
sounds), flattens the visual noise, uses a readable font, and gives the question room
to breathe. A second phase adds a hint ladder that never reveals the answer.

## Charter — what this will never do

These are not preferences. They are the lines that make this okay to build:

1. **Never shows the answer.** No solved values, no auto-fill, no auto-submit.
2. **Never touches input values or form submission.** It only reads and restyles.
3. **No network.** The extension makes zero HTTP requests. Fonts are bundled.
   Nothing about her or her work leaves the laptop.
4. **No credentials.** It never reads, stores, or transmits logins or account data.
5. **Not distributed.** Personal use only. Not published to the Chrome Web Store.
6. **Uninstall = IXL as it was.** Every change is scoped to `html.ixlcalm-on` and
   disappears the moment the extension is disabled.

## What v1 does

| Feature | Behaviour |
| --- | --- |
| Timer | Hidden |
| SmartScore | Replaced by a **freeze-forward "Goal: 60"** bar. It fills on correct answers and *holds* on wrong ones. Shows "Goal reached — you can stop here" once reached. |
| Question counters | Hidden |
| Failure sound | All IXL audio muted by default |
| Gradients / shadows / animation | Removed |
| Font | Lexend or Atkinson Hyperlegible (she picks from the popup preview) |
| Question text | Sentences spaced out, numbers/units/comparison words accented, the ask emphasised |
| Read aloud | Keeps IXL's own read-aloud behaviour (it reads the math correctly) but hides IXL's icon and shows a quiet speaker after the question text, right-aligned. Clicking it triggers IXL's control. Falls back to browser speech when IXL has no control. |
| Feedback wording | IXL's "Sorry, incorrect" / "Try again" / "Please enter an answer" copy softened via a config map; explanations are left intact |
| Popup flow | Auto-dismiss is available but **off by default** — dismissing the explanation would remove the teaching moment |
| Assignment list | Typography, spacing and colour only — nothing functional is hidden |

Deliberately **not** in v1: streaks, points, confetti, "keep going!" nags, or any new
pressure mechanic. Low arousal is the feature.

## Install (Windows, Chrome)

1. Open `chrome://extensions`.
2. Turn on **Developer mode** (top right).
3. Click **Load unpacked** and select this folder's `extension/` directory.
4. Use a dedicated Chrome profile for IXL if you can (see `tools/open-profile.ps1`),
   so the extension never affects normal browsing.

Chrome may disable unpacked extensions after a restart or update; re-enable it on the
same page. That is normal for developer-mode extensions.

`tools/open-profile.ps1` launches Chrome with an isolated profile so this never touches
your normal browsing.

## Development

```powershell
npm install
npm test          # jsdom smoke test: timer hidden, score bar freezes, question accented
powershell -ExecutionPolicy Bypass -File tools/install-hooks.ps1
```

### Edit cycle

Manual:

1. Change files.
2. `chrome://extensions` → reload **IXL Calm**.
3. Reload the IXL tab.

Auto (dev convenience):

1. Run `node tools/dev-reload.mjs` in a terminal and leave it running.
   It should print `extension connected` once the popup setting is on.
2. In the IXL Calm popup, turn on **Dev auto-reload**.
3. Save a file — the watcher tells the extension to reload itself, then open
   `ixl.com` tabs refresh automatically.

This is localhost-only, off by default, and not required for normal use. If the watcher
isn't running, nothing happens. The first time you enable it you still have to reload
the extension once by hand, because the reload mechanism itself lives in the extension.

`main` is protected: the hook in `.git/hooks/pre-commit` refuses commits on `main`.
The versioned copy lives in `.githooks/pre-commit`; run `tools/install-hooks.ps1` after
cloning.

## Using it

- Click the puzzle-piece icon → **IXL Calm** for settings.
- Change font / sound / calm mode there. Reload the IXL tab after changes.
- The page itself only ever gets **two** quiet controls: the read-aloud speaker and
  (in v2) the "Need a hand?" button. Settings stay in the popup.

## When IXL changes and something stops working

Everything selector-related lives in **one file**:

```js
extension/content/selectors.js
```

Open IXL with debug on (`?calmDebug=1` in the URL, or the popup toggle). A panel in
the bottom-left lists every rule:

- green `✓` + count = matched
- red `✗` = matched nothing, needs a new selector

Alt+Click any element on the page to log a ready-to-paste selector to the console.
See `docs/selectors.md` for the full workflow.

## Layout

```shell
extension/
  manifest.json
  content/
    selectors.js     <- the only file you edit when IXL renames things
    content.js       <- orchestrator (fail-open, no network)
    mute-main.js     <- main-world audio blocker
    skin.css         <- the calm skin
  popup/
    popup.html|css|js
  assets/fonts/      <- bundled WOFF2 (Lexend, Atkinson Hyperlegible)
docs/
  selectors.md
tools/
  open-profile.ps1
```

## Branch model

`main` is protected by a local pre-commit hook (`.githooks/pre-commit`) and is meant to
stay a clean, working baseline. Do work on branches:

```powershell
git switch -c feat/<thing>
```

## Open questions (answered by real use)

1. **Does 60 stick?** If an assignment stays complete once she hits 60, the frozen bar
   is truthful forever. If it needs ≥60 at submit time, the bar needs a small "current"
   indicator. Watch during the first week.
2. **Question text type.** Word problems are assumed to be real text. If some skills
   render questions as images/MathJax, the accent layer won't apply there (the skin
   still will).

## Roadmap

- **v1.1** — tune selectors against the live page; soften the assignment list further.
- **v2** — "Need a hand?" panel with 3-step, skill-keyed hint ladders authored at build
  time (zero runtime cost) and reviewed before shipping.
- **v2.5** — better text-to-speech voices (Windows/Edge "Natural" voices, then possibly
  a local neural voice).
