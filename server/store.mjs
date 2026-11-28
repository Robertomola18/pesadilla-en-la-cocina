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

export function addUser(name, password) {
  validateName(name);
  if (!password || password.length < 8) throw new Error('La contraseña debe tener al menos 8 caracteres.');
  const users = loadUsers();
  if (users.some(user => user.username === name)) throw new Error('Ese usuario ya existe.');
  const salt = crypto.randomBytes(16).toString('hex');
  const hash = crypto.scryptSync(password, salt, 64).toString('hex');
  users.push({ username: name, salt, hash });
  saveUsers(users);
}

export function changePassword(name, password) {
  validateName(name);
  if (!password || password.length < 8) throw new Error('La contraseña debe tener al menos 8 caracteres.');
  const users = loadUsers();
  const user = users.find(item => item.username === name);
  if (!user) throw new Error('Ese usuario no existe.');
  user.salt = crypto.randomBytes(16).toString('hex');
  user.hash = crypto.scryptSync(password, user.salt, 64).toString('hex');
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

const signature = username => crypto.createHmac('sha256', sessionSecret()).update(username).digest('hex');

export function signSession(username) {
  return `${username}.${signature(username)}`;
}

export function readSession(cookieHeader = '') {
  const match = cookieHeader.match(/(?:^|;\s*)pesadilla_session=([^;]+)/);
  if (!match) return null;
  const [username, mac] = decodeURIComponent(match[1]).split('.');
  if (!username || !mac || !USERNAME.test(username)) return null;
  const expected = signature(username);
  if (mac.length !== expected.length) return null;
  return crypto.timingSafeEqual(Buffer.from(mac), Buffer.from(expected)) ? username : null;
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
