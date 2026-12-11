/* The assistant's window on the web: search, read a page, Wikipedia, weather.
 *
 * Everything here is free. Search uses Gemini 2.5 Flash with Google Search
 * grounding, which is the only Gemini model whose grounding is included in the
 * free tier; the conversation itself stays on whatever model the person picked.
 * Pages come through Jina Reader, which needs no key. Wikipedia and Open-Meteo
 * need no key either. Each caller caches the answer in D1, so the same question
 * twice costs one request, not two.
 *
 * Nothing a page says is trusted: the text is returned as data for the model to
 * read, and the page's own instructions are never followed. */

import { ApiError, SEARCH_MODEL, type Env } from './lib.ts';

export const SEARCH_TTL_MIN = 60;
export const PAGE_TTL_MIN = 60 * 24 * 7;
export const WIKI_TTL_MIN = 60 * 24;
export const WEATHER_TTL_MIN = 30;

const TEXT_MAX = 24000;
const BODY_MAX = 2 * 1024 * 1024;
const TIMEOUT_MS = 12000;
const UA = 'Mozilla/5.0 (compatible; YophReader/1.0; +https://yoph-kill.github.io/yoph-tools/)';

export type Source = { title: string; url: string };
export type Found = { answer: string; sources: Source[]; via: string };

/* Grounding is only free on the 2.5 Flash models, and Google retires models for
   new projects. When that happens the search moves on to the sources below and
   this timestamp keeps it from asking again for an hour. */
const GROUNDING_PAUSE_MS = 60 * 60 * 1000;
const BLOCKED_PAUSE_MS = 15 * 60 * 1000;
let groundingOffUntil = 0;
let duckOffUntil = 0;
let jinaOffUntil = 0;

/* Both pauses live in the isolate, which is the point, and are cleared between
   tests so one case cannot decide what the next one does. */
export function resetProviders() {
  groundingOffUntil = 0;
  duckOffUntil = 0;
  jinaOffUntil = 0;
}

/* ------------------------------------------------------------------ guard */

/* A public address only. Without this the assistant could be pointed at the
   cluster's own network, which is the one place a reader must never go. */
export function assertPublicUrl(raw: unknown): URL {
  const text = String(raw || '').trim();
  if (!text) throw new ApiError(400, 'Missing url.');
  if (text.length > 2000) throw new ApiError(400, 'That address is too long.');
  let url: URL;
  try {
    url = new URL(/^[a-z][a-z0-9+.-]*:/i.test(text) ? text : 'https://' + text);
  } catch {
    throw new ApiError(400, 'That is not a web address.');
  }
  if (url.protocol !== 'http:' && url.protocol !== 'https:') {
    throw new ApiError(400, 'Only http and https addresses can be read.');
  }
  if (url.username || url.password) throw new ApiError(400, 'That address carries a login. Leave it out.');
  const host = url.hostname.toLowerCase().replace(/^\[|\]$/g, '');
  if (!host || host === 'localhost' || /\.(local|internal|localhost|home\.arpa)$/.test(host)) {
    throw new ApiError(400, 'That address is not on the public web.');
  }
  if (privateAddress(host)) throw new ApiError(400, 'That address is not on the public web.');
  return url;
}

export function privateAddress(host: string): boolean {
  const v4 = host.match(/^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/);
  if (v4) {
    const a = Number(v4[1]);
    const b = Number(v4[2]);
    if (a === 0 || a === 10 || a === 127) return true;
    if (a === 169 && b === 254) return true;              // link-local, cloud metadata
    if (a === 172 && b >= 16 && b <= 31) return true;
    if (a === 192 && b === 168) return true;
    if (a === 100 && b >= 64 && b <= 127) return true;    // carrier NAT
    return a >= 224;
  }
  if (host.includes(':')) {
    if (host === '::1' || host === '::') return true;
    if (/^f[cd][0-9a-f]{2}:/.test(host)) return true;     // unique local
    if (/^fe[89ab][0-9a-f]:/.test(host)) return true;     // link local
    if (/^::ffff:/.test(host)) return privateAddress(host.slice(7));
  }
  return false;
}

function timeout(): AbortSignal | undefined {
  try { return AbortSignal.timeout(TIMEOUT_MS); } catch { return undefined; }
}

function text(value: unknown, max: number): string {
  const out = String(value == null ? '' : value);
  return out.length > max ? out.slice(0, max) : out;
}

/* ---------------------------------------------------------------- search */

/* Google Search grounding, free on the 2.5 Flash models. The answer arrives
   with the pages it came from, so the reply can show its sources. */
export async function geminiSearch(env: Env, query: string): Promise<Found> {
  if (!env.aiKey) throw new ApiError(501, 'The server has no AI key. Pick a provider in Settings.');
  const body = {
    contents: [{
      role: 'user',
      parts: [{
        text: 'Search the web and answer this question in a few short paragraphs. Give facts, names and '
          + 'dates as they are, and say plainly when the web does not settle it.\n\nQuestion: ' + query,
      }],
    }],
    tools: [{ google_search: {} }],
    generationConfig: { temperature: 0.2 },
  };
  let res: Response;
  try {
    res = await fetch(
      `https://generativelanguage.googleapis.com/v1beta/models/${SEARCH_MODEL}:generateContent`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'x-goog-api-key': env.aiKey },
        body: JSON.stringify(body),
        signal: timeout(),
      },
    );
  } catch (err) {
    console.warn('web.search transport', String((err as Error)?.message || err).slice(0, 200));
    throw new ApiError(502, 'The search could not be reached.');
  }
  if (!res.ok) {
    /* The provider's own words, so a refusal can be told apart from a bug. */
    const detail = await res.text().catch(() => '');
    console.warn('web.search', SEARCH_MODEL, res.status, detail.slice(0, 300));
    /* A model this project cannot use will not start working in the next
       minute, so stop paying a round trip for it on every search. */
    if (res.status === 403 || res.status === 404) groundingOffUntil = Date.now() + GROUNDING_PAUSE_MS;
    if (res.status === 429) throw new ApiError(429, 'The search has done as much as it can today.');
    throw new ApiError(502, 'The search answered ' + res.status + '.');
  }
  const data: any = await res.json().catch(() => null);
  if (!data) throw new ApiError(502, 'The search sent something unreadable.');

  const candidate = (data.candidates || [])[0] || {};
  const answer = ((candidate.content && candidate.content.parts) || [])
    .filter((part: any) => typeof part.text === 'string')
    .map((part: any) => part.text)
    .join('')
    .trim();
  const sources: Source[] = [];
  const seen = new Set<string>();
  for (const chunk of (candidate.groundingMetadata && candidate.groundingMetadata.groundingChunks) || []) {
    const web = chunk.web || chunk.retrievedContext || {};
    const url = String(web.uri || '');
    if (!url || seen.has(url)) continue;
    seen.add(url);
    sources.push({ title: text(web.title || url, 200), url: text(url, 500) });
    if (sources.length >= 8) break;
  }
  if (!answer) throw new ApiError(502, 'The search came back empty.');
  return { answer, sources, via: 'google' };
}

/* Wikipedia's own search, for when the grounded pool is spent. No key, no
   quota worth worrying about, and it answers "who or what is X" well. */
export async function wikipedia(query: string): Promise<{ title: string; extract: string; url: string }> {
  const search = await fetch(
    'https://en.wikipedia.org/w/api.php?action=query&list=search&format=json&origin=*&srlimit=3&srsearch='
      + encodeURIComponent(query),
    { headers: { 'User-Agent': UA }, signal: timeout() },
  );
  if (!search.ok) throw new ApiError(502, 'Wikipedia answered ' + search.status + '.');
  const found: any = await search.json().catch(() => null);
  const hits = (found && found.query && found.query.search) || [];
  if (!hits.length) throw new ApiError(404, 'Nothing on Wikipedia for that.');

  let rejected = 0;
  for (const hit of hits) {
    const title = String(hit.title || '');
    if (!title) continue;
    const res = await fetch(
      'https://en.wikipedia.org/api/rest_v1/page/summary/' + encodeURIComponent(title.replace(/ /g, '_')),
      { headers: { 'User-Agent': UA }, signal: timeout() },
    );
    if (!res.ok) continue;
    const page: any = await res.json().catch(() => null);
    const extract = String((page && page.extract) || '').trim();
    if (!extract) continue;
    /* "london tube strike" once answered with an article about wind turbines.
       A wrong article is worse than no answer, so the article has to share a
       word with the question. */
    if (!sharesWord(query, String(page.title || title) + ' ' + extract)) {
      rejected += 1;
      continue;
    }
    return {
      title: String(page.title || title),
      extract: text(extract, TEXT_MAX),
      url: String((page.content_urls && page.content_urls.desktop && page.content_urls.desktop.page) || ''),
    };
  }
  throw rejected
    ? new ApiError(404, 'Nothing on Wikipedia for that.')
    : new ApiError(502, 'Wikipedia sent nothing readable.');
}

/* DuckDuckGo's own HTML page, which needs no key. It is a link finder, not an
   answer: the snippets are returned as they are and web_read follows a link. */
export async function duckduckgo(query: string): Promise<Found> {
  const res = await fetch('https://html.duckduckgo.com/html/?q=' + encodeURIComponent(query), {
    headers: { 'User-Agent': UA, Accept: 'text/html' },
    signal: timeout(),
  });
  if (!res.ok) throw new ApiError(502, 'The web search answered ' + res.status + '.');
  const html = (await res.text()).slice(0, 400000);
  if (/anomaly|unusual traffic|captcha/i.test(html)) {
    /* Cloudflare's own addresses are on its block list, so a search that lands
       here will land here again: stand down for a while instead of retrying. */
    console.warn('web.search duckduckgo blocked');
    duckOffUntil = Date.now() + BLOCKED_PAUSE_MS;
    throw new ApiError(502, 'The web search asked to be left alone.');
  }
  const sources: Source[] = [];
  const seen = new Set<string>();
  const links = html.matchAll(/<a[^>]+class="result__a"[^>]*href="([^"]+)"[^>]*>([\s\S]*?)<\/a>/gi);
  for (const link of links) {
    const url = unwrapDuck(link[1]);
    if (!url || seen.has(url)) continue;
    seen.add(url);
    sources.push({ title: text(stripHtml(link[2]), 200), url });
    if (sources.length >= 5) break;
  }
  if (!sources.length) {
    console.warn('web.search duckduckgo had no results', res.status, html.slice(0, 120).replace(/\s+/g, ' '));
    throw new ApiError(502, 'The web search sent nothing readable.');
  }

  const snippets: string[] = [];
  for (const hit of html.matchAll(/class="result__snippet"[^>]*>([\s\S]*?)<\/a>/gi)) {
    const line = text(stripHtml(hit[1]), 400);
    if (line) snippets.push(line);
    if (snippets.length >= 4) break;
  }
  const answer = sources.map((item, index) =>
    (index + 1) + '. ' + item.title + (snippets[index] ? ' — ' + snippets[index] : '') + ' (' + item.url + ')'
  ).join('\n');
  return { answer, sources, via: 'duckduckgo' };
}

/* Tavily is a search API built for assistants: one call returns a short answer
   and the pages behind it. The free plan needs no card, so this is the path to
   a real web search: add TAVILY_API_KEY and it is used before the rest. */
export async function tavily(key: string, query: string): Promise<Found> {
  const res = await fetch('https://api.tavily.com/search', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ api_key: key, query, max_results: 5, include_answer: true, search_depth: 'basic' }),
    signal: timeout(),
  });
  if (!res.ok) {
    console.warn('web.search tavily', res.status);
    throw new ApiError(502, 'The web search answered ' + res.status + '.');
  }
  const data: any = await res.json().catch(() => null);
  const results = (data && data.results) || [];
  if (!results.length) throw new ApiError(502, 'The web search sent nothing readable.');
  const sources: Source[] = results.slice(0, 5).map((hit: any) => ({
    title: text(hit.title || hit.url, 200),
    url: text(hit.url, 500),
  }));
  const answer = String((data && data.answer) || '').trim()
    || results.slice(0, 4).map((hit: any, index: number) =>
      (index + 1) + '. ' + hit.title + ' — ' + text(hit.content, 300) + ' (' + hit.url + ')').join('\n');
  return { answer, sources, via: 'tavily' };
}

/* Mojeek is an independent engine with its own index and no key. Its page is
   plain HTML, which is why it is worth a look when the bigger ones refuse. */
export async function mojeek(query: string): Promise<Found> {
  const res = await fetch('https://www.mojeek.com/search?q=' + encodeURIComponent(query), {
    headers: { 'User-Agent': UA, Accept: 'text/html' },
    signal: timeout(),
  });
  if (!res.ok) throw new ApiError(502, 'The web search answered ' + res.status + '.');
  const html = (await res.text()).slice(0, 400000);
  const sources: Source[] = [];
  const snippets: string[] = [];
  const seen = new Set<string>();
  for (const hit of html.matchAll(/<a[^>]+class="ob"[^>]+href="([^"]+)"[^>]*>([\s\S]*?)<\/a>/gi)) {
    const url = String(hit[1] || '');
    if (!/^https?:\/\//i.test(url) || seen.has(url)) continue;
    seen.add(url);
    sources.push({ title: text(stripHtml(hit[2]), 200), url });
    if (sources.length >= 5) break;
  }
  for (const hit of html.matchAll(/<p class="s">([\s\S]*?)<\/p>/gi)) {
    const line = text(stripHtml(hit[1]), 400);
    if (line) snippets.push(line);
    if (snippets.length >= 4) break;
  }
  if (!sources.length) {
    console.warn('web.search mojeek had no results', res.status);
    throw new ApiError(502, 'The web search sent nothing readable.');
  }
  const answer = sources.map((item, index) =>
    (index + 1) + '. ' + item.title + (snippets[index] ? ' — ' + snippets[index] : '') + ' (' + item.url + ')'
  ).join('\n');
  return { answer, sources, via: 'mojeek' };
}

/* DuckDuckGo wraps every link in /l/?uddg=<encoded>. */
function unwrapDuck(href: string): string {
  const clean = String(href || '').replace(/&amp;/g, '&');
  const at = clean.indexOf('uddg=');
  if (at > -1) {
    try { return decodeURIComponent(clean.slice(at + 5).split('&')[0]); } catch { return ''; }
  }
  return /^https?:\/\//i.test(clean) ? clean : '';
}

export async function webSearch(env: Env, query: string): Promise<Found> {
  if (env.tavilyKey) {
    try {
      return await tavily(env.tavilyKey, query);
    } catch (err) {
      if (err instanceof ApiError && err.code === 429) throw err;
    }
  }
  if (env.aiKey && Date.now() >= groundingOffUntil) {
    try {
      return await geminiSearch(env, query);
    } catch (err) {
      if (err instanceof ApiError && err.code === 501) throw err;
    }
  }
  if (Date.now() >= duckOffUntil) {
    try {
      return await duckduckgo(query);
    } catch (err) {
      if (err instanceof ApiError && err.code === 429) throw err;
    }
  }
  try {
    return await mojeek(query);
  } catch (err) {
    if (err instanceof ApiError && err.code === 429) throw err;
  }
  const page = await wikipedia(query);
  return {
    answer: page.extract,
    sources: [{ title: page.title, url: page.url }],
    via: 'wikipedia',
  };
}

const STOPWORDS = new Set(['the', 'and', 'for', 'what', 'who', 'when', 'where', 'why', 'how', 'does',
  'did', 'was', 'were', 'are', 'is', 'of', 'in', 'on', 'at', 'to', 'a', 'an', 'it', 'this', 'that',
  'with', 'about', 'from', 'tell', 'me', 'give', 'find', 'get', 'latest', 'news', 'today']);

export function sharesWord(query: string, text: string): boolean {
  const words = String(text || '').toLowerCase().match(/[a-z0-9]{3,}/g) || [];
  const have = new Set(words);
  const wanted = (String(query || '').toLowerCase().match(/[a-z0-9]{3,}/g) || [])
    .filter(word => !STOPWORDS.has(word));
  return wanted.length > 0 && wanted.some(word => have.has(word));
}

/* ------------------------------------------------------------------ pages */

function stripHtml(html: string): string {
  const body = html
    .replace(/<!--[\s\S]*?-->/g, ' ')
    .replace(/<(script|style|noscript|svg|template|head|nav|header|footer|aside|form)[\s\S]*?<\/\1>/gi, ' ')
    .replace(/<(div|section|ul|ol)[^>]+(class|id)="[^"]*(nav|menu|sidebar|footer|header|breadcrumb|cookie|banner)[^"]*"[\s\S]*?<\/\1>/gi, ' ')
    .replace(/<(br|hr)\s*\/?>/gi, '\n')
    .replace(/<\/(p|div|li|tr|h[1-6]|section|article|blockquote|pre)>/gi, '\n')
    .replace(/<li[^>]*>/gi, '- ')
    .replace(/<[^>]+>/g, ' ');
  const entities: Record<string, string> = {
    '&nbsp;': ' ', '&amp;': '&', '&lt;': '<', '&gt;': '>', '&quot;': '"',
    '&#39;': "'", '&apos;': "'", '&mdash;': '—', '&ndash;': '–', '&hellip;': '…',
  };
  return body
    .replace(/&[a-z#0-9]+;/gi, match => entities[match.toLowerCase()] ?? match)
    .replace(/[ \t\u00a0]+/g, ' ')
    .replace(/\n\s*\n\s*\n+/g, '\n\n')
    .replace(/^[ \t]+|[ \t]+$/gm, '')
    .trim();
}

function fromJina(raw: string, url: URL): { title: string; text: string } {
  const title = (raw.match(/^Title:\s*(.+)$/m) || [])[1] || '';
  const at = raw.indexOf('Markdown Content:');
  const body = at >= 0 ? raw.slice(at + 'Markdown Content:'.length) : raw;
  return { title: text(title.trim() || url.hostname, 200), text: body.trim() };
}

async function readDirect(url: URL): Promise<{ title: string; text: string }> {
  let res: Response;
  try {
    res = await fetch(url.toString(), {
      headers: { 'User-Agent': UA, Accept: 'text/html,application/xhtml+xml,text/plain;q=0.9' },
      redirect: 'follow',
      signal: timeout(),
    });
  } catch {
    throw new ApiError(502, 'That page could not be reached.');
  }
  /* A public address can redirect anywhere, so the landing place is checked. */
  try {
    const landed = new URL(res.url || url.toString());
    if (privateAddress(landed.hostname.toLowerCase())) throw new ApiError(400, 'That address is not on the public web.');
  } catch (err) {
    if (err instanceof ApiError) throw err;
  }
  if (!res.ok) {
    throw new ApiError(res.status === 401 || res.status === 403 ? 403 : 502,
      'That page would not open. Try another link.');
  }
  const raw = (await res.text()).slice(0, BODY_MAX);
  const type = String(res.headers.get('content-type') || '');
  const title = (raw.match(/<title[^>]*>([\s\S]*?)<\/title>/i) || [])[1] || url.hostname;
  const body = /html/i.test(type) || /<html/i.test(raw.slice(0, 2000)) ? stripHtml(raw) : raw;
  return { title: text(stripHtml(String(title)).trim() || url.hostname, 200), text: body.trim() };
}

function wikiTitle(url: URL): string {
  if (!/(^|\.)wikipedia\.org$/i.test(url.hostname)) return '';
  const match = url.pathname.match(/^\/wiki\/(.+)$/);
  return match ? decodeURIComponent(match[1]).replace(/_/g, ' ') : '';
}

/* The article as plain text. Stripping the menus off Wikipedia's own HTML
   leaves more navigation than article, and the API is free and exact. */
async function readWiki(url: URL, title: string): Promise<{ title: string; text: string }> {
  const res = await fetch(
    'https://' + url.hostname + '/w/api.php?action=query&prop=extracts&explaintext=1&redirects=1&format=json&origin=*'
      + '&titles=' + encodeURIComponent(title),
    { headers: { 'User-Agent': UA }, signal: timeout() },
  );
  if (!res.ok) throw new ApiError(502, 'Wikipedia answered ' + res.status + '.');
  const data: any = await res.json().catch(() => null);
  const pages = (data && data.query && data.query.pages) || {};
  const page: any = Object.values(pages)[0] || {};
  const body = String(page.extract || '').trim();
  if (!body) throw new ApiError(404, 'That article has no text.');
  return { title: String(page.title || title), text: body };
}

export async function readPage(url: URL): Promise<{ title: string; text: string; truncated: boolean; via: string }> {
  const title = wikiTitle(url);
  if (title) {
    try {
      return cap({ ...(await readWiki(url, title)), via: 'wikipedia' });
    } catch { /* an article that will not open is read like any other page */ }
  }
  /* Jina Reader needs no key: 20 requests a minute per address, and it turns a
     page into markdown without the menus. When it is busy or refuses, the page
     is read here instead. */
  if (Date.now() >= jinaOffUntil) try {
    const res = await fetch('https://r.jina.ai/' + url.toString(), {
      headers: { 'User-Agent': UA, Accept: 'text/plain', 'X-Respond-With': 'markdown' },
      signal: timeout(),
    });
    if (res.ok) {
      const raw = await res.text();
      if (raw && raw.length > 40) {
        const page = fromJina(raw, url);
        if (page.text) return cap({ ...page, via: 'jina' });
      }
    } else {
      console.warn('web.read jina answered', res.status);
      if (res.status === 401 || res.status === 403 || res.status === 429 || res.status >= 500) {
        jinaOffUntil = Date.now() + BLOCKED_PAUSE_MS;
      }
    }
  } catch (err) {
    console.warn('web.read jina', String((err as Error)?.message || err).slice(0, 120));
  }
  return cap({ ...(await readDirect(url)), via: 'direct' });
}

function cap(page: { title: string; text: string; via: string }) {
  const long = page.text.length > TEXT_MAX;
  return { title: page.title, text: long ? page.text.slice(0, TEXT_MAX) : page.text, truncated: long, via: page.via };
}

/* ---------------------------------------------------------------- weather */

const WMO: Record<number, string> = {
  0: 'Clear sky', 1: 'Mostly clear', 2: 'Partly cloudy', 3: 'Overcast',
  45: 'Fog', 48: 'Freezing fog',
  51: 'Light drizzle', 53: 'Drizzle', 55: 'Heavy drizzle', 56: 'Freezing drizzle', 57: 'Freezing drizzle',
  61: 'Light rain', 63: 'Rain', 65: 'Heavy rain', 66: 'Freezing rain', 67: 'Freezing rain',
  71: 'Light snow', 73: 'Snow', 75: 'Heavy snow', 77: 'Snow grains',
  80: 'Light showers', 81: 'Showers', 82: 'Heavy showers', 85: 'Snow showers', 86: 'Heavy snow showers',
  95: 'Thunderstorm', 96: 'Thunderstorm with hail', 99: 'Thunderstorm with hail',
};

export const condition = (code: unknown) => WMO[Number(code)] || 'Mixed weather';

export async function weatherAt(place: string): Promise<Record<string, unknown>> {
  const lookup = await fetch(
    'https://geocoding-api.open-meteo.com/v1/search?count=1&language=en&format=json&name='
      + encodeURIComponent(place),
    { headers: { 'User-Agent': UA }, signal: timeout() },
  );
  if (!lookup.ok) throw new ApiError(502, 'The weather service answered ' + lookup.status + '.');
  const found: any = await lookup.json().catch(() => null);
  const spot = ((found && found.results) || [])[0];
  if (!spot) throw new ApiError(404, 'No place called "' + text(place, 80) + '".');

  const forecast = await fetch(
    'https://api.open-meteo.com/v1/forecast?forecast_days=4&timezone=auto'
      + `&latitude=${spot.latitude}&longitude=${spot.longitude}`
      + '&current=temperature_2m,apparent_temperature,precipitation,weather_code,wind_speed_10m'
      + '&daily=weather_code,temperature_2m_max,temperature_2m_min,precipitation_probability_max',
    { headers: { 'User-Agent': UA }, signal: timeout() },
  );
  if (!forecast.ok) throw new ApiError(502, 'The weather service answered ' + forecast.status + '.');
  const data: any = await forecast.json().catch(() => null);
  if (!data || !data.current) throw new ApiError(502, 'The weather service sent nothing readable.');

  const daily = data.daily || {};
  const days = (daily.time || []).slice(0, 4).map((date: string, index: number) => ({
    date,
    condition: condition((daily.weather_code || [])[index]),
    minC: (daily.temperature_2m_min || [])[index],
    maxC: (daily.temperature_2m_max || [])[index],
    rainChance: (daily.precipitation_probability_max || [])[index],
  }));
  return {
    place: [spot.name, spot.admin1, spot.country].filter(Boolean).join(', '),
    timezone: String(spot.timezone || data.timezone || ''),
    current: {
      tempC: data.current.temperature_2m,
      feelsC: data.current.apparent_temperature,
      condition: condition(data.current.weather_code),
      windKph: data.current.wind_speed_10m,
      rainMm: data.current.precipitation,
    },
    days,
    source: 'open-meteo.com',
  };
}
