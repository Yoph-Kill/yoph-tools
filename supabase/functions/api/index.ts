/* supabase/functions/api — the only server the browser talks to. */

import { makeDb } from './db.ts';
import { createApi } from './api.ts';
import { ApiError, LIMITS, RawReply, type Env } from './lib.ts';

const env: Env = {
  archiveUrl: Deno.env.get('ARCHIVE_URL') || '',
  archiveKey: Deno.env.get('ARCHIVE_KEY') || '',
  archiveAfterDays: Number(Deno.env.get('ARCHIVE_AFTER_DAYS') || 30),
  driveUrl: Deno.env.get('DRIVE_URL') || '',
  driveKey: Deno.env.get('DRIVE_KEY') || '',
  aiKey: Deno.env.get('GEMINI_API_KEY') || '',
  aiDaily: Number(Deno.env.get('AI_DAILY_CALLS') || 300),
  rawKey: Deno.env.get('RAW_LINK_KEY') || Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') || '',
};

const dbUrl = Deno.env.get('SUPABASE_DB_URL') || '';
const api = dbUrl ? createApi(makeDb(dbUrl), env) : null;

const CORS: Record<string, string> = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'content-type, authorization, apikey',
  'Access-Control-Allow-Methods': 'POST, GET, OPTIONS',
};

function reply(status: number, body: unknown, accept = ''): Response {
  const text = JSON.stringify(body);
  const headers: Record<string, string> = Object.assign(
    { 'Content-Type': 'application/json; charset=utf-8', Vary: 'Accept-Encoding' }, CORS,
  );
  /* Text and base64 both shrink a lot; a tree reply is the biggest thing the
     site sends, so compressing it is the cheapest saving there is. */
  if (text.length > 1024 && /\bgzip\b/i.test(accept)) {
    const gz = new Blob([text]).stream().pipeThrough(new CompressionStream('gzip'));
    headers['Content-Encoding'] = 'gzip';
    return new Response(gz, { status, headers });
  }
  return new Response(text, { status, headers });
}

/* Bytes go out as they are: no base64, no JSON, and a cache header that lets
   the browser keep them. A picture that has not changed is fetched once. */
function rawResponse(reply: RawReply, accept: string): Response {
  /* Response and Blob take an ArrayBuffer, not a view over one. */
  const buffer = reply.bytes.buffer.slice(
    reply.bytes.byteOffset, reply.bytes.byteOffset + reply.bytes.byteLength,
  ) as ArrayBuffer;
  const headers: Record<string, string> = Object.assign({
    'Content-Type': reply.mime,
    'Content-Length': String(reply.bytes.length),
    'Cache-Control': 'private, max-age=31536000, immutable',
    ETag: '"' + reply.etag + '"',
    Vary: 'Accept-Encoding',
  }, CORS);
  if (reply.bytes.length > 1024 && /\bgzip\b/i.test(accept) && /^text\/|json|svg/i.test(reply.mime)) {
    const gz = new Blob([buffer]).stream().pipeThrough(new CompressionStream('gzip'));
    headers['Content-Encoding'] = 'gzip';
    delete headers['Content-Length'];
    return new Response(gz, { status: 200, headers });
  }
  return new Response(buffer, { status: 200, headers });
}

Deno.serve(async (req: Request) => {
  const accept = req.headers.get('accept-encoding') || '';
  if (req.method === 'OPTIONS') return new Response('ok', { headers: CORS });
  if (!api) {
    return reply(500, { error: { code: 500, message: 'The server has no database (SUPABASE_DB_URL is not set).' } }, accept);
  }
  try {
    if (req.method === 'GET') {
      const url = new URL(req.url);
      const action = url.searchParams.get('action') || '';
      if (action === 'shares.peek') {
        return reply(200, await api.handle('shares.peek', { token: url.searchParams.get('token') || '' }, ''), accept);
      }
      if (action === 'files.raw') {
        const body = await api.handle('files.raw', {
          id: url.searchParams.get('id') || '',
          exp: url.searchParams.get('exp') || '',
          sig: url.searchParams.get('sig') || '',
        }, '');
        return body instanceof RawReply ? rawResponse(body, accept) : reply(200, body, accept);
      }
      return reply(200, await api.handle('health', {}, ''), accept);
    }
    const text = await req.text();
    if (text.length > LIMITS.maxBody) {
      return reply(413, { error: { code: 413, message: 'That request is too large.' } }, accept);
    }
    let payload: Record<string, unknown>;
    try { payload = JSON.parse(text); } catch {
      return reply(400, { error: { code: 400, message: 'Body was not JSON.' } }, accept);
    }
    const action = String(payload.action || '');
    /* The session token comes in the Authorization header; the body field is
       still read so older clients keep working. */
    const header = req.headers.get('authorization') || '';
    const bearer = header.replace(/^Bearer\s+/i, '').trim();
    const body = await api.handle(action, payload, bearer || String(payload.token || ''));
    return reply(200, body, accept);
  } catch (err) {
    if (err instanceof ApiError) return reply(err.code, { error: { code: err.code, message: err.message } }, accept);
    console.error('yoph api:', err);
    return reply(500, { error: { code: 500, message: 'Server error: ' + (err as Error).message } }, accept);
  }
});
