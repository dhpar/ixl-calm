# Changelog

## 0.1.0 — unreleased

### Added
- Manifest V3 extension scoped to `https://*.ixl.com/*`.
- Calm skin: flat palette, bundled Lexend / Atkinson Hyperlegible, spacing,
  animation and gradient removal.
- Timer and question-counter hiding via the selector map.
- Freeze-forward "Goal: 60" bar replacing the SmartScore readout.
- All IXL audio muted (main-world `HTMLMediaElement.play` guard).
- Question focus layer: sentence spacing, number/unit/comparison-word accents,
  emphasised ask, read-aloud speaker button.
- Popup with calm-mode, font A/B preview, sound and debug toggles.
- Selector map with text fallbacks, debug overlay and Alt+Click selector probe.
- Question text targeted via IXL's `.audioContentWrapper` (read-aloud wrapper), so
  multi-div word problems are handled without hashed class names.
- Read-aloud button re-binds when the question element is replaced.
- Prefer IXL's native `.practice-audio-button.qg3-audio-button` for read-aloud; its
  element stays in the DOM (hidden) and receives a proxied click, so IXL's React
  renderer never has a node moved out from under it.
- Read-aloud control is our own quiet button, placed after the question text and
  right-aligned, with IXL's speaker icon cloned into it.
- Wrong-answer feedback scoped under the practice container with id-level
  specificity, plus a text fallback — the question itself is never dimmed.
- Configurable copy softening (`copyReplacements`) for incorrect / empty-answer
  messages, preserving the explanation text around the match.
- Opt-in `autoDismiss` flow hook (disabled by default; button selector required).
- Dev-only auto-reload: `tools/dev-reload.mjs` watches `extension/` and, when the
  popup's "Dev auto-reload" is on, reloads the extension and open IXL tabs. The
  watcher sends a 20s heartbeat so the MV3 worker stays connected, and a
  content-script watchdog refreshes the page if the extension is reloaded.
- Local pre-commit hook that blocks commits to `main`.
