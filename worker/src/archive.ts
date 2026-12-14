/* The cold copy of an account that nobody has signed in to for a while.
 *
 * This replaces the Google Sheet that server/yoph-cloud.gs kept. With an R2
 * bucket the blob is one object (`archive/<user_id>.json`) and the index is a
 * `meta` row; without one the blob sits in that `meta` row itself. Either way
 * a restore needs nothing outside Cloudflare, and nothing outside the free
 * plan. */

import { archiveKeyFor, blobMode, requireBucket, type Bucket } from './blobs.ts';

export type ArchiveBlob = {
  version: number;
  archivedAt: string;
  user: Record<string, unknown>;
  files: Record<string, unknown>[];
  shares: Record<string, unknown>[];
  chatMessages?: Record<string, unknown>[];
  passwordVault?: Record<string, unknown> | null;
  passwordEntries?: Record<string, unknown>[];
};

type Meta = {
  metaGet(key: string): Promise<unknown>;
  metaSet(key: string, value: unknown): Promise<void>;
  metaDelete(key: string): Promise<void>;
};

const metaKey = (username: string) => `archive:${String(username || '').toLowerCase()}`;

export function archiveReady(_env: { FILES?: Bucket }): boolean {
  return true;
}

export async function archivePut(
  env: { FILES?: Bucket }, store: Meta, blob: ArchiveBlob,
): Promise<void> {
  const userId = String((blob.user && blob.user.id) || '');
  const username = String((blob.user && blob.user.username) || '');
  if (!userId || !username) throw new Error('The archive blob has no account in it.');
  const at = blob.archivedAt || new Date().toISOString();
  if (blobMode(env) === 'row') {
    await store.metaSet(metaKey(username), { userId, username, at, blob });
    return;
  }
  const key = archiveKeyFor(userId);
  const bucket = requireBucket(env);
  await bucket.put(key, JSON.stringify(blob), { httpMetadata: { contentType: 'application/json' } });
  await store.metaSet(metaKey(username), { userId, username, key, at });
}

export async function archiveGet(
  env: { FILES?: Bucket }, store: Meta, username: string,
): Promise<ArchiveBlob | null> {
  const index = await store.metaGet(metaKey(username)) as Record<string, unknown> | null;
  if (!index) return null;
  if (index.blob) {
    const blob = index.blob as ArchiveBlob;
    return blob && blob.user ? blob : null;
  }
  if (!index.key) return null;
  const bucket = requireBucket(env);
  const object = await bucket.get(String(index.key));
  if (!object) return null;
  const text = await new Response(await object.arrayBuffer()).text();
  const blob = JSON.parse(text) as ArchiveBlob;
  return blob && blob.user ? blob : null;
}

export async function archiveDelete(
  env: { FILES?: Bucket }, store: Meta, username: string,
): Promise<void> {
  const index = await store.metaGet(metaKey(username)) as Record<string, unknown> | null;
  if (index && index.key && env.FILES) {
    try { await env.FILES.delete(String(index.key)); } catch { /* already gone */ }
  }
  await store.metaDelete(metaKey(username));
}
