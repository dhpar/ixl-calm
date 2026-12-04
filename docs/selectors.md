# Updating selectors when IXL changes

All matching lives in `extension/content/selectors.js`. Nothing else should need to
change when IXL renames a class.

## Known-good selectors (checked against live IXL)

| Thing | Selector | Notes |
| --- | --- | --- |
| Question text | `.audioContentWrapper` | IXL's own read-aloud wrapper. A word problem is often split across several child `div`s; the wrapper contains all of them, so the accenting pass can handle each sentence. Prefer this over any hashed `question…` class. |

Because the question lives in the read-aloud wrapper, the extension never needs to guess
which inner `div` holds the prompt — accent every text node inside the wrapper.

## Read-aloud control

`div.practice-audio-button.qg3-audio-button` is IXL's own listener. We **never move it**:
IXL renders this page with React, and moving a managed node can break its next update.
Instead:

1. Clone its `<svg>` into our own `.ixlcalm-speak` button.
2. Insert our button with `questionEl.insertAdjacentElement('afterend', …)`, so it
   lands after the question text. `margin-left: auto` right-aligns it.
3. Add `.ixlcalm-audio-native` to IXL's button; CSS hides only that element.
4. On click, our button calls IXL's `button.click()` synchronously, preserving the
   user gesture so IXL's audio still plays.

If IXL re-renders and loses the marker class, the next mutation pass re-adds it. If
no native button exists, our button falls back to `speechSynthesis`.

## The debug overlay

Turn it on either way:

- add `?calmDebug=1` to any IXL URL, or
- open the IXL Calm popup and tick **Debug overlay**.

A panel appears bottom-left with one line per rule:

```
IXL Calm — selectors
✓ Time elapsed / timer — 1
✗ SmartScore readout — 0
✓ Current question text — 2
```

- **✓ with a count** — the rule found something.
- **✗ with 0** — the rule found nothing. That feature is silently doing nothing.

Matched elements get a green outline on the page.

## Finding a new selector

1. With debug on, hover the element you care about.
2. **Alt+Click** it.
3. The DevTools console prints:
   - `[ixl-calm] element:` the DOM node
   - `[ixl-calm] suggested selector:` e.g. `div.smartScoreValue__xyz`
4. Copy that selector into the matching rule's `css` array, **first**, and reload.

If the class name looks like a build hash (`smartScore__a1b2c3`), prefer a stable
attribute instead: `[data-testid="..."]`, `[aria-label="..."]`, or a `text:` regex.
Class hashes change on every deploy; `data-testid` and visible text usually don't.

## Rule format

```js
{
  id: 'timer',                       // unique, shown in the debug panel
  label: 'Time elapsed / timer',     // human description
  action: 'hide',                    // hide | quiet | score | question
  css: ['[class*="time-elapsed"]'],  // priority-ordered selectors
  text: /time\s*elapsed/i,           // optional fallback on visible text
  maxText: 40                        // ignore elements with longer text
}
```

### Actions

| Action | Effect |
| --- | --- |
| `hide` | `display: none` while calm mode is on |
| `quiet` | dims and desaturates instead of hiding |
| `score` | parsed as the SmartScore, drives the Goal: 60 bar |
| `question` | gets the reading treatment + read-aloud button |

### Text fallbacks

`text:` is tested against **short** element text (`maxText` guards this). It finds
leaf-ish elements first, so a `text: /time elapsed/i` rule usually lands on the label
inside the timer, not the whole header. Keep `maxText` small for labels.

## Changing IXL's wording

`selectors.js` → `copyReplacements`:

```js
copyReplacements: [
  { match: /Sorry,?\s*(?:that'?s\s*)?incorrect\.?/i, replace: 'Not quite.' },
  { match: /Try again\.?/i, replace: 'Have another go when you are ready.' }
]
```

- Each entry is a **regex + replacement** applied to page text nodes only.
  Inputs, textareas, scripts and the extension's own UI are skipped.
- Text around the match is preserved, so `"Sorry, incorrect. Here's why…"` becomes
  `"Not quite. Here's why…"` — the explanation is untouched.
- `softenCopy: false` disables the whole pass.
- If a message is split across several elements, a single text node may not contain
  the full phrase. Tell me the sentence and I'll widen the rule.

## Changing the flow (auto-dismiss)

Off by default, and it should stay off for anything that teaches:

```js
autoDismiss: {
  enabled: false,
  button: '',      // Alt+Click the dismiss button, paste the selector here
  delayMs: 1200
}
```

Only consider this for a **non-teaching** popup, e.g. "please enter an answer". If you
enable it for the explanation modal, she loses the worked explanation — and clicking
IXL's buttons is automation, which the charter deliberately keeps to a minimum.

If the popup lives inside an iframe, text replacement won't reach it. Say so and we'll
add `all_frames: true` to the manifest (at the cost of the skin applying inside frames).

## Sanity checklist after editing

1. Reload the extension on `chrome://extensions`.
2. Reload the IXL tab.
3. Debug panel: every rule you care about shows a green count.
4. Wrong-answer sound is silent; timer gone; goal bar visible and moving forward only.
5. The question is still readable and the answer input still works.

If something looks broken: toggle **Calm mode** off in the popup. IXL should look
exactly as it normally does. That is the fail-open guarantee.
