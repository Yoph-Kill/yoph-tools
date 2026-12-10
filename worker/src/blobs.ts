/* File bytes live in R2, one object per file row.
 *
 * The key is derived from the row, not chosen by the caller: `u/<owner>/<id>`.
 * A row says `storage = 'r2'` and `remote_id = <key>`, so the index in D1 is
 * enough to find the bytes again.
 *
 * The browser's contract still says `storage: 'drive'` for "the body is not in
 * this reply" (see assets/cloud.js). `wireStorage` translates on the way out so
 * the page needs no change while the column tells the truth. */

export type BlobPut = { id?: string; name: string; mime: string; base64?: string };
export type BlobGot = { id: string; name: string; mime: string; size: number; base64: string };

export type Bucket = {
  put(key: string, value: ArrayBuffer | Uint8Array | string, options?: { httpMetadata?: { contentType?: string } }): Promise<unknown>;
  get(key: string): Promise<{ arrayBuffer(): Promise<ArrayBuffer>; httpMetadata?: { contentType?: string } } | null>;
  delete(key: string | string[]): Promise<void>;
};

export function keyFor(userId: string, fileId: string): string {
  return `u/${userId}/${fileId}`;
}

export function archiveKeyFor(userId: string): string {
  return `archive/${userId}.json`;
}

export function blobReady(env: { FILES?: Bucket }): boolean {
  return Boolean(env.FILES);
}

/* R2 is optional. With a bucket, bodies are objects and the row is an index;
   without one — R2 needs a payment method, D1 does not — bodies stay in
   `files.content` and everything else behaves the same. The browser cannot
   tell the two apart, because a row that carries its body is the case
   `assets/cloud.js` already handles for the old Supabase store. */
export function blobMode(env: { FILES?: Bucket }): 'r2' | 'row' {
  return env.FILES ? 'r2' : 'row';
}

export function requireBucket(env: { FILES?: Bucket }): Bucket {
  if (!env.FILES) throw new Error('File storage is not configured (the FILES binding is missing).');
  return env.FILES;
}

function base64Of(bytes: Uint8Array): string {
  let binary = '';
  for (let i = 0; i < bytes.length; i += 0x8000) {
    binary += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  }
  return btoa(binary);
}

function bytesOf(base64: string): Uint8Array {
  const binary = atob(String(base64 || '').replace(/\s+/g, ''));
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i += 1) bytes[i] = binary.charCodeAt(i);
  return bytes;
}

/* Same shape as the Drive adapter it replaces: hand it base64, get back a key
   and a size. The owner id is passed because the key starts with it. */
export async function putBlob(
  env: { FILES?: Bucket }, userId: string, fileId: string, file: BlobPut,
): Promise<BlobGot> {
  const bucket = requireBucket(env);
  const bytes = bytesOf(String(file.base64 || ''));
  const key = keyFor(userId, fileId);
  await bucket.put(key, bytes, { httpMetadata: { contentType: file.mime || 'application/octet-stream' } });
  return { id: key, name: file.name, mime: file.mime, size: bytes.length, base64: '' };
}

export async function getBlob(env: { FILES?: Bucket }, key: string): Promise<BlobGot> {
  const bucket = requireBucket(env);
  const object = await bucket.get(String(key || ''));
  if (!object) throw new Error('That file is no longer in storage.');
  const bytes = new Uint8Array(await object.arrayBuffer());
  return {
    id: key,
    name: '',
    mime: String(object.httpMetadata?.contentType || 'application/octet-stream'),
    size: bytes.length,
    base64: base64Of(bytes),
  };
}

export async function deleteBlob(env: { FILES?: Bucket }, key: string): Promise<void> {
  if (!key || !env.FILES) return;
  try { await env.FILES.delete(String(key)); } catch { /* the index row is already gone */ }
}

/* The wire token the page reads: 'drive' means "ask files.get for the body". */
export function wireStorage(storage: unknown): string {
  const value = String(storage || '');
  return value === 'r2' || value === 'drive' ? 'drive' : 'supabase';
}

export function isRemote(storage: unknown): boolean {
  const value = String(storage || '');
  return value === 'r2' || value === 'drive';
}
