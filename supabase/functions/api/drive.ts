/* Google Drive storage for files that should not sit in Postgres.
 *
 * The browser never talks to Apps Script. The edge function sends the shared
 * key and the bytes, and Apps Script stores the file in the Drive folder the
 * setup created. Supabase keeps only the index row and the Drive file id. */

import type { Env } from './lib.ts';

type DriveFile = { id?: string; name: string; mime: string; size?: number; base64?: string };

async function ask(env: Env, body: Record<string, unknown>): Promise<any> {
  if (!env.driveUrl || !env.driveKey) {
    throw new Error('Google Drive storage is not configured (DRIVE_URL and DRIVE_KEY).');
  }
  const res = await fetch(env.driveUrl, {
    method: 'POST',
    headers: { 'Content-Type': 'text/plain;charset=utf-8' },
    body: JSON.stringify(Object.assign({ key: env.driveKey }, body)),
    redirect: 'follow',
  });
  if (!res.ok) throw new Error('Google Drive storage answered ' + res.status + '.');
  let data: any = null;
  try { data = await res.json(); } catch { throw new Error('Google Drive storage sent something unreadable.'); }
  if (data && data.error) throw new Error(data.error.message || 'Google Drive storage refused the request.');
  return data;
}

export function driveReady(env: Env): boolean {
  return Boolean(env.driveUrl && env.driveKey);
}

export async function drivePut(env: Env, file: DriveFile): Promise<DriveFile> {
  const data = await ask(env, {
    action: 'drive.put',
    id: file.id || '',
    name: file.name,
    mime: file.mime,
    base64: file.base64 || '',
  });
  const out = data && data.file ? data.file : {};
  return {
    id: String(out.id || ''),
    name: String(out.name || file.name),
    mime: String(out.mime || file.mime),
    size: Number(out.size || 0),
  };
}

export async function driveGet(env: Env, id: string): Promise<DriveFile> {
  const data = await ask(env, { action: 'drive.get', id });
  const out = data && data.file ? data.file : {};
  if (!out.base64) throw new Error('Google Drive did not return the file.');
  return {
    id: String(out.id || id),
    name: String(out.name || ''),
    mime: String(out.mime || 'application/octet-stream'),
    size: Number(out.size || 0),
    base64: String(out.base64),
  };
}

export async function driveDelete(env: Env, id: string): Promise<void> {
  if (!id || !driveReady(env)) return;
  try { await ask(env, { action: 'drive.delete', id }); } catch { /* the index is already gone */ }
}
