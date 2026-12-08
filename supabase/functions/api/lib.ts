/* Shared types, errors and small helpers for the Yoph Suite API. */

export type Db = {
  query<T = Record<string, unknown>>(text: string, params?: unknown[]): Promise<T[]>;
};

export type Env = {
  archiveUrl: string;
  archiveKey: string;
  archiveAfterDays: number;
  aiKey: string;
  aiDaily: number;
};

export class ApiError extends Error {
  code: number;
  constructor(code: number, message: string) {
    super(message);
    this.code = code;
  }
}

export const LIMITS = {
  fileBytes: 10 * 1024 * 1024,   // one document, drawing or chat
  accountBytes: 15 * 1024 * 1024, // everything an account owns, together
  maxBody: 16 * 1024 * 1024,
  sessionDays: 90,
  inlineBytes: 600 * 1024,       // text carried by one files.list reply
  inlineFile: 200 * 1024,
};

/* Models the backend may ask Gemini for. Anything else is refused, so a
   signed-in visitor cannot spend the server key on something expensive. */
export const AI_MODELS = ['gemini-3.5-flash-lite', 'gemini-3.1-flash-lite', 'gemini-3.8-flash', 'gemini-3.7-flash'];
export const AI_MAX_BODY = 200000;   // characters of request JSON accepted for one turn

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
