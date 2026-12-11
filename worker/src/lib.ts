/* Shared types, errors and small helpers for the Yoph Suite API. */

export type Db = {
  query<T = Record<string, unknown>>(text: string, params?: unknown[]): Promise<T[]>;
};

/* What the handlers are allowed to know about their runtime. The Supabase
   version carried URLs and keys for Apps Script; here the bucket is a binding
   and the only outside call left is the assistant. */
export type Env = {
  archiveAfterDays: number;
  aiKey: string;
  aiDaily: number;
  webDaily: number;
  tavilyKey?: string;
  FILES?: import('./blobs.ts').Bucket;
};

export class ApiError extends Error {
  code: number;
  constructor(code: number, message: string) {
    super(message);
    this.code = code;
  }
}

export const LIMITS = {
  fileBytes: 15 * 1024 * 1024,   // one document, drawing, chat or image
  accountBytes: 400 * 1024 * 1024, // Supabase-resident files, together
  localAccountBytes: 10 * 1024 * 1024, // prefer Drive above this much resident data
  totalAccountBytes: 400 * 1024 * 1024, // every file an account owns, including Drive
  driveThreshold: 3 * 1024 * 1024,     // larger files always go to Drive
  maxBody: 24 * 1024 * 1024,
  sessionDays: 90,
  inlineBytes: 600 * 1024,       // text carried by one files.list reply
  inlineFile: 200 * 1024,
  inlineReads: 40,               // R2 objects one files.list reply will open
};

/* Models the backend may ask Gemini for. Anything else is refused, so a
   signed-in visitor cannot spend the server key on something expensive. */
export const AI_MODELS = ['gemini-3.5-flash-lite', 'gemini-3.1-flash-lite', 'gemini-3.8-flash', 'gemini-3.7-flash'];
export const AI_MAX_BODY = 200000;   // characters of request JSON accepted for one turn

/* Grounding with Google Search is free on the 2.5 Flash models and paid only on
   3.x, so search answers come from 2.5 Flash while the conversation stays on
   whichever model the person picked. */
export const SEARCH_MODEL = 'gemini-2.5-flash';

export const AVATAR_COLORS = ['#dd7e6b', '#f2b880', '#7fa99b', '#6b8afd', '#b39ddb', '#e57373',
  '#4db6ac', '#ffb74d', '#9575cd', '#4fc3f7', '#aed581', '#f06292'];

export const USERNAME_RE = /^[a-z0-9][a-z0-9._-]{2,23}$/;
export const RESERVED_USERNAMES = new Set(['yophai']);

/* The owner account. It is an admin without a row in admin_users, so the
   access cannot be removed by another admin. */
export const ADMIN_USER_ID = 'u_656dad05a35d';

export function usernameIsReserved(username: string): boolean {
  return RESERVED_USERNAMES.has(String(username || '').trim().toLowerCase());
}

const encoder = new TextEncoder();

export function randomHex(bytes: number): string {
  const buf = new Uint8Array(bytes);
  crypto.getRandomValues(buf);
  return [...buf].map(b => b.toString(16).padStart(2, '0')).join('');
}

export function newId(prefix: string): string {
  return prefix + '_' + randomHex(6);
}

export function newToken(): string {
  return randomHex(32);
}

export async function sha256Hex(text: string): Promise<string> {
  const digest = await crypto.subtle.digest('SHA-256', encoder.encode(text));
  return [...new Uint8Array(digest)].map(b => b.toString(16).padStart(2, '0')).join('');
}

/* PBKDF2-SHA256. The sheet backend used repeated SHA-256; Supabase starts from
   empty accounts, so new ones get the stronger, standard construction. */
export async function hashPassword(password: string, salt?: string): Promise<{ salt: string; hash: string }> {
  const useSalt = salt || randomHex(16);
  const key = await crypto.subtle.importKey('raw', encoder.encode(password), 'PBKDF2', false, ['deriveBits']);
  const bits = await crypto.subtle.deriveBits(
    { name: 'PBKDF2', salt: encoder.encode(useSalt), iterations: 100000, hash: 'SHA-256' },
    key, 256,
  );
  return { salt: useSalt, hash: [...new Uint8Array(bits)].map(b => b.toString(16).padStart(2, '0')).join('') };
}

export async function verifyPassword(password: string, salt: string, hash: string): Promise<boolean> {
  const made = await hashPassword(password, salt);
  if (made.hash.length !== hash.length) return false;
  let diff = 0;
  for (let i = 0; i < hash.length; i += 1) diff |= made.hash.charCodeAt(i) ^ hash.charCodeAt(i);
  return diff === 0;
}

export function str(value: unknown, name: string, max = 200): string {
  if (typeof value !== 'string') throw new ApiError(400, name + ' is missing.');
  const text = value.trim();
  if (!text) throw new ApiError(400, name + ' is empty.');
  if (text.length > max) throw new ApiError(400, name + ' is too long.');
  return text;
}

export function normalisePath(path: string): string {
  const clean = String(path || '').replace(/\/+/g, '/').replace(/\/$/, '');
  return clean ? (clean.startsWith('/') ? clean : '/' + clean) : '/';
}

export function parentPath(path: string): string {
  const at = path.lastIndexOf('/');
  return at <= 0 ? '/' : path.slice(0, at);
}

export function baseName(path: string): string {
  return path.slice(path.lastIndexOf('/') + 1);
}

export function joinPath(dir: string, name: string): string {
  return dir === '/' ? '/' + name : dir + '/' + name;
}

export function byteLength(text: string): number {
  return encoder.encode(text).length;
}

/* Preferences are small. A JSON string stored in the jsonb column, or a
   character map left by spreading one ({"0":"{","1":"\""...}), used to be
   read back as-is and rewritten on every save, so one bad row could grow to
   megabytes and be dragged into every request. Unwrap both shapes here. */
export const SETTINGS_MAX = 64 * 1024;

function withoutNumericKeys(obj: Record<string, unknown>): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  for (const [key, value] of Object.entries(obj)) if (!/^\d+$/.test(key)) out[key] = value;
  return out;
}

function cappedSettings(obj: Record<string, unknown>): Record<string, unknown> {
  if (byteLength(JSON.stringify(obj)) <= SETTINGS_MAX) return obj;
  const prefs = obj.prefs;
  if (prefs && typeof prefs === 'object' && !Array.isArray(prefs)
    && byteLength(JSON.stringify({ prefs })) <= SETTINGS_MAX) return { prefs };
  return {};
}

export function normaliseSettings(value: unknown): Record<string, unknown> {
  let v: unknown = value;
  for (let pass = 0; pass < 10; pass += 1) {
    if (typeof v === 'string') {
      try { v = JSON.parse(v); } catch { return {}; }
      continue;
    }
    if (!v || typeof v !== 'object' || Array.isArray(v)) return {};
    const obj = v as Record<string, unknown>;
    const numeric = Object.keys(obj).filter(key => /^\d+$/.test(key));
    if (!numeric.length) return cappedSettings(obj);
    const text = numeric.sort((a, b) => Number(a) - Number(b)).map(key => String(obj[key])).join('');
    let inner: unknown;
    try { inner = JSON.parse(text); } catch { return cappedSettings(withoutNumericKeys(obj)); }
    if (!inner || typeof inner !== 'object' || Array.isArray(inner)) {
      return cappedSettings(withoutNumericKeys(obj));
    }
    const rest = withoutNumericKeys(obj);
    v = Object.keys(rest).length ? Object.assign({}, inner, rest) : inner;
  }
  return {};
}

const MIME: Record<string, string> = {
  png: 'image/png', jpg: 'image/jpeg', jpeg: 'image/jpeg', webp: 'image/webp', gif: 'image/gif',
  bmp: 'image/bmp', svg: 'image/svg+xml', avif: 'image/avif', ico: 'image/x-icon',
  tif: 'image/tiff', tiff: 'image/tiff', heic: 'image/heic', heif: 'image/heif', pdf: 'application/pdf',
  mp3: 'audio/mpeg', wav: 'audio/wav', ogg: 'audio/ogg', m4a: 'audio/mp4', aac: 'audio/aac',
  flac: 'audio/flac', opus: 'audio/opus', txt: 'text/plain', md: 'text/markdown', json: 'application/json',
  csv: 'text/csv', html: 'text/html', htm: 'text/html', yophdoc: 'text/html', yophpaint: 'application/json',
  yophform: 'application/json', yophchat: 'application/json', ics: 'text/calendar', yophcal: 'application/json',
  yophtime: 'application/json',
};

export function mimeForName(name: string): string {
  return MIME[String(name || '').toLowerCase().split('.').pop() || ''] || '';
}

export function isHiddenPath(path: string): boolean {
  const parts = String(path || '').split('/').filter(Boolean);
  return parts.some(part => part.startsWith('.')) || String(path || '') === '/data' || String(path || '').startsWith('/data/');
}

export function isBinaryMime(mime: string): boolean {
  return /^image\//i.test(mime) || /^audio\//i.test(mime) || /^(application\/pdf|application\/octet-stream)$/i.test(mime);
}

export function dataUrlParts(value: string): { mime: string; bytes: Uint8Array } | null {
  const match = String(value || '').match(/^data:([^;,]+)?(;base64)?,([\s\S]*)$/i);
  if (!match) return null;
  const mime = match[1] || 'application/octet-stream';
  if (!match[2]) return { mime, bytes: encoder.encode(decodeURIComponent(match[3])) };
  const binary = atob(match[3].replace(/\s+/g, ''));
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
  return { mime, bytes };
}

/* Text in the database is bytes, but a data URL carries bytes in base64. The
   size that matters to a person is the decoded file, not its envelope. */
export function contentInfo(content: string, mime?: string): { bytes: Uint8Array; mime: string; size: number } {
  const data = dataUrlParts(content);
  if (data) return { bytes: data.bytes, mime: mime || data.mime, size: data.bytes.length };
  const bytes = encoder.encode(String(content || ''));
  return { bytes, mime: mime || '', size: bytes.length };
}

export function bytesToBase64(bytes: Uint8Array): string {
  let binary = '';
  for (let i = 0; i < bytes.length; i += 0x8000) {
    binary += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  }
  return btoa(binary);
}

export function canWrite(access: string | null | undefined): boolean {
  return access === 'owner' || access === 'edit';
}

export function nowIso(): string {
  return new Date().toISOString();
}

export function letterFor(name: string): string {
  const found = String(name || '').trim().match(/[\p{L}\p{N}]/u);
  return found ? found[0].toUpperCase() : '?';
}

export function pickColor(seed?: string): string {
  if (!seed) return AVATAR_COLORS[Math.floor(Math.random() * AVATAR_COLORS.length)];
  let total = 0;
  for (const ch of seed) total += ch.codePointAt(0) || 0;
  return AVATAR_COLORS[total % AVATAR_COLORS.length];
}
