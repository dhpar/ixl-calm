/*
 * IXL Calm — content orchestrator (isolated world)
 * ------------------------------------------------------------------
 * Design rules this file obeys:
 *   1. Fail open. Every feature is wrapped in try/catch. A broken selector
 *      means "feature does nothing", never "IXL is broken".
 *   2. Never touch input values, never submit, never preventDefault.
 *   3. No network. Only chrome.storage.local and the bundled fonts.
 */

(() => {
  'use strict';

  const CONFIG = window.IXLCalmSelectors || { rules: [] };
  const RULES = Array.isArray(CONFIG.rules) ? CONFIG.rules : [];
  const GOAL = Number(CONFIG.goalScore) || 60;

  const DEFAULTS = { enabled: true, font: 'lexend', sound: true, debug: false };
  const HTML = document.documentElement;

  const state = {
    settings: { ...DEFAULTS },
    scores: {},
    path: location.pathname,
    maxScore: 0,
    scoreEl: null,
    debug: false,
    hits: new Map(),
    timer: 0
  };

  const log = (...args) => {
    if (state.debug || state.settings.debug) console.debug('[ixl-calm]', ...args);
  };

  const escapeHtml = (value) =>
    String(value).replace(/[&<>"']/g, (ch) => (
      { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[ch]
    ));

  const textOf = (el) => (el && (el.innerText || el.textContent) || '').replace(/\s+/g, ' ').trim();

  /* ---------------------------------------------------------------- storage */

  const saveScores = () => {
    try { chrome.storage.local.set({ scores: state.scores }); } catch (e) { log('saveScores failed', e); }
  };

  /* ------------------------------------------------------------- root state */

  const applyRoot = () => {
    const s = state.settings;
    HTML.classList.toggle('ixlcalm-on', !!s.enabled);
    HTML.classList.toggle('ixlcalm-font-lexend', s.font !== 'atkinson');
    HTML.classList.toggle('ixlcalm-font-atkinson', s.font === 'atkinson');
    HTML.setAttribute('data-ixlcalm-mute', s.sound ? 'on' : 'off');
    try {
      document.dispatchEvent(new CustomEvent('ixlcalm:mute', { detail: { muted: !!s.sound } }));
    } catch (e) { /* ignore */ }
  };

  /* --------------------------------------------------------------- matching */

  const passesFilters = (rule, el) => {
    if (!el || !el.isConnected) return false;
    if (el.closest('#ixlcalm-goal, #ixlcalm-debug, .ixlcalm-speak, .ixlcalm-debug-panel')) return false;
    const t = textOf(el);
    if (rule.maxText && t.length > rule.maxText) return false;
    if (rule.minText && t.length < rule.minText) return false;
    return true;
  };

  const findForRule = (rule) => {
    const found = new Set();

    (rule.css || []).forEach((selector) => {
      let list;
      try { list = document.querySelectorAll(selector); } catch (e) { return; }
      list.forEach((el) => { if (passesFilters(rule, el)) found.add(el); });
    });

    if (rule.text) {
      const nodes = document.body ? document.body.querySelectorAll('*') : [];
      let seen = 0;
      for (const el of nodes) {
        if (++seen > 5000) break;
        if (el.children.length > 8) continue;
        if (!passesFilters(rule, el)) continue;
        if (rule.text.test(textOf(el))) found.add(el);
      }
    }

    return [...found];
  };

  /* ------------------------------------------------------------ score + bar */

  const parseScore = (el) => {
    if (!el) return null;
    const raw = textOf(el).replace(/\d{1,2}:\d{2}(?::\d{2})?/g, ' ');
    const match = raw.match(/(?<!\d)(\d{1,3})(?!\d)/);
    if (!match) return null;
    const value = parseInt(match[1], 10);
    return Number.isFinite(value) && value >= 0 && value <= 100 ? value : null;
  };

  const pickScoreElement = (elements) => {
    for (const el of elements) {
      if (parseScore(el) !== null) return el;
    }
    return null;
  };

  const ensureGoalBar = () => {
    let bar = document.getElementById('ixlcalm-goal');
    if (bar) return bar;
    bar = document.createElement('div');
    bar.id = 'ixlcalm-goal';
    bar.className = 'ixlcalm-goal';
    bar.setAttribute('role', 'progressbar');
    bar.setAttribute('aria-label', 'Goal progress');
    bar.setAttribute('aria-valuemin', '0');
    bar.setAttribute('aria-valuemax', String(GOAL));
    bar.innerHTML =
      '<div class="ixlcalm-goal-label">Goal: ' + GOAL + '</div>' +
      '<div class="ixlcalm-goal-track"><div class="ixlcalm-goal-fill"></div></div>';
    return bar;
  };

  const updateGoalBar = () => {
    if (!state.scoreEl) return;

    const current = parseScore(state.scoreEl);
    if (current === null) return;

    const stored = Number(state.scores[state.path]) || 0;
    const nextMax = Math.max(stored, current);
    if (nextMax !== stored) {
      state.scores[state.path] = nextMax;
      state.maxScore = nextMax;
      saveScores();
    } else {
      state.maxScore = stored;
    }

    const bar = ensureGoalBar();
    if (!bar) return;

    if (!bar.isConnected || bar.nextElementSibling !== state.scoreEl) {
      try { state.scoreEl.parentNode.insertBefore(bar, state.scoreEl); } catch (e) { log('bar insert failed', e); }
    }

    const fill = bar.querySelector('.ixlcalm-goal-fill');
    const label = bar.querySelector('.ixlcalm-goal-label');
    const pct = Math.min(100, Math.round((state.maxScore / GOAL) * 100));
    if (fill) fill.style.width = pct + '%';
    if (label) {
      label.textContent = state.maxScore >= GOAL
        ? 'Goal reached — you can stop here'
        : 'Goal: ' + GOAL;
    }
    bar.classList.toggle('is-met', state.maxScore >= GOAL);
    bar.setAttribute('aria-valuenow', String(state.maxScore));

    // Only hide the real score once a replacement is actually on screen.
    state.scoreEl.classList.add('ixlcalm-score-hidden');
  };

  /* ------------------------------------------------------ question decoration */

  const TOKEN_SOURCE =
    String.raw`(\$?\d[\d,]*(?:\.\d+)?(?:\s*\/\s*\d+)?\s*%?)` +
    String.raw`|\b(how many|how much|what is|what fraction|which|each|per|every|total|` +
    String.raw`altogether|more than|less than|fewer than|at least|at most|remaining|` +
    String.raw`left over|difference|sum|product|quotient|ratio|unit rate)\b`;

  const SKIP_TAGS = new Set([
    'SCRIPT', 'STYLE', 'NOSCRIPT', 'TEXTAREA', 'INPUT', 'SELECT', 'OPTION',
    'BUTTON', 'CODE', 'PRE', 'SVG', 'CANVAS', 'MATH', 'IMG', 'AUDIO', 'VIDEO'
  ]);
  const ASK_WORDS = /^(how many|how much|what is|what fraction|which)$/i;

  const wrapTextNode = (node) => {
    const text = node.nodeValue || '';
    if (!text.trim()) return;

    const re = new RegExp(TOKEN_SOURCE, 'gi');
    let last = 0;
    let match;
    let fragment = null;

    while ((match = re.exec(text)) !== null) {
      if (!fragment) fragment = document.createDocumentFragment();
      if (match.index > last) fragment.appendChild(document.createTextNode(text.slice(last, match.index)));

      const span = document.createElement('span');
      span.className = ASK_WORDS.test(match[0]) ? 'ixlcalm-ask' : 'ixlcalm-em';
      span.textContent = match[0];
      fragment.appendChild(span);

      last = match.index + match[0].length;
      if (re.lastIndex === match.index) re.lastIndex += 1;
    }

    if (!fragment) return;
    if (last < text.length) fragment.appendChild(document.createTextNode(text.slice(last)));
    node.parentNode.replaceChild(fragment, node);
  };

  const walkText = (root) => {
    const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT, {
      acceptNode(node) {
        const parent = node.parentElement;
        if (!parent) return NodeFilter.FILTER_REJECT;
        if (SKIP_TAGS.has(parent.tagName)) return NodeFilter.FILTER_REJECT;
        if (parent.closest(
          '.ixlcalm-em, .ixlcalm-ask, .ixlcalm-speak, .ixlcalm-goal, .ixlcalm-debug-panel, ' +
          'button, [role="button"], .practice-audio-button, .qg3-audio-button, ' +
          '[contenteditable="true"], .MathJax, mjx-container, math, svg'
        )) return NodeFilter.FILTER_REJECT;
        if (!node.nodeValue || !/[0-9a-z]/i.test(node.nodeValue)) return NodeFilter.FILTER_REJECT;
        return NodeFilter.FILTER_ACCEPT;
      }
    });

    const nodes = [];
    while (walker.nextNode()) nodes.push(walker.currentNode);
    nodes.forEach(wrapTextNode);
  };

  let speakButton = null;
  let speakHost = null;

  // IXL ships its own read-aloud control. When it exists, use it (it knows how
  // to read the math) instead of adding a second speaker icon. We keep IXL's
  // element in place but hide it, and put our own control after the question
  // text; clicking ours clicks IXL's. Moving IXL's element in the DOM would
  // fight its React renderer, so we clone the icon and leave the original alone.
  const NATIVE_AUDIO = '.practice-audio-button.qg3-audio-button';
  const nativeAudio = () => document.querySelector(NATIVE_AUDIO);

  const SPEAKER_SVG =
    '<svg viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" ' +
    'stroke-width="2" stroke-linecap="round" stroke-linejoin="round">' +
    '<path d="M11 5 6 9H3v6h3l5 4z"/><path d="M15.5 8.5a5 5 0 0 1 0 7"/>' +
    '<path d="M18.5 5.5a9 9 0 0 1 0 13"/></svg>';

  const speakerIcon = () => {
    const native = nativeAudio();
    const svg = native && native.querySelector('svg');
    if (svg) {
      try {
        const clone = svg.cloneNode(true);
        clone.removeAttribute('id');
        clone.querySelectorAll('[id]').forEach((node) => node.removeAttribute('id'));
        clone.setAttribute('aria-hidden', 'true');
        clone.setAttribute('focusable', 'false');
        return clone;
      } catch (e) { log('could not clone speaker icon', e); }
    }
    const template = document.createElement('template');
    template.innerHTML = SPEAKER_SVG.trim();
    return template.content.firstChild;
  };

  const speak = (text) => {
    try {
      if (!('speechSynthesis' in window)) return;
      const synth = window.speechSynthesis;
      synth.cancel();
      const utterance = new SpeechSynthesisUtterance(text.slice(0, 1200));
      const voices = synth.getVoices() || [];
      const preferred =
        voices.find((v) => /natural|aria|guy|sonia|jenny|libby|michelle|google us english|samantha/i.test(v.name) && /^en/i.test(v.lang)) ||
        voices.find((v) => /^en/i.test(v.lang));
      if (preferred) utterance.voice = preferred;
      utterance.rate = 0.95;
      utterance.pitch = 1;
      synth.speak(utterance);
    } catch (e) { log('speak failed', e); }
  };

  const syncAudioProxy = () => {
    const native = nativeAudio();
    document.querySelectorAll('.ixlcalm-audio-native').forEach((el) => {
      if (el !== native) el.classList.remove('ixlcalm-audio-native');
    });
    if (speakButton && native) native.classList.add('ixlcalm-audio-native');
    HTML.classList.toggle('ixlcalm-audio-proxied', !!(speakButton && native));
  };

  const ensureSpeakButton = (questionEl) => {
    const placed =
      speakButton && speakButton.isConnected && speakHost === questionEl &&
      speakButton.previousElementSibling === questionEl;

    if (placed) {
      syncAudioProxy();
      return;
    }

    if (speakButton) {
      speakButton.remove();
      speakButton = null;
      speakHost = null;
    }

    const button = document.createElement('button');
    button.id = 'ixlcalm-speak';
    button.type = 'button';
    button.className = 'ixlcalm-speak';
    button.title = 'Read the question aloud';
    button.setAttribute('aria-label', 'Read the question aloud');
    const icon = speakerIcon();
    if (icon) button.appendChild(icon);

    button.addEventListener('click', (event) => {
      event.preventDefault();
      const native = nativeAudio();
      if (native) {
        try { native.click(); } catch (e) { log('native read-aloud failed', e); }
        return;
      }
      speak(textOf(questionEl));
    });

    try { questionEl.insertAdjacentElement('afterend', button); } catch (e) { return; }
    speakButton = button;
    speakHost = questionEl;
    syncAudioProxy();
  };

  const decorateQuestion = () => {
    const questions = [...document.querySelectorAll('.ixlcalm-question')];

    questions.forEach((el) => {
      const text = textOf(el);
      if (text.length < 8 || text.length > 2000) return;
      if (!/[0-9]/.test(text)) return;

      if (el.dataset.ixlcalmSig !== text) {
        el.dataset.ixlcalmSig = text;
        try { walkText(el); } catch (e) { log('decorate failed', e); }
      }
    });

    // One read-aloud control, placed after the first real question.
    const primary = questions.find((el) => {
      const text = textOf(el);
      return text.length >= 8 && text.length <= 2000;
    });
    if (primary) ensureSpeakButton(primary);
  };

  /* ----------------------------------------------------------- wording / copy */

  const copyRules = CONFIG.softenCopy === false ? [] : (CONFIG.copyReplacements || []);
  const copyTrigger = copyRules.length
    ? new RegExp('(?:' + copyRules.map((rule) => rule.match.source).join('|') + ')', 'i')
    : null;

  const softenCopy = () => {
    if (!copyTrigger || !document.body) return;

    const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT, {
      acceptNode(node) {
        const parent = node.parentElement;
        if (!parent) return NodeFilter.FILTER_REJECT;
        if (SKIP_TAGS.has(parent.tagName)) return NodeFilter.FILTER_REJECT;
        if (parent.closest(
          '.ixlcalm-goal, .ixlcalm-speak, .ixlcalm-debug-panel, [contenteditable="true"]'
        )) return NodeFilter.FILTER_REJECT;
        if (!copyTrigger.test(node.nodeValue || '')) return NodeFilter.FILTER_REJECT;
        return NodeFilter.FILTER_ACCEPT;
      }
    });

    const nodes = [];
    while (walker.nextNode()) nodes.push(walker.currentNode);

    nodes.forEach((node) => {
      let value = node.nodeValue;
      copyRules.forEach((rule) => {
        try {
          const flags = rule.match.flags.includes('g') ? rule.match.flags : rule.match.flags + 'g';
          value = value.replace(new RegExp(rule.match.source, flags), rule.replace);
        } catch (e) { log('copy rule failed', e); }
      });
      if (value !== node.nodeValue) node.nodeValue = value;
    });
  };

  /* ---------------------------------------------------------- flow (opt-in) */

  const dismissedButtons = new WeakSet();

  const maybeAutoDismiss = () => {
    const config = CONFIG.autoDismiss;
    if (!config || !config.enabled || !config.button) return;

    let button;
    try { button = document.querySelector(config.button); } catch (e) { return; }
    if (!button || dismissedButtons.has(button)) return;

    dismissedButtons.add(button);
    const delay = Number(config.delayMs) || 0;
    setTimeout(() => {
      try {
        if (button.isConnected) button.click();
      } catch (e) { log('auto-dismiss failed', e); }
    }, delay);
  };

  /* ------------------------------------------------------------------ debug */

  const suggestSelector = (el) => {
    if (!el || !el.tagName) return '';
    const parts = [el.tagName.toLowerCase()];
    if (el.id) parts.push('#' + CSS.escape(el.id));
    [...(el.classList || [])]
      .filter((c) => c && !c.startsWith('ixlcalm'))
      .slice(0, 3)
      .forEach((c) => parts.push('.' + CSS.escape(c)));
    return parts.join('');
  };

  const renderDebug = () => {
    let panel = document.getElementById('ixlcalm-debug');
    if (!panel) {
      panel = document.createElement('div');
      panel.id = 'ixlcalm-debug';
      panel.className = 'ixlcalm-debug-panel';
      (document.body || HTML).appendChild(panel);
    }

    const lines = RULES.map((rule) => {
      const count = state.hits.get(rule.id) || 0;
      return '<div class="' + (count ? 'hit' : 'miss') + '">' +
        (count ? '&#10003;' : '&#10007;') + ' ' + escapeHtml(rule.label) + ' &mdash; ' + count +
        '</div>';
    });

    panel.innerHTML =
      '<div class="ixlcalm-debug-title">IXL Calm &mdash; selectors</div>' +
      lines.join('') +
      '<div class="ixlcalm-debug-path">' + escapeHtml(state.path) + '</div>' +
      '<div class="ixlcalm-debug-hint">Alt+Click an element to log a selector.</div>';
  };

  document.addEventListener('click', (event) => {
    if (!state.debug || !event.altKey) return;
    try {
      console.info('[ixl-calm] element:', event.target);
      console.info('[ixl-calm] suggested selector:', suggestSelector(event.target));
    } catch (e) { /* ignore */ }
  }, true);

  /* ------------------------------------------------------------------ apply */

  const apply = () => {
    if (!state.settings.enabled || !document.body) return;

    try {
      RULES.forEach((rule) => {
        const elements = findForRule(rule);
        state.hits.set(rule.id, elements.length);

        elements.forEach((el) => {
          switch (rule.action) {
            case 'hide': el.classList.add('ixlcalm-hidden'); break;
            case 'quiet': el.classList.add('ixlcalm-quiet'); break;
            case 'score': el.classList.add('ixlcalm-score'); break;
            case 'question': el.classList.add('ixlcalm-question'); break;
            default: break;
          }
          el.classList.toggle('ixlcalm-debug-hit', !!state.debug);
        });

        if (rule.action === 'score') {
          const candidate = pickScoreElement(elements);
          if (candidate) state.scoreEl = candidate;
        }
      });

      updateGoalBar();
      decorateQuestion();
      softenCopy();
      maybeAutoDismiss();
      if (state.debug) renderDebug();
    } catch (e) {
      log('apply failed', e);
    }
  };

  /* -------------------------------------------------------------- lifecycle */

  const schedule = () => {
    clearTimeout(state.timer);
    state.timer = setTimeout(() => { try { apply(); } catch (e) { log(e); } }, 220);
  };

  const checkRoute = () => {
    if (location.pathname === state.path) return;
    state.path = location.pathname;
    state.maxScore = Number(state.scores[state.path]) || 0;
    state.scoreEl = null;

    const bar = document.getElementById('ixlcalm-goal');
    if (bar) bar.remove();
    document.querySelectorAll('.ixlcalm-score-hidden')
      .forEach((el) => el.classList.remove('ixlcalm-score-hidden'));

    schedule();
  };

  const observe = () => {
    if (!document.body) { setTimeout(observe, 250); return; }
    const observer = new MutationObserver(schedule);
    observer.observe(document.body, { childList: true, subtree: true, characterData: true });
  };

  /* ------------------------------------------------- dev auto-reload watchdog
   * Reloading the extension orphans this page's content script: chrome.* stops
   * working, but the old script keeps running. Detect that and refresh once so
   * the page loads the new content script. Only active with devReload on.
   */
  let devWatchTimer = 0;

  const stopDevWatch = () => {
    if (!devWatchTimer) return;
    clearInterval(devWatchTimer);
    devWatchTimer = 0;
  };

  const startDevWatch = () => {
    if (devWatchTimer) return;

    devWatchTimer = setInterval(() => {
      let alive = true;
      try { alive = !!(typeof chrome !== 'undefined' && chrome.runtime && chrome.runtime.id); }
      catch (e) { alive = false; }

      if (alive) return;
      stopDevWatch();
      log('extension context invalidated, reloading page');
      location.reload();
    }, 1000);
  };

  const syncDevWatch = () => {
    if (state.settings.devReload) startDevWatch();
    else stopDevWatch();
  };

  const boot = async () => {
    try {
      const data = await chrome.storage.local.get({ settings: DEFAULTS, scores: {} });
      state.settings = { ...DEFAULTS, ...(data.settings || {}) };
      state.scores = data.scores || {};
    } catch (e) {
      log('storage unavailable, using defaults', e);
    }

    state.debug = !!state.settings.debug || new URLSearchParams(location.search).has('calmDebug');
    state.maxScore = Number(state.scores[state.path]) || 0;

    applyRoot();
    observe();
    syncDevWatch();

    if (document.readyState === 'loading') {
      document.addEventListener('DOMContentLoaded', schedule, { once: true });
    } else {
      schedule();
    }

    setInterval(() => { checkRoute(); schedule(); }, 1000);

    try {
      chrome.storage.onChanged.addListener((changes) => {
        if (!changes.settings) return;
        state.settings = { ...DEFAULTS, ...(changes.settings.newValue || {}) };
        state.debug = !!state.settings.debug || new URLSearchParams(location.search).has('calmDebug');
        applyRoot();
        syncDevWatch();
        schedule();
      });
    } catch (e) { /* ignore */ }
  };

  boot();
})();
