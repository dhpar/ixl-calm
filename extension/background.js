/*
 * IXL Calm — background service worker (dev convenience only)
 *
 * When "Dev auto-reload" is enabled in the popup, this connects to a local
 * WebSocket server (tools/dev-reload.mjs). On a file change it reloads the
 * extension, then reloads open IXL tabs so the new code is picked up.
 *
 * Default is OFF. No connection is attempted unless devReload is enabled.
 * The connection is localhost-only and exists purely for development.
 */

const DEV_RELOAD_URL = 'ws://127.0.0.1:17339';
const DEFAULTS = { enabled: true, font: 'lexend', sound: true, debug: false, devReload: false };

let socket = null;
let reconnectTimer = null;

const getSettings = async () => {
  try {
    const data = await chrome.storage.local.get({ settings: DEFAULTS });
    return { ...DEFAULTS, ...(data.settings || {}) };
  } catch {
    return { ...DEFAULTS };
  }
};

const reloadIxlTabs = async () => {
  try {
    const tabs = await chrome.tabs.query({ url: ['https://*.ixl.com/*'] });
    await Promise.allSettled(tabs.map((tab) => tab.id && chrome.tabs.reload(tab.id)));
  } catch (e) {
    console.debug('[ixl-calm] tab reload failed', e);
  }
};

const closeSocket = () => {
  clearTimeout(reconnectTimer);
  reconnectTimer = null;
  if (socket) {
    try { socket.onclose = null; socket.close(); } catch { /* ignore */ }
    socket = null;
  }
};

const scheduleReconnect = async () => {
  clearTimeout(reconnectTimer);
  const settings = await getSettings();
  if (!settings.devReload) return;
  reconnectTimer = setTimeout(connectDevReload, 1500);
};

const connectDevReload = async () => {
  closeSocket();
  const settings = await getSettings();
  if (!settings.devReload) return;

  try {
    socket = new WebSocket(DEV_RELOAD_URL);
  } catch {
    scheduleReconnect();
    return;
  }

  socket.onmessage = async (event) => {
    let msg;
    try { msg = JSON.parse(event.data); } catch { return; }
    if (msg.type !== 'reload') return;

    // Reload the extension first so new files are used, then reload tabs.
    // The pending flag is picked up by the freshly-started worker.
    try { await chrome.storage.session.set({ reloadIxlTabs: true }); } catch { /* ignore */ }
    chrome.runtime.reload();
  };

  socket.onclose = () => { socket = null; scheduleReconnect(); };
  socket.onerror = () => { try { socket.close(); } catch { /* ignore */ } };
};

const sync = async () => {
  const settings = await getSettings();
  if (settings.devReload) connectDevReload();
  else closeSocket();
};

chrome.runtime.onStartup.addListener(async () => {
  try {
    const data = await chrome.storage.session.get({ reloadIxlTabs: false });
    if (data.reloadIxlTabs) {
      await chrome.storage.session.set({ reloadIxlTabs: false });
      await reloadIxlTabs();
    }
  } catch { /* ignore */ }
  sync();
});

chrome.runtime.onInstalled.addListener(sync);

chrome.storage.onChanged.addListener((changes, area) => {
  if (area === 'local' && changes.settings) sync();
});

// Also run on worker wake.
(async () => {
  try {
    const data = await chrome.storage.session.get({ reloadIxlTabs: false });
    if (data.reloadIxlTabs) {
      await chrome.storage.session.set({ reloadIxlTabs: false });
      await reloadIxlTabs();
    }
  } catch { /* ignore */ }
  sync();
})();
