/*
 * IXL Calm — background service worker (dev convenience only)
 *
 * When "Dev auto-reload" is enabled in the popup, this connects to a local
 * WebSocket server (tools/dev-reload.mjs). On a file change it reloads the
 * extension, then refreshes open IXL tabs (via a flag consumed by the restarted
 * worker, plus a content-script watchdog in content.js as a fallback).
 *
 * Default is OFF. No connection is attempted unless devReload is enabled.
 */

const DEV_RELOAD_URL = 'ws://127.0.0.1:17339/dev-reload';
const ALARM = 'ixlcalm-dev-reload';
const PENDING_TABS = 'pendingTabReload';
const DEFAULTS = { enabled: true, font: 'lexend', sound: true, debug: false, devReload: false };

let socket = null;

const getSettings = async () => {
  try {
    const data = await chrome.storage.local.get({ settings: DEFAULTS });
    return { ...DEFAULTS, ...(data.settings || {}) };
  } catch {
    return { ...DEFAULTS };
  }
};

/*
 * After chrome.runtime.reload() this worker restarts with the new code. A flag
 * written just before the reload tells the fresh worker to refresh open IXL
 * tabs, so the page picks up the new content scripts.
 */
const reloadIxlTabs = async () => {
  try {
    const tabs = await chrome.tabs.query({ url: ['https://*.ixl.com/*'] });
    await Promise.allSettled(tabs.filter((tab) => tab.id).map((tab) => chrome.tabs.reload(tab.id)));
  } catch (e) {
    console.debug('[ixl-calm] tab reload failed', e);
  }
};

const consumePendingTabReload = async () => {
  try {
    const data = await chrome.storage.local.get({ [PENDING_TABS]: 0 });
    const at = Number(data[PENDING_TABS]) || 0;
    if (!at) return;
    await chrome.storage.local.remove(PENDING_TABS);
    if (Date.now() - at > 60000) return; // stale flag, e.g. old browser session
    await reloadIxlTabs();
  } catch (e) {
    console.debug('[ixl-calm] pending tab reload failed', e);
  }
};

const closeSocket = () => {
  if (!socket) return;
  try { socket.onclose = null; socket.close(); } catch { /* ignore */ }
  socket = null;
};

const connect = async () => {
  if (socket && (socket.readyState === WebSocket.OPEN || socket.readyState === WebSocket.CONNECTING)) return;

  const settings = await getSettings();
  if (!settings.devReload) return;

  closeSocket();
  try {
    socket = new WebSocket(DEV_RELOAD_URL);
  } catch (e) {
    console.debug('[ixl-calm] dev-reload could not open socket', e);
    return;
  }

  socket.onopen = () => console.info('[ixl-calm] dev-reload connected');
  socket.onmessage = async (event) => {
    let msg;
    try { msg = JSON.parse(event.data); } catch { return; }
    if (msg.type !== 'reload') return; // heartbeat frames are ignored

    console.info('[ixl-calm] dev-reload: reloading extension');
    try { await chrome.storage.local.set({ [PENDING_TABS]: Date.now() }); } catch { /* ignore */ }
    chrome.runtime.reload();
  };
  socket.onclose = () => {
    socket = null;
    console.info('[ixl-calm] dev-reload disconnected');
  };
  socket.onerror = () => { try { socket.close(); } catch { /* ignore */ } };
};

const sync = async () => {
  const settings = await getSettings();
  if (settings.devReload) {
    try { chrome.alarms.create(ALARM, { periodInMinutes: 0.5 }); } catch { /* ignore */ }
    connect();
  } else {
    try { chrome.alarms.clear(ALARM); } catch { /* ignore */ }
    closeSocket();
  }
};

chrome.alarms.onAlarm.addListener((alarm) => {
  if (alarm.name === ALARM) connect();
});

chrome.runtime.onStartup.addListener(sync);
chrome.runtime.onInstalled.addListener(sync);

chrome.storage.onChanged.addListener((changes, area) => {
  if (area === 'local' && changes.settings) sync();
});

// Run immediately when the worker wakes (including right after a reload).
const start = async () => {
  await consumePendingTabReload();
  await sync();
};

start();
