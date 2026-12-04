#!/usr/bin/env node
/**
 * Dev-only file watcher for IXL Calm.
 *
 * Watches extension/ and notifies the background service worker over a local
 * WebSocket. The service worker (only when "Dev auto-reload" is on) reloads the
 * extension; the content-script watchdog then reloads the IXL tab.
 *
 * A heartbeat is sent every 20s so Chrome keeps the MV3 service worker alive
 * while the watcher is running (incoming WebSocket messages reset its idle
 * timer).
 *
 * Usage:
 *   node tools/dev-reload.mjs
 *
 * Leave this running in a terminal while you edit. No npm deps required.
 */

import { watch } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createHash } from 'node:crypto';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const watchDir = path.join(root, 'extension');
const port = Number(process.env.IXL_CALM_RELOAD_PORT || 17339);
const heartbeatMs = Number(process.env.IXL_CALM_RELOAD_HEARTBEAT_MS || 20000);

let clients = new Set();

const send = (data) => {
  const frame = frameText(JSON.stringify(data));
  for (const socket of clients) {
    try { socket.write(frame); } catch { clients.delete(socket); }
  }
};

function frameText(text) {
  const payload = Buffer.from(text);
  if (payload.length < 126) return Buffer.concat([Buffer.from([0x81, payload.length]), payload]);
  if (payload.length < 65536) {
    const head = Buffer.alloc(4);
    head[0] = 0x81; head[1] = 126; head.writeUInt16BE(payload.length, 2);
    return Buffer.concat([head, payload]);
  }
  const head = Buffer.alloc(10);
  head[0] = 0x81; head[1] = 127; head.writeBigUInt64BE(BigInt(payload.length), 2);
  return Buffer.concat([head, payload]);
}

function acceptWebSocket(req, socket) {
  const key = req.headers['sec-websocket-key'];
  if (!key) { socket.destroy(); return; }
  const accept = createHash('sha1')
    .update(key + '258EAFA5-E914-47DA-95CA-C5AB0DC85B11')
    .digest('base64');

  socket.write(
    'HTTP/1.1 101 Switching Protocols\r\n' +
    'Upgrade: websocket\r\n' +
    'Connection: Upgrade\r\n' +
    `Sec-WebSocket-Accept: ${accept}\r\n\r\n`
  );

  clients.add(socket);
  console.log(`[dev-reload] extension connected on ${req.url} (${clients.size} client(s))`);
  // Immediate frame: proves the pipe works and starts Chrome's keepalive window.
  try { socket.write(frameText(JSON.stringify({ type: 'hello', at: Date.now() }))); } catch { /* ignore */ }
  socket.on('close', () => { clients.delete(socket); console.log(`[dev-reload] extension disconnected (${clients.size} left)`); });
  socket.on('error', () => { clients.delete(socket); });
  socket.on('data', () => { /* ignore frames; we only push */ });
}

const { createServer } = await import('node:http');
const server = createServer((_, res) => {
  res.writeHead(200, { 'content-type': 'text/plain' });
  res.end('IXL Calm dev-reload server\n');
});

server.on('upgrade', (req, socket) => {
  // Accept any path. Older builds connected to ws://127.0.0.1:17339 without a
  // path and were silently rejected, which looked like "nothing happens".
  acceptWebSocket(req, socket);
});

server.listen(port, '127.0.0.1', () => {
  console.log(`[dev-reload] watching ${watchDir}`);
  console.log(`[dev-reload] ws://127.0.0.1:${port}/dev-reload`);
  console.log('[dev-reload] turn on "Dev auto-reload" in the IXL Calm popup, then save a file.');
});

// Keep the MV3 service worker from idling out between edits.
setInterval(() => {
  if (clients.size) send({ type: 'ping', at: Date.now() });
}, heartbeatMs);

let timer = null;
watch(watchDir, { recursive: true }, (_, filename) => {
  if (!filename) return;
  if (filename.includes('node_modules') || filename.endsWith('~')) return;
  clearTimeout(timer);
  timer = setTimeout(() => {
    console.log(`[dev-reload] change: ${filename} -> reloading extension`);
    send({ type: 'reload', file: filename, at: Date.now() });
  }, 150);
});
