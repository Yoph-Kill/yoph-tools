/// <reference path="./cf.d.ts" />
/* worker — the only server the browser talks to, on Cloudflare.
 *
 * Same contract as the Supabase edge function it replaces: POST one JSON
 * body with an `action`, a session token in `Authorization: Bearer`, and
 * `{"error":{"code":…,"message":…}}` when something is refused. assets/cloud.js
 * needs no change, which is the point. */

import { createApi } from './api.ts';
import { ApiError, LIMITS, type Db, type Env } from './lib.ts';
import { makeStore } from './store.ts';

export type Bindings = {
  DB: D1Database;
  FILES?: R2Bucket;
  GEMINI_API_KEY?: string;
  ARCHIVE_AFTER_DAYS?: string;
  AI_DAILY_CALLS?: string;
};

/* D1's API is prepare/bind/all/run; the handlers speak `query(text, params)`. */
export function d1Db(db: D1Database): Db {
  return {
    async query<T>(text: string, params: unknown[] = []): Promise<T[]> {
      const statement = params.length ? db.prepare(text).bind(...params) : db.prepare(text);
      const result = await statement.all<T>();
      return (result.results || []) as T[];
    },
  };
}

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

export default {
  async fetch(request: Request, bindings: Bindings, ctx: ExecutionContext): Promise<Response> {
    const accept = request.headers.get('accept-encoding') || '';
    if (request.method === 'OPTIONS') return new Response('ok', { headers: CORS });

    const env: Env = {
      archiveAfterDays: Number(bindings.ARCHIVE_AFTER_DAYS || 30),
      aiKey: bindings.GEMINI_API_KEY || '',
      aiDaily: Number(bindings.AI_DAILY_CALLS || 300),
      FILES: bindings.FILES,
    };
    const api = createApi(d1Db(bindings.DB), env);

    try {
      if (request.method === 'GET') {
        const url = new URL(request.url);
        const action = url.searchParams.get('action') || '';
        if (action === 'shares.peek') {
          return reply(200, await api.handle('shares.peek', { token: url.searchParams.get('token') || '' }, ''), accept);
        }
        return reply(200, await api.handle('health', {}, ''), accept);
      }
      const text = await request.text();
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
      const header = request.headers.get('authorization') || '';
      const bearer = header.replace(/^Bearer\s+/i, '').trim();
      const body = await api.handle(action, payload, bearer || String(payload.token || ''));
      return reply(200, body, accept);
    } catch (err) {
      if (err instanceof ApiError) return reply(err.code, { error: { code: err.code, message: err.message } }, accept);
      console.error('yoph worker:', err);
      return reply(500, { error: { code: 500, message: 'Server error: ' + (err as Error).message } }, accept);
    }
  },

  /* The maintenance work a request should not wait for. */
  async scheduled(_event: ScheduledController, bindings: Bindings, ctx: ExecutionContext): Promise<void> {
    const env: Env = {
      archiveAfterDays: Number(bindings.ARCHIVE_AFTER_DAYS || 30),
      aiKey: bindings.GEMINI_API_KEY || '',
      aiDaily: Number(bindings.AI_DAILY_CALLS || 300),
      FILES: bindings.FILES,
    };
    const db = d1Db(bindings.DB);
    const store = makeStore(db);
    const api = createApi(db, env);
    ctx.waitUntil((async () => {
      await store.pruneDesktopCommands();
      await api.sweep();
    })());
  },
};
