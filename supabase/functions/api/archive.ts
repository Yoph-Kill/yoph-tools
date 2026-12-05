/* The Google Sheet keeps the cold copy of an account.
 *
 * The edge function moves an account there when nobody has signed in for a
 * while, and brings it back the first time someone tries to sign in again. The
 * sheet is only reachable through the Apps Script in server/yoph-cloud.gs,
 * which refuses anything without the shared archive key. */

import type { Env } from './lib.ts';

export type ArchiveBlob = {
  version: number;
  archivedAt: string;
  user: Record<string, unknown>;
  files: Record<string, unknown>[];
  shares: Record<string, unknown>[];
  chatMessages?: Record<string, unknown>[];
};

async function ask(env: Env, body: Record<string, unknown>): Promise<any> {
  if (!env.archiveUrl || !env.archiveKey) {
    throw new Error('The archive is not configured (ARCHIVE_URL and ARCHIVE_KEY).');
  }
  const res = await fetch(env.archiveUrl, {
    method: 'POST',
    headers: { 'Content-Type': 'text/plain;charset=utf-8' },
    body: JSON.stringify(Object.assign({ key: env.archiveKey }, body)),
    redirect: 'follow',
  });
  if (!res.ok) throw new Error('The archive answered ' + res.status + '.');
  const data = await res.json();
  if (data && data.error) throw new Error(data.error.message || 'The archive refused the request.');
  return data;
}

export async function archivePut(env: Env, blob: ArchiveBlob): Promise<void> {
  await ask(env, { action: 'archive.put', username: blob.user.username, blob });
}

export async function archiveGet(env: Env, username: string): Promise<ArchiveBlob | null> {
  const data = await ask(env, { action: 'archive.get', username });
  return (data && data.blob) || null;
}

export async function archiveDelete(env: Env, username: string): Promise<void> {
  await ask(env, { action: 'archive.delete', username });
}
