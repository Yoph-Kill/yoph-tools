/* supabase/functions/api — the only server the browser talks to. */

import { makeDb } from './db.ts';
import { createApi } from './api.ts';
import { ApiError, LIMITS, type Env } from './lib.ts';

const env: Env = {
  archiveUrl: Deno.env.get('ARCHIVE_URL') || '',
  archiveKey: Deno.env.get('ARCHIVE_KEY') || '',
  archiveAfterDays: Number(Deno.env.get('ARCHIVE_AFTER_DAYS') || 30),
  driveUrl: Deno.env.get('DRIVE_URL') || '',
  driveKey: Deno.env.get('DRIVE_KEY') || '',
  aiKey: Deno.env.get('GEMINI_API_KEY') || '',
  aiDaily: Number(Deno.env.get('AI_DAILY_CALLS') || 300),
};

const dbUrl = Deno.env.get('SUPABASE_DB_URL') || '';
const api = dbUrl ? createApi(makeDb(dbUrl), env) : null;

const CORS: Record<string, string> = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'content-type, authorization, apikey',
  'Access-Control-Allow-Methods': 'POST, GET, OPTIONS',
};

function reply(status: number, body: unknown): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: Object.assign({ 'Content-Type': 'application/json; charset=utf-8' }, CORS),
  });
}

Deno.serve(async (req: Request) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: CORS });
  if (!api) {
    return reply(500, { error: { code: 500, message: 'The server has no database (SUPABASE_DB_URL is not set).' } });
  }
  try {
    if (req.method === 'GET') {
      const url = new URL(req.url);
      const action = url.searchParams.get('action') || '';
      if (action === 'shares.peek') {
        return reply(200, await api.handle('shares.peek', { token: url.searchParams.get('token') || '' }, ''));
      }
      return reply(200, await api.handle('health', {}, ''));
    }
    const text = await req.text();
    if (text.length > LIMITS.maxBody) {
      return reply(413, { error: { code: 413, message: 'That request is too large.' } });
    }
    let payload: Record<string, unknown>;
    try { payload = JSON.parse(text); } catch {
      return reply(400, { error: { code: 400, message: 'Body was not JSON.' } });
    }
    const action = String(payload.action || '');
    /* The session token comes in the Authorization header; the body field is
       still read so older clients keep working. */
    const header = req.headers.get('authorization') || '';
    const bearer = header.replace(/^Bearer\s+/i, '').trim();
    const body = await api.handle(action, payload, bearer || String(payload.token || ''));
    return reply(200, body);
  } catch (err) {
    if (err instanceof ApiError) return reply(err.code, { error: { code: err.code, message: err.message } });
    console.error('yoph api:', err);
    return reply(500, { error: { code: 500, message: 'Server error: ' + (err as Error).message } });
  }
});
