/* Builds status.json: what changed in the app and the website, and whether the
 * service answered when this ran.
 *
 *   node tools/status.mjs            update status.json in place
 *   node tools/status.mjs --dry-run  print what would change, write nothing
 *
 * Run by .github/workflows/status.yml every half hour. It is safe to run twice:
 * entries are merged by id, so a second run of the same data changes nothing.
 * The history is append-only — an entry that disappears from GitHub stays in
 * the file, because a changelog that forgets is not a changelog. */

import { readFile, writeFile } from 'node:fs/promises';
import { pathToFileURL } from 'node:url';

export const REPO = process.env.STATUS_REPO || 'Yoph-Kill/yoph-tools';
export const WORKER = process.env.STATUS_WORKER || 'https://yoph.yoph-tools.workers.dev/';
export const SITE = process.env.STATUS_SITE || 'https://yoph-kill.github.io/yoph-tools/';
export const SEARCH_WORKER = process.env.STATUS_SEARCH_WORKER || 'https://yoph-search.yoph-tools.workers.dev';
export const BROWSER_REPO = process.env.STATUS_BROWSER_REPO || 'Yoph-Kill/yophuim';
export const FILE = new URL('../status.json', import.meta.url);

const API = 'https://api.github.com';
const HISTORY_MAX = 80;
const NOTES_MAX = 3;

const token = () => process.env.STATUS_TOKEN || process.env.GITHUB_TOKEN || '';

async function api(path) {
  const headers = {
    Accept: 'application/vnd.github+json',
    'User-Agent': 'yoph-status',
    ...(token() ? { Authorization: 'Bearer ' + token() } : {}),
  };
  const res = await fetch(API + path, { headers, signal: AbortSignal.timeout(15000) });
  if (!res.ok) throw new Error(`${path} answered ${res.status}`);
  return res.json();
}

/* The browser is a public repository. Reading it without the app's token keeps
   a narrowly scoped workflow token from failing the whole run. */
async function publicApi(path) {
  const headers = { Accept: 'application/vnd.github+json', 'User-Agent': 'yoph-status' };
  const res = await fetch(API + path, { headers, signal: AbortSignal.timeout(15000) });
  if (!res.ok) throw new Error(`${path} answered ${res.status}`);
  return res.json();
}

/* --------------------------------------------------------------- the input */

/* A release body is written for a person; the status page wants the first few
   lines of it, not the whole thing. */
/* A note that stops mid-word reads like a bug, so it stops at a word. */
export function clip(text, max) {
  const value = String(text || '').trim();
  if (value.length <= max) return value;
  const cut = value.slice(0, max);
  const space = cut.lastIndexOf(' ');
  return (space > max * 0.6 ? cut.slice(0, space) : cut).replace(/[\s,;:.]+$/, '') + '…';
}

export function bullets(body, max = NOTES_MAX) {
  /* Fenced blocks are code, and a line of JSON is not an update. Both are
     skipped rather than quoted at a reader. */
  const lines = [];
  let fenced = false;
  for (const raw of String(body || '').split(/\r?\n/)) {
    const line = raw.trim();
    if (/^```/.test(line)) { fenced = !fenced; continue; }
    if (!fenced && line) lines.push(line);
  }
  const clean = line => line
    .replace(/^[-*+]\s+/, '')
    .replace(/\[([^\]]+)\]\([^)]*\)/g, '$1')
    .replace(/\*\*([^*]+)\*\*/g, '$1')
    .replace(/(^|[\s(])\*([^*]+)\*(?=[\s).,;:!?]|$)/g, '$1$2')
    .replace(/(^|[\s(])_([^_]+)_(?=[\s).,;:!?]|$)/g, '$1$2')
    .replace(/`([^`]+)`/g, '$1')
    .replace(/\s+/g, ' ')
    .trim();
  const usable = line => {
    const text = clean(line);
    return text.length >= 20 && text.split(' ').length >= 4 && !/^[|#]/.test(text) && !/^https?:/.test(text);
  };

  const out = [];
  for (const line of lines) {
    if (!/^[-*+]\s+/.test(line) || !usable(line)) continue;
    const text = clip(clean(line), 180);
    if (!out.includes(text)) out.push(text);
    if (out.length >= max) break;
  }
  if (out.length) return out;
  const first = lines.find(usable);
  return first ? [clip(clean(first), 220)] : [];
}

/* App releases live in this repository, tagged desktop-vX.Y.Z, which keeps the
   workflow on the default token: a token for one repository cannot read
   another one. */
export function pickReleases(releases) {
  return (releases || [])
    .filter(release => /^desktop-v\d/.test(String(release.tag_name || '')))
    .map(release => ({
      id: 'app:' + release.tag_name,
      at: String(release.published_at || release.created_at || ''),
      area: 'app',
      kind: 'release',
      title: String(release.name || release.tag_name),
      version: String(release.tag_name).replace(/^desktop-v/, ''),
      notes: bullets(release.body),
      url: String(release.html_url || ''),
    }))
    .filter(entry => entry.at);
}

/* Yophuim publishes ordinary vX.Y.Z tags in its own repository. They join the
   same app history so one page answers both "is the browser current?" and
   "what changed in the browser?". */
export function pickBrowserReleases(releases) {
  return (releases || [])
    .filter(release => /^v\d/.test(String(release.tag_name || '')))
    .map(release => ({
      id: 'browser:' + release.tag_name,
      at: String(release.published_at || release.created_at || ''),
      area: 'app',
      kind: 'release',
      title: String(release.name || 'Yophuim ' + release.tag_name),
      version: String(release.tag_name).replace(/^v/, ''),
      notes: bullets(release.body),
      url: String(release.html_url || ''),
    }))
    .filter(entry => entry.at);
}

/* A merged pull request is the unit of change on the website. */
export function pickUpdates(pulls) {
  return (pulls || [])
    .filter(pull => pull && pull.merged_at)
    .map(pull => ({
      id: 'site:pr:' + pull.number,
      at: String(pull.merged_at),
      area: 'site',
      kind: 'update',
      title: String(pull.title || 'Update'),
      notes: bullets(pull.body, 2),
      url: String(pull.html_url || ''),
    }));
}

/* Newest first, one row per id, and nothing already in the file is dropped. */
export function merge(previous, incoming) {
  const byId = new Map();
  for (const entry of previous || []) if (entry && entry.id) byId.set(entry.id, entry);
  for (const entry of incoming || []) if (entry && entry.id) byId.set(entry.id, entry);
  return [...byId.values()]
    .sort((a, b) => String(b.at).localeCompare(String(a.at)))
    .slice(0, HISTORY_MAX);
}

export function stateOf(probes) {
  const ok = probes.filter(probe => probe.ok).length;
  if (ok === probes.length) return 'up';
  return ok === 0 ? 'down' : 'partial';
}

/* ----------------------------------------------------------------- probing */

export async function probe(name, url, read) {
  const started = Date.now();
  try {
    const res = await fetch(url, { signal: AbortSignal.timeout(8000), redirect: 'follow' });
    const body = read ? await read(res) : null;
    return { name, url, ok: res.ok && body !== false, ms: Date.now() - started, code: res.status };
  } catch {
    return { name, url, ok: false, ms: Date.now() - started, code: 0 };
  }
}

async function probes() {
  return Promise.all([
    probe('api', WORKER + '?action=health', async res => {
      const body = await res.json().catch(() => null);
      return Boolean(body && body.ok);
    }),
    probe('site', SITE),
    probe('search', SEARCH_WORKER + '/api/health', async res => {
      const body = await res.json().catch(() => null);
      return Boolean(body && body.ok);
    }),
  ]);
}

/* -------------------------------------------------------------------- main */

const FAILURE_DAYS = 7;
const FAILURE_MAX = 50;

/* Only failures are kept: a run that answers well has nothing to add to the
   record, and the page reads the last hour of these to decide whether to raise
   the banner. */
export function failuresFor(previous, checks, at) {
  const before = (previous && previous.service && Array.isArray(previous.service.failures))
    ? previous.service.failures : [];
  const seen = new Set(before.map(failure => failure.at + '|' + failure.name));
  const fresh = checks
    .filter(check => !check.ok)
    .map(check => ({ at, name: check.name, code: check.code }))
    .filter(failure => !seen.has(failure.at + '|' + failure.name));
  const since = Date.parse(at) - FAILURE_DAYS * 864e5;
  return [...before, ...fresh]
    .filter(failure => Date.parse(failure.at) > since)
    .slice(-FAILURE_MAX);
}

export function build(previous, { history, checks, at }) {
  const service = previous && previous.service ? previous.service : {};
  const state = stateOf(checks);
  return {
    note: 'Generated by tools/status.mjs. Do not edit by hand.',
    updated: at,
    service: {
      state,
      /* "since" only moves when the answer changes, so the page can say how
         long it has been this way. */
      since: state === service.state ? String(service.since || at) : at,
      checkedAt: at,
      checks: checks.map(({ name, url, ok, ms, code }) => ({ name, url, ok, ms, code })),
      failures: failuresFor(previous, checks, at),
    },
    history,
  };
}

async function main() {
  const dry = process.argv.includes('--dry-run');
  let previous = null;
  try {
    previous = JSON.parse(await readFile(FILE, 'utf8'));
  } catch { /* first run: there is nothing to merge with yet */ }

  const [releases, browserReleases, pulls, checks] = await Promise.all([
    api(`/repos/${REPO}/releases?per_page=30`).catch(err => {
      console.log('releases: ' + err.message);
      return [];
    }),
    api(`/repos/${BROWSER_REPO}/releases?per_page=30`)
      .catch(() => publicApi(`/repos/${BROWSER_REPO}/releases?per_page=30`))
      .catch(err => {
        console.log('browser releases: ' + err.message);
        return [];
      }),
    api(`/repos/${REPO}/pulls?state=closed&per_page=50&sort=updated&direction=desc`).catch(err => {
      console.log('pulls: ' + err.message);
      return [];
    }),
    probes(),
  ]);

  const incoming = [...pickReleases(releases), ...pickBrowserReleases(browserReleases), ...pickUpdates(pulls)];
  const history = merge(previous && previous.history, incoming);
  const next = build(previous, { history, checks, at: new Date().toISOString() });

  for (const check of checks) console.log(`${check.ok ? 'up  ' : 'DOWN'} ${check.name} ${check.code} ${check.ms}ms`);
  const added = history.filter(entry => !(previous && (previous.history || []).some(old => old.id === entry.id)));
  for (const entry of added) console.log('new  ' + entry.area + '  ' + entry.at.slice(0, 10) + '  ' + entry.title);

  if (dry) {
    console.log(JSON.stringify(next, null, 2));
    return;
  }
  /* A timestamp changes on every run, so the file is only written when the
     history, the state or the failure record actually moved. Otherwise a
     half-hourly job would commit a half-hourly diff for nobody. */
  const sameHistory = previous && JSON.stringify(previous.history) === JSON.stringify(next.history);
  const sameState = previous && previous.service && previous.service.state === next.service.state;
  /* Raw, so a file written before this field existed is rewritten once to
     carry it. The check names catch a newly added probe. */
  const sameFailures = previous && previous.service
    && JSON.stringify(previous.service.failures) === JSON.stringify(next.service.failures);
  const sameChecks = previous && previous.service
    && JSON.stringify((previous.service.checks || []).map(check => check.name))
      === JSON.stringify(next.service.checks.map(check => check.name));
  if (sameHistory && sameState && sameFailures && sameChecks) {
    console.log('status.json is unchanged');
    return;
  }
  await writeFile(FILE, JSON.stringify(next, null, 2) + '\n');
  console.log(`status.json written (${history.length} entries, service ${next.service.state})`);
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  main().catch(err => {
    console.error(err);
    process.exit(1);
  });
}
