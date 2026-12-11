/* Walk the four web actions against the deployed Worker with a throwaway
 * account, then delete it.
 *
 *   node scripts/smoke-web.mjs
 *
 * It spends a handful of real lookups (one grounded search, one page read,
 * one Wikipedia article, one forecast) and then proves the second call of the
 * same question comes back from the cache. */

const BASE = process.env.API || 'https://yoph.yoph-tools.workers.dev/';
const password = 'smoke-' + Math.random().toString(36).slice(2, 10) + '-pw';
const username = 'web' + Math.random().toString(36).slice(2, 8);

let failed = 0;
const check = (ok, label, detail) => {
  console.log((ok ? 'ok   ' : 'FAIL ') + label + (detail ? '  ' + detail : ''));
  if (!ok) failed += 1;
};

async function call(token, action, payload = {}) {
  const res = await fetch(BASE, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: 'Bearer ' + token } : {}) },
    body: JSON.stringify({ action, ...payload }),
    signal: AbortSignal.timeout(45000),
  });
  const text = await res.text();
  let body = null;
  try { body = JSON.parse(text); } catch { body = { raw: text.slice(0, 200) }; }
  return { status: res.status, body };
}

const made = await call('', 'auth.register', { username, password, displayName: 'Web Smoke' });
if (!made.body.token) {
  console.log('could not register ' + username + ': ' + JSON.stringify(made.body));
  process.exit(1);
}
const token = made.body.token;
console.log('account ' + username + ' (deleted at the end)');

try {
  const search = await call(token, 'web.search', { query: 'What is the capital of Australia?' });
  check(search.status === 200, 'web.search answers', search.body.via || '');
  check(typeof search.body.answer === 'string' && search.body.answer.length > 20, 'with a real answer',
    String(search.body.answer || '').slice(0, 90).replace(/\s+/g, ' '));
  check(Array.isArray(search.body.sources) && search.body.sources.length > 0, 'and at least one source',
    (search.body.sources || [])[0] && search.body.sources[0].url);

  const again = await call(token, 'web.search', { query: 'what is the capital of australia' });
  check(again.body.cached === true, 'the same question is served from the cache');

  const page = await call(token, 'web.read', { url: 'https://en.wikipedia.org/wiki/Canberra' });
  check(page.status === 200, 'web.read opens a page', page.body.via || '');
  check(/Canberra/.test(String(page.body.text || '')), 'and returns its text',
    String(page.body.text || '').slice(0, 70).replace(/\s+/g, ' '));

  const blocked = await call(token, 'web.read', { url: 'http://169.254.169.254/latest/meta-data/' });
  check(blocked.status === 400, 'a link inside the network is refused', blocked.body.error && blocked.body.error.message);

  const wiki = await call(token, 'wiki.get', { query: 'Canberra' });
  check(wiki.status === 200 && wiki.body.title === 'Canberra', 'wiki.get names the article');
  check(/capital/i.test(String(wiki.body.extract || '')), 'and its opening says what it is');

  const weather = await call(token, 'weather.get', { place: 'Bristol' });
  check(weather.status === 200 && weather.body.place.includes('Bristol'), 'weather.get finds the place');
  check(Number.isFinite(weather.body.current && weather.body.current.tempC), 'and gives a temperature',
    weather.body.current && weather.body.current.tempC + '°C, ' + weather.body.current.condition);

  const empty = await call(token, 'web.search', {});
  check(empty.status === 400, 'an empty question is refused', empty.body.error && empty.body.error.message);
} finally {
  const gone = await call(token, 'account.delete', { password });
  check(!gone.body.error, 'the throwaway account is deleted');
}

console.log(failed ? failed + ' failed' : 'all checks passed');
process.exit(failed ? 1 : 0);
