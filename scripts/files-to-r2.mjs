/* Put every file body into R2, one object per row, and say how many moved.
 *
 *   node scripts/files-to-r2.mjs            # copy what is missing
 *   node scripts/files-to-r2.mjs --dry-run  # only say what would move
 *
 * The key is `u/<owner_id>/<file_id>`, the same key `worker/src/blobs.ts`
 * derives, so the row and the object cannot drift apart.
 *
 * An object that is already there is left alone, so running this twice copies
 * nothing the second time. That is the "zero objects changed" half of the
 * idempotency check; the rows are flipped by `node scripts/to-d1.mjs --r2`
 * followed by `node scripts/load-d1.mjs`.
 *
 * This shells out to `wrangler r2 object put` because the R2 S3 API needs a
 * separate access key, and the account token already in the environment can do
 * it. It needs the bucket to exist, which needs R2 switched on in the
 * dashboard first. */

import { execFileSync } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const RAW = new URL('../migration/raw/', import.meta.url);
const BUCKET = process.env.R2_BUCKET || 'yoph-files';
const WRANGLER = process.env.WRANGLER || 'wrangler';
const DRY = process.argv.includes('--dry-run');

const readJson = (name, fallback) => {
  try { return JSON.parse(readFileSync(new URL(name, RAW), 'utf8')); } catch { return fallback; }
};

const rows = readJson('files.json', []);
const bodies = readJson('files-content.json', {});
const scratch = mkdtempSync(join(tmpdir(), 'yoph-r2-'));

function wrangler(args, options = {}) {
  return execFileSync(WRANGLER, args, { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'], ...options });
}

function exists(key) {
  try {
    wrangler(['r2', 'object', 'get', `${BUCKET}/${key}`, '--pipe'], { stdio: ['ignore', 'ignore', 'pipe'] });
    return true;
  } catch {
    return false;
  }
}

let copied = 0;
let present = 0;
let empty = 0;

try {
  for (const row of rows) {
    if (row.type !== 'file') continue;
    const key = `u/${row.owner_id}/${row.id}`;
    const body = bodies[row.id];
    if (typeof body !== 'string' || !body.length) {
      /* The Drive overflow file: its bytes are still in Google's folder and
         nothing here can reach them. Reported, not skipped silently. */
      empty += 1;
      console.log(`${key}: no body in the dump (still in Google Drive?)`);
      continue;
    }
    if (exists(key)) {
      present += 1;
      continue;
    }
    if (DRY) {
      copied += 1;
      console.log(`would copy ${key} (${body.length} bytes)`);
      continue;
    }
    const file = join(scratch, 'body');
    writeFileSync(file, body);
    const mime = row.mime || 'application/octet-stream';
    wrangler(['r2', 'object', 'put', `${BUCKET}/${key}`, `--file=${file}`, `--content-type=${mime}`]);
    copied += 1;
    console.log(`copied ${key} (${body.length} bytes)`);
  }
} finally {
  rmSync(scratch, { recursive: true, force: true });
}

console.log(`\nobjects copied: ${copied}`);
console.log(`already there:  ${present}`);
if (empty) console.log(`left in Google: ${empty}`);
if (!copied && !empty) console.log('nothing to copy — the bucket is in step with the rows');
