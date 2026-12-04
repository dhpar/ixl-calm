/* IXL Calm — popup settings */

const DEFAULTS = { enabled: true, font: 'lexend', sound: true, debug: false, devReload: false };

const els = {
  enabled: document.getElementById('enabled'),
  sound: document.getElementById('sound'),
  debug: document.getElementById('debug'),
  devReload: document.getElementById('devReload'),
  hint: document.getElementById('hint'),
  openIxl: document.getElementById('openIxl'),
  fontCards: [...document.querySelectorAll('.font-card')]
};

let settings = { ...DEFAULTS };

const render = () => {
  els.enabled.checked = settings.enabled;
  els.sound.checked = settings.sound;
  els.debug.checked = settings.debug;
  els.devReload.checked = settings.devReload;

  els.fontCards.forEach((card) => {
    const selected = card.dataset.font === settings.font;
    card.setAttribute('aria-checked', String(selected));
  });
};

const save = () => {
  els.hint.textContent = settings.enabled
    ? 'Reload an IXL tab after changing settings.'
    : 'Calm mode is off — IXL looks normal.';
  chrome.storage.local.set({ settings });
};

const load = async () => {
  try {
    const data = await chrome.storage.local.get({ settings: DEFAULTS });
    settings = { ...DEFAULTS, ...(data.settings || {}) };
  } catch (e) {
    settings = { ...DEFAULTS };
  }
  render();
};

els.enabled.addEventListener('change', () => {
  settings.enabled = els.enabled.checked;
  save();
});

els.sound.addEventListener('change', () => {
  settings.sound = els.sound.checked;
  save();
});

els.debug.addEventListener('change', () => {
  settings.debug = els.debug.checked;
  save();
});

els.devReload.addEventListener('change', () => {
  settings.devReload = els.devReload.checked;
  save();
});

els.fontCards.forEach((card) => {
  card.addEventListener('click', () => {
    settings.font = card.dataset.font === 'atkinson' ? 'atkinson' : 'lexend';
    render();
    save();
  });
});

els.openIxl.addEventListener('click', () => {
  chrome.tabs.create({ url: 'https://www.ixl.com/' });
});

load();
