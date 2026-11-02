const http = require('http');
const fs = require('fs');
const path = require('path');

const root = path.resolve(__dirname, '../..');
const source = fs.readFileSync(path.join(root, 'src/web/WebAssets.cpp'), 'utf8');
const htmlStart = source.indexOf('R"HTML(');
const htmlEnd = source.lastIndexOf(')HTML";');
if (htmlStart < 0 || htmlEnd < 0) throw new Error('Embedded HTML was not found');
const html = source.slice(htmlStart + 7, htmlEnd);
const PWM_MAX = 4095;

let state;
let offline;
let requests;
let exposureStartedAt;

function reset() {
  state = {
    mode: 'idle',
    remainingMs: 0,
    exposureTotalMs: 0,
    actualExposureMs: 4000,
    working: {red: 1024, green: 2048, blue: 3071, exposureMs: 4000, compensate: true, brightness: 100},
    presets: Array(8).fill(null),
  };
  offline = false;
  requests = [];
  exposureStartedAt = 0;
}

function actualExposureMs(working = state.working) {
  if (!working.compensate) return working.exposureMs;
  const brightest = Math.max(working.red, working.green, working.blue);
  if (!brightest) return working.exposureMs;
  const levels = ['red', 'green', 'blue'].map(key =>
    Math.floor((working[key] * PWM_MAX + brightest / 2) / brightest));
  const mean = Math.cbrt(levels.reduce((all, level) => all * Math.max(level, 1), 1));
  return Math.min(5_999_900, Math.round(working.exposureMs * PWM_MAX / mean));
}

function snapshot() {
  if (state.mode === 'exposing') {
    state.remainingMs = Math.max(0, state.exposureTotalMs - (Date.now() - exposureStartedAt));
    if (state.remainingMs === 0) state.mode = 'idle';
  }
  state.actualExposureMs = actualExposureMs();
  return state;
}

function sendJson(res, value, status = 200) {
  const body = JSON.stringify(value);
  res.writeHead(status, {
    'Content-Type': 'application/json; charset=utf-8',
    'Content-Length': Buffer.byteLength(body),
    'Cache-Control': 'no-store',
  });
  res.end(body);
}

function sendState(res) {
  snapshot();
  sendJson(res, state);
}

function readBody(req) {
  return new Promise(resolve => {
    let body = '';
    req.on('data', chunk => body += chunk);
    req.on('end', () => resolve(body));
  });
}

function validWorking(working) {
  return ['red', 'green', 'blue'].every(key => Number.isInteger(working[key]) && working[key] >= 0 && working[key] <= PWM_MAX) &&
    Number.isInteger(working.exposureMs) && working.exposureMs >= 1 && working.exposureMs <= 5_999_900 &&
    typeof working.compensate === 'boolean' &&
    Number.isInteger(working.brightness) && working.brightness >= 1 && working.brightness <= 100;
}

reset();

const server = http.createServer(async (req, res) => {
  const url = new URL(req.url, 'http://127.0.0.1');
  const pathname = url.pathname;

  if (pathname === '/__test__/health') return sendJson(res, {ok: true});
  if (pathname === '/__test__/reset' && req.method === 'POST') {
    reset();
    return sendJson(res, {ok: true});
  }
  if (pathname === '/__test__/offline' && req.method === 'POST') {
    const values = new URLSearchParams(await readBody(req));
    offline = values.get('enabled') === '1';
    return sendJson(res, {offline});
  }
  if (pathname === '/__test__/state') {
    snapshot();
    return sendJson(res, {state, offline, requests});
  }
  if (pathname === '/' || pathname === '/index.html') {
    res.writeHead(200, {'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store'});
    return res.end(html);
  }
  if (!pathname.startsWith('/api/')) return sendJson(res, {error: 'Not found'}, 404);
  if (offline) return sendJson(res, {error: 'Controller offline'}, 503);

  const rawBody = await readBody(req);
  const fields = new URLSearchParams(rawBody);
  requests.push({
    method: req.method,
    path: pathname,
    body: Object.fromEntries(fields),
    at: Date.now(),
  });

  if (req.method === 'GET' && pathname === '/api/state') return sendState(res);
  if (req.method === 'PUT' && pathname === '/api/settings') {
    const working = {
      red: Number(fields.get('red')),
      green: Number(fields.get('green')),
      blue: Number(fields.get('blue')),
      exposureMs: Number(fields.get('exposureMs')),
      compensate: fields.get('compensate') === '1',
      brightness: Number(fields.get('brightness')),
    };
    if (!validWorking(working)) return sendJson(res, {error: 'Invalid settings'}, 400);
    state.working = working;
    return sendState(res);
  }
  if (req.method === 'POST' && pathname === '/api/exposure/start') {
    state.mode = 'exposing';
    state.exposureTotalMs = actualExposureMs();
    state.remainingMs = state.exposureTotalMs;
    exposureStartedAt = Date.now();
    return sendState(res);
  }
  if (req.method === 'POST' && pathname === '/api/exposure/cancel') {
    state.mode = 'idle';
    state.remainingMs = 0;
    return sendState(res);
  }
  if (req.method === 'POST' && pathname === '/api/alignment/start') {
    state.mode = 'alignment';
    state.remainingMs = 0;
    return sendState(res);
  }
  if (req.method === 'POST' && pathname === '/api/alignment/cancel') {
    if (state.mode === 'alignment') state.mode = 'idle';
    return sendState(res);
  }

  const presetMatch = pathname.match(/^\/api\/presets\/(\d+)(\/load)?$/);
  if (presetMatch) {
    const slot = Number(presetMatch[1]);
    if (slot < 0 || slot >= state.presets.length) return sendJson(res, {error: 'Not found'}, 404);
    if (req.method === 'PUT' && !presetMatch[2]) {
      const name = fields.get('name') || '';
      const format = fields.get('format');
      if (!name || Buffer.byteLength(name) > 24 || !['35mm', '120'].includes(format)) return sendJson(res, {error: 'Invalid preset'}, 400);
      state.presets[slot] = {slot, name, format, ...state.working};
      return sendState(res);
    }
    if (req.method === 'POST' && presetMatch[2] === '/load') {
      const preset = state.presets[slot];
      if (!preset) return sendJson(res, {error: 'Preset is empty'}, 404);
      state.working = {red: preset.red, green: preset.green, blue: preset.blue, exposureMs: preset.exposureMs, compensate: preset.compensate, brightness: preset.brightness};
      return sendState(res);
    }
    if (req.method === 'DELETE' && !presetMatch[2]) {
      if (!state.presets[slot]) return sendJson(res, {error: 'Preset was not found'}, 404);
      state.presets[slot] = null;
      return sendState(res);
    }
  }

  return sendJson(res, {error: 'Not found'}, 404);
});

server.listen(18081, '127.0.0.1', () => console.log('Playwright mock listening on 18081'));

for (const signal of ['SIGINT', 'SIGTERM']) process.on(signal, () => server.close(() => process.exit(0)));
