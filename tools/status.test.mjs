import { test } from 'node:test';
import assert from 'node:assert/strict';

import { bullets, pickReleases, pickBrowserReleases, pickUpdates, merge, stateOf, build, failuresFor } from './status.mjs';

test('a bullet list becomes notes, and code is not quoted', () => {
  const body = [
    'Intro paragraph that is long enough to count as prose.',
    '',
    '```json',
    '"version": "1.4.7",',
    '- not a bullet, it is code',
    '```',
    '',
    '- **First** real [bullet](https://example.org) with words',
    '- Second real bullet with words too',
  ].join('\n');
  assert.deepEqual(bullets(body), [
    'First real bullet with words',
    'Second real bullet with words too',
  ]);
});

test('with no bullets, the first usable sentence is the note', () => {
  const body = '| a | b |\n\n# Heading\n\nA sentence that explains the change.\n';
  assert.deepEqual(bullets(body), ['A sentence that explains the change.']);
});

test('a body of nothing but code yields no notes', () => {
  assert.deepEqual(bullets('```\nconst x = 1;\n```'), []);
  assert.deepEqual(bullets(''), []);
});

test('only desktop releases are app updates', () => {
  const entries = pickReleases([
    { tag_name: 'desktop-v1.4.8', name: 'Yoph Desktop 1.4.8', published_at: '2026-12-11T12:38:16Z', body: '- One change with enough words', html_url: 'u' },
    { tag_name: 'web-v9', name: 'Something else', published_at: '2026-12-11T12:38:16Z' },
    { tag_name: 'desktop-v1.4.9', published_at: '' },
  ]);
  assert.equal(entries.length, 1);
  assert.equal(entries[0].id, 'app:desktop-v1.4.8');
  assert.equal(entries[0].area, 'app');
  assert.equal(entries[0].version, '1.4.8');
  assert.deepEqual(entries[0].notes, ['One change with enough words']);
});

test('Yophuim releases join the app history', () => {
  const entries = pickBrowserReleases([
    { tag_name: 'v0.5.2', name: 'Yophuim 0.5.2', published_at: '2026-12-12T10:00:00Z', body: '- A browser change with enough words', html_url: 'u' },
    { tag_name: 'desktop-v1.4.8', published_at: '2026-12-12T10:00:00Z' },
    { tag_name: 'v0.5.3', published_at: '' },
  ]);
  assert.equal(entries.length, 1);
  assert.equal(entries[0].id, 'browser:v0.5.2');
  assert.equal(entries[0].area, 'app');
  assert.equal(entries[0].version, '0.5.2');
  assert.deepEqual(entries[0].notes, ['A browser change with enough words']);
});

test('only merged pull requests are website updates', () => {
  const entries = pickUpdates([
    { number: 48, merged_at: '2026-12-11T13:13:25Z', title: 'A change', html_url: 'u', body: '' },
    { number: 49, merged_at: null, title: 'Still open' },
  ]);
  assert.equal(entries.length, 1);
  assert.equal(entries[0].id, 'site:pr:48');
  assert.equal(entries[0].area, 'site');
});

test('merging is newest first, one row per id, and forgets nothing', () => {
  const previous = [
    { id: 'a', at: '2026-12-01T00:00:00Z', title: 'old' },
    { id: 'b', at: '2026-12-05T00:00:00Z', title: 'kept even if GitHub forgets it' },
  ];
  const incoming = [
    { id: 'a', at: '2026-12-01T00:00:00Z', title: 'old, edited' },
    { id: 'c', at: '2026-12-09T00:00:00Z', title: 'new' },
  ];
  const merged = merge(previous, incoming);
  assert.deepEqual(merged.map(entry => entry.id), ['c', 'b', 'a']);
  assert.equal(merged[2].title, 'old, edited', 'the newer copy of an id wins');
});

test('the history is capped', () => {
  const many = Array.from({ length: 120 }, (_, index) => ({
    id: 'x' + index,
    at: new Date(Date.UTC(2026, 0, 1) + index * 60000).toISOString(),
  }));
  assert.equal(merge([], many).length, 80);
});

test('only failures are recorded, once each, and old ones fall away', () => {
  const broken = [
    { name: 'api', url: 'u', ok: false, ms: 5, code: 0 },
    { name: 'site', url: 'u', ok: true, ms: 5, code: 200 },
  ];
  const first = failuresFor(null, broken, '2026-12-11T00:00:00Z');
  assert.deepEqual(first, [{ at: '2026-12-11T00:00:00Z', name: 'api', code: 0 }]);

  const healthy = failuresFor({ service: { failures: first } }, [{ name: 'api', ok: true }], '2026-12-11T00:30:00Z');
  assert.deepEqual(healthy, first, 'a good run adds nothing and forgets nothing');

  const twice = failuresFor({ service: { failures: first } }, broken, '2026-12-11T01:00:00Z');
  assert.equal(twice.length, 2, 'a second failure is a second entry');

  const later = failuresFor({ service: { failures: twice } }, [{ name: 'api', ok: true }], '2026-12-20T00:00:00Z');
  assert.deepEqual(later, [], 'anything older than a week is dropped');
});

test('state is up, down, or partial', () => {
  assert.equal(stateOf([{ ok: true }, { ok: true }]), 'up');
  assert.equal(stateOf([{ ok: false }, { ok: false }]), 'down');
  assert.equal(stateOf([{ ok: true }, { ok: false }]), 'partial');
});

test('since only moves when the answer changes', () => {
  const previous = { service: { state: 'up', since: '2026-12-01T00:00:00Z' } };
  const checks = [{ name: 'api', url: 'u', ok: true, ms: 20, code: 200 }];

  const still = build(previous, { history: [], checks, at: '2026-12-11T00:00:00Z' });
  assert.equal(still.service.since, '2026-12-01T00:00:00Z', 'a healthy run keeps the old since');

  const broke = build(previous, {
    history: [],
    checks: [{ ...checks[0], ok: false, code: 0 }],
    at: '2026-12-11T00:00:00Z',
  });
  assert.equal(broke.service.state, 'down');
  assert.equal(broke.service.since, '2026-12-11T00:00:00Z', 'a change moves it');
});
