import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';

export const DATA_DIR = process.env.PESADILLA_DATA_DIR || '/dev/shm/pesadilla_data';
export const LOCAL_BACKUP = process.env.PESADILLA_LOCAL_BACKUP || '/app/backups';
export const NAS_BACKUP = process.env.PESADILLA_NAS_BACKUP || '/app/nas';
export const USERS_FILE = path.join(DATA_DIR, 'users.json');
export const SECRET_FILE = path.join(DATA_DIR, 'secret.key');
export const SAVES_DIR = path.join(DATA_DIR, 'saves');
const USERNAME = /^[a-z0-9_-]{1,32}$/;

const atomicWrite = (file, data) => {
  const tmp = `${file}.tmp`;
  fs.writeFileSync(tmp, data);
  fs.renameSync(tmp, file);
};

const copyEntries = (source, destination) => {
  for (const entry of fs.readdirSync(source)) {
    fs.cpSync(path.join(source, entry), path.join(destination, entry), { recursive: true });
  }
};

export function ensureDirs() {
  fs.mkdirSync(DATA_DIR, { recursive: true });
  fs.mkdirSync(SAVES_DIR, { recursive: true });
  fs.mkdirSync(LOCAL_BACKUP, { recursive: true });
  fs.mkdirSync(NAS_BACKUP, { recursive: true });
}

export function restoreFromBackups() {
  ensureDirs();
  if (fs.existsSync(USERS_FILE)) return null;
  for (const source of [LOCAL_BACKUP, NAS_BACKUP]) {
    if (!fs.existsSync(source)) continue;
    copyEntries(source, DATA_DIR);
    return source;
  }
  return null;
}

export function snapshot() {
  ensureDirs();
  for (const destination of [LOCAL_BACKUP, NAS_BACKUP]) {
    const tmp = `${destination}.tmp`;
    fs.rmSync(tmp, { recursive: true, force: true });
    fs.mkdirSync(tmp, { recursive: true });
    copyEntries(DATA_DIR, tmp);
    fs.rmSync(destination, { recursive: true, force: true });
    fs.renameSync(tmp, destination);
  }
}

export function loadUsers() {
  ensureDirs();
  if (!fs.existsSync(USERS_FILE)) return [];
  return JSON.parse(fs.readFileSync(USERS_FILE, 'utf8'));
}

function saveUsers(users) {
  atomicWrite(USERS_FILE, `${JSON.stringify(users, null, 2)}\n`);
}

function validateName(name) {
  if (!USERNAME.test(name)) throw new Error('El usuario solo puede usar letras minúsculas, números, guion y guion bajo.');
}

const COMMON_PASSWORDS = new Set([
  '12345678', '123456789', '1234567890', 'password', 'password1', 'contrasena',
  'contraseña', 'qwertyui', 'qwerty123', 'abc12345', '123456789a', 'iloveyou',
  'admin123', 'welcome1', 'letmein1', 'football', 'monkey123', 'dragon123',
]);

function validatePassword(password) {
  if (!password) throw new Error('La contraseña no puede estar vacía.');
  if (password.length < 12) throw new Error('La contraseña debe tener al menos 12 caracteres.');
  if (password.length > 128) throw new Error('La contraseña es demasiado larga.');
  if (COMMON_PASSWORDS.has(password.toLowerCase())) throw new Error('Esa contraseña es demasiado común.');
}

export function addUser(name, password) {
  validateName(name);
  validatePassword(password);
  const users = loadUsers();
  if (users.some(user => user.username === name)) throw new Error('Ese usuario ya existe.');
  const salt = crypto.randomBytes(16).toString('hex');
  const hash = crypto.scryptSync(password, salt, 64).toString('hex');
  users.push({ username: name, salt, hash, version: 0 });
  saveUsers(users);
}

export function changePassword(name, password) {
  validateName(name);
  validatePassword(password);
  const users = loadUsers();
  const user = users.find(item => item.username === name);
  if (!user) throw new Error('Ese usuario no existe.');
  user.salt = crypto.randomBytes(16).toString('hex');
  user.hash = crypto.scryptSync(password, user.salt, 64).toString('hex');
  user.version = (user.version || 0) + 1;
  saveUsers(users);
}

export function verifyUser(name, password) {
  if (!USERNAME.test(name)) return false;
  const user = loadUsers().find(item => item.username === name);
  if (!user) return false;
  const expected = Buffer.from(user.hash, 'hex');
  const actual = crypto.scryptSync(password, user.salt, expected.length);
  return expected.length === actual.length && crypto.timingSafeEqual(expected, actual);
}

export function sessionSecret() {
  ensureDirs();
  if (!fs.existsSync(SECRET_FILE)) atomicWrite(SECRET_FILE, crypto.randomBytes(32).toString('hex'));
  return fs.readFileSync(SECRET_FILE, 'utf8').trim();
}

const SESSION_TTL_MS = 7 * 24 * 60 * 60 * 1000;

const signature = payload => crypto.createHmac('sha256', sessionSecret()).update(payload).digest('hex');

function userVersion(name) {
  const user = loadUsers().find(item => item.username === name);
  return user ? (user.version || 0) : null;
}

export function bumpSessionVersion(name) {
  const users = loadUsers();
  const user = users.find(item => item.username === name);
  if (!user) return;
  user.version = (user.version || 0) + 1;
  saveUsers(users);
}

export function signSession(username) {
  const version = userVersion(username);
  if (version === null) throw new Error('Ese usuario no existe.');
  const payload = Buffer.from(JSON.stringify({
    u: username,
    v: version,
    exp: Date.now() + SESSION_TTL_MS,
    jti: crypto.randomBytes(12).toString('hex'),
  })).toString('base64url');
  return `${payload}.${signature(payload)}`;
}

export function readSession(cookieHeader = '') {
  const match = cookieHeader.match(/(?:^|;\s*)pesadilla_session=([^;]+)/);
  if (!match) return null;
  const token = decodeURIComponent(match[1]);
  const dot = token.lastIndexOf('.');
  if (dot < 1) return null;
  const payload = token.slice(0, dot);
  const mac = token.slice(dot + 1);
  const expected = signature(payload);
  if (mac.length !== expected.length) return null;
  if (!crypto.timingSafeEqual(Buffer.from(mac), Buffer.from(expected))) return null;
  let data;
  try { data = JSON.parse(Buffer.from(payload, 'base64url').toString('utf8')); } catch { return null; }
  if (!data || typeof data.u !== 'string' || !USERNAME.test(data.u)) return null;
  if (!Number.isFinite(data.exp) || data.exp < Date.now()) return null;
  const version = userVersion(data.u);
  if (version === null || version !== (Number.isFinite(data.v) ? data.v : 0)) return null;
  return data.u;
}

export function readSave(username) {
  validateName(username);
  const file = path.join(SAVES_DIR, `${username}.json`);
  return fs.existsSync(file) ? fs.readFileSync(file, 'utf8') : '';
}

export function writeSave(username, data) {
  validateName(username);
  atomicWrite(path.join(SAVES_DIR, `${username}.json`), data);
}

export function pauseActiveSaves(now = Date.now()) {
  ensureDirs();
  let changed = 0;
  for (const file of fs.readdirSync(SAVES_DIR)) {
    if (!file.endsWith('.json')) continue;
    const target = path.join(SAVES_DIR, file);
    try {
      const state = JSON.parse(fs.readFileSync(target, 'utf8'));
      if (!state || typeof state !== 'object' || state.phase !== 'service' || state.isPaused) continue;
      state.isPaused = true;
      state.lastActiveAt = now;
      atomicWrite(target, JSON.stringify(state));
      changed += 1;
    } catch {}
  }
  return changed;
}

export function writeActivity(username, active) {
  ensureDirs();
  const file = path.join(DATA_DIR, 'idlestop.json');
  if (!active) {
    try { fs.rmSync(file, { force: true }); } catch {}
    return;
  }
  atomicWrite(file, JSON.stringify({ username, at: Date.now() }));
}
