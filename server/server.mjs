import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import { addUser, bumpSessionVersion, pauseActiveSaves, readSave, readSession, restoreFromBackups, signSession, snapshot, verifyUser, writeActivity, writeSave } from './store.mjs';

const PORT = Number(process.env.PORT || 3000);
const BASE = '/pesadilla/';
const DIST = path.resolve(process.env.PESADILLA_DIST || 'dist');
const MAX_BODY = 2 * 1024 * 1024;
const attempts = new Map();
let closing = false;

restoreFromBackups();
setInterval(() => { try { snapshot(); } catch {} }, 5 * 60 * 1000).unref();

const stop = () => {
  if (closing) return;
  closing = true;
  let paused = 0;
  try { paused = pauseActiveSaves(); } catch {}
  try { snapshot(); } catch {}
  process.stdout.write(`Pesadilla pausada en apagado (${paused} partidas)\n`);
  process.exit(0);
};
process.on('SIGTERM', stop);
process.on('SIGINT', stop);

const commonHeaders = {
  'X-Content-Type-Options': 'nosniff',
  'X-Frame-Options': 'DENY',
  'Referrer-Policy': 'same-origin',
};

function send(res, status, body, type = 'text/plain; charset=utf-8', headers = {}) {
  res.writeHead(status, { 'Content-Type': type, ...commonHeaders, ...headers });
  res.end(body);
}

function json(res, status, value, headers = {}) {
  send(res, status, JSON.stringify(value), 'application/json; charset=utf-8', headers);
}

function html(res, status, body, headers = {}) {
  send(res, status, body, 'text/html; charset=utf-8', headers);
}

function readBody(req) {
  return new Promise((resolve, reject) => {
    const chunks = [];
    let size = 0;
    req.on('data', chunk => {
      size += chunk.length;
      if (size > MAX_BODY) { reject(new Error('cuerpo demasiado grande')); req.destroy(); return; }
      chunks.push(chunk);
    });
    req.on('end', () => resolve(Buffer.concat(chunks).toString('utf8')));
    req.on('error', reject);
  });
}

const clientIp = req => req.socket.remoteAddress || 'unknown';

function limited(ip) {
  const now = Date.now();
  const entry = attempts.get(ip) || { count: 0, reset: now + 15 * 60 * 1000 };
  if (now > entry.reset) { entry.count = 0; entry.reset = now + 15 * 60 * 1000; }
  entry.count += 1;
  attempts.set(ip, entry);
  return entry.count > 8;
}

const authStyle = `body{margin:0;min-height:100vh;display:grid;place-items:center;background:#132f2c;color:#20342f;font-family:system-ui,sans-serif}.card{width:min(92vw,380px);padding:28px;border-radius:24px;background:#fbf4e6;box-shadow:0 18px 50px #0006}h1{margin:0 0 6px;font-size:26px}p{margin:0 0 20px;color:#5a6b64}label{display:block;margin:12px 0 5px;font-weight:700}input{width:100%;box-sizing:border-box;padding:12px;border:1px solid #b9c4bd;border-radius:12px;font-size:16px}button{width:100%;margin-top:20px;padding:13px;border:0;border-radius:12px;background:#c9553f;color:white;font-weight:800;font-size:16px;cursor:pointer}.error{margin-top:14px;color:#a33222;font-weight:700}.alt{margin:18px 0 0;text-align:center;font-size:14px}a{color:#a33222;font-weight:700}`;

const ALLOW_REGISTRATION = process.env.PESADILLA_ALLOW_REGISTRATION === '1';

function loginPage(error = '') {
  const notice = error ? `<p class="error">${error}</p>` : '';
  return `<!doctype html>
<html lang="es"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>Acceder · Pesadilla en la Cocina</title>
<style>${authStyle}</style>
</head><body><main class="card"><h1>Pesadilla en la Cocina</h1><p>Entra para continuar con tu restaurante.</p><form method="post" action="${BASE}login"><label for="usuario">Usuario</label><input id="usuario" name="usuario" autocomplete="username" required><label for="clave">Contraseña</label><input id="clave" name="clave" type="password" autocomplete="current-password" required><button type="submit">Entrar</button>${notice}</form>${ALLOW_REGISTRATION ? `<p class="alt">¿No tienes cuenta? <a href="${BASE}login?registro=1">Regístrate</a>.</p>` : ''}</main></body></html>`;
}

function registerPage(error = '') {
  const notice = error ? `<p class="error">${error}</p>` : '';
  return `<!doctype html>
<html lang="es"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>Registro · Pesadilla en la Cocina</title>
<style>${authStyle}</style>
</head><body><main class="card"><h1>Crea tu cuenta</h1><p>Tu partida se guardará con tu usuario.</p><form method="post" action="${BASE}login"><input type="hidden" name="registro" value="1"><label for="usuario">Usuario</label><input id="usuario" name="usuario" autocomplete="username" pattern="[a-z0-9_-]{1,32}" required><label for="clave">Contraseña</label><input id="clave" name="clave" type="password" autocomplete="new-password" required><label for="confirmar">Repetir contraseña</label><input id="confirmar" name="confirmar" type="password" autocomplete="new-password" required><button type="submit">Crear cuenta</button>${notice}</form><p class="alt">¿Ya tienes cuenta? <a href="${BASE}login">Entrar</a>.</p></main></body></html>`;
}

function sessionCookie(username, req) {
  const secure = process.env.PESADILLA_INSECURE === '1' ? '' : '; Secure';
  return `pesadilla_session=${encodeURIComponent(signSession(username))}; Path=${BASE}; HttpOnly${secure}; SameSite=Lax; Max-Age=604800`;
}

function sameOrigin(req) {
  const origin = req.headers.origin;
  if (origin) {
    try {
      if (new URL(origin).host !== req.headers.host) return false;
    } catch {
      return false;
    }
    return true;
  }
  const site = req.headers['sec-fetch-site'];
  return !site || site === 'same-origin' || site === 'same-site' || site === 'none';
}

async function handleLogin(req, res, ip) {
  if (req.method === 'GET') {
    const url = new URL(req.url, `http://${req.headers.host || 'localhost'}`);
    const wantRegister = url.searchParams.has('registro') && ALLOW_REGISTRATION;
    return html(res, 200, wantRegister ? registerPage() : loginPage());
  }
  if (req.method !== 'POST') return send(res, 405, 'Método no permitido');
  const params = new URLSearchParams(await readBody(req));
  if (params.has('registro')) {
    if (!ALLOW_REGISTRATION) return html(res, 403, loginPage('El registro está desactivado.'));
    const username = (params.get('usuario') || '').toLowerCase().trim();
    const password = params.get('clave') || '';
    if (password !== (params.get('confirmar') || '')) return html(res, 400, registerPage('Las contraseñas no coinciden.'));
    if (username === 'admin') return html(res, 400, registerPage('Ese usuario ya está reservado.'));
    if (limited(`reg:${ip}`)) return html(res, 429, registerPage('Demasiados intentos. Espera 15 minutos.'));
    try {
      addUser(username, password);
    } catch (error) {
      return html(res, 400, registerPage(error.message));
    }
    attempts.delete(`reg:${ip}`);
    res.writeHead(302, { Location: BASE, 'Set-Cookie': sessionCookie(username, req), ...commonHeaders });
    return res.end();
  }
  const username = (params.get('usuario') || '').toLowerCase();
  const password = params.get('clave') || '';
  if (limited(ip) || !verifyUser(username, password)) return html(res, 401, loginPage('Usuario o contraseña incorrectos.'));
  attempts.delete(ip);
  res.writeHead(302, { Location: BASE, 'Set-Cookie': sessionCookie(username, req), ...commonHeaders });
  res.end();
}

async function handleSave(req, res) {
  const username = readSession(req.headers.cookie);
  if (!username) return json(res, 401, { error: 'Sesión caducada.' });
  if (req.method === 'GET' || req.method === 'HEAD') {
    const raw = readSave(username);
    res.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store', ...commonHeaders });
    return res.end(raw || '{}');
  }
  if (req.method !== 'PUT' && req.method !== 'POST') return send(res, 405, 'Método no permitido');
  if (!sameOrigin(req)) return json(res, 403, { error: 'Origen no permitido.' });
  const raw = await readBody(req);
  const parsed = JSON.parse(raw);
  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return json(res, 400, { error: 'Guardado no válido.' });
  writeSave(username, raw);
  return json(res, 200, { ok: true });
}

async function handleActivity(req, res) {
  const username = readSession(req.headers.cookie);
  if (!username) return json(res, 401, { error: 'Sesión caducada.' });
  if (req.method !== 'POST') return send(res, 405, 'Método no permitido');
  let body;
  try { body = JSON.parse(await readBody(req)); } catch { return json(res, 400, { error: 'Actividad no válida.' }); }
  const active = Boolean(body && body.active === true);
  writeActivity(username, active);
  return json(res, 200, { ok: true, active });
}

function serveStatic(req, res, pathname) {
  if (!fs.existsSync(DIST)) return send(res, 503, 'La aplicación todavía no está construida.');
  let relative = pathname;
  if (relative.startsWith(BASE)) relative = relative.slice(BASE.length - 1);
  if (relative === '/' || relative === '') relative = '/index.html';
  let file = path.join(DIST, path.normalize(relative));
  if (!file.startsWith(DIST)) return send(res, 403, 'Ruta no permitida.');
  if (!fs.existsSync(file) || !fs.statSync(file).isFile()) file = path.join(DIST, 'index.html');
  const types = {
    '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8',
    '.json': 'application/json; charset=utf-8', '.png': 'image/png', '.svg': 'image/svg+xml', '.ico': 'image/x-icon',
    '.glb': 'model/gltf-binary', '.mp3': 'audio/mpeg', '.woff': 'font/woff', '.woff2': 'font/woff2',
  };
  const type = types[path.extname(file).toLowerCase()] || 'application/octet-stream';
  const cache = file.endsWith('index.html') ? 'no-cache' : 'public, max-age=31536000, immutable';
  res.writeHead(200, { 'Content-Type': type, 'Cache-Control': cache, ...commonHeaders });
  if (req.method === 'HEAD') return res.end();
  fs.createReadStream(file).pipe(res);
}

const server = http.createServer(async (req, res) => {
  try {
    const pathname = new URL(req.url, `http://${req.headers.host || 'localhost'}`).pathname;
    const ip = clientIp(req);
    if (pathname === '/health' || pathname === `${BASE}health`) return json(res, 200, { ok: true });
    if (pathname === '/login' || pathname === `${BASE}login`) return handleLogin(req, res, ip);
    if (pathname === '/logout' || pathname === `${BASE}logout`) {
      const username = readSession(req.headers.cookie);
      if (username) bumpSessionVersion(username);
      res.writeHead(302, { Location: `${BASE}login`, 'Set-Cookie': `pesadilla_session=; Path=${BASE}; HttpOnly; Max-Age=0; SameSite=Lax`, ...commonHeaders });
      return res.end();
    }
    if (pathname === '/api/me' || pathname === `${BASE}api/me`) {
      const username = readSession(req.headers.cookie);
      return json(res, username ? 200 : 401, username ? { username } : { error: 'Sesión caducada.' });
    }
    if (pathname === '/api/save' || pathname === `${BASE}api/save`) return handleSave(req, res);
    if (pathname === '/api/activity' || pathname === `${BASE}api/activity`) return handleActivity(req, res);
    if (req.method !== 'GET' && req.method !== 'HEAD') return send(res, 405, 'Método no permitido');
    if (!readSession(req.headers.cookie)) {
      res.writeHead(302, { Location: `${BASE}login`, ...commonHeaders });
      return res.end();
    }
    return serveStatic(req, res, pathname);
  } catch (error) {
    return json(res, error.message === 'cuerpo demasiado grande' ? 413 : 500, { error: 'No se pudo completar la petición.' });
  }
});

server.listen(PORT, '0.0.0.0', () => process.stdout.write(`Pesadilla en la Cocina escuchando en ${PORT}\n`));
