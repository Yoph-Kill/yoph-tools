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
  WEB_DAILY_CALLS?: string;
  TAVILY_API_KEY?: string;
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

/* Compression is left to the edge, which does it for every JSON reply the
   client says it can take. Doing it here as well produced a gzipped body whose
   Content-Encoding header did not survive the hop, so the browser was handed
   binary that it had no reason to unpack. */
function reply(status: number, body: unknown): Response {
  const headers: Record<string, string> = Object.assign(
    { 'Content-Type': 'application/json; charset=utf-8', Vary: 'Accept-Encoding' }, CORS,
  );
  return new Response(JSON.stringify(body), { status, headers });
}

export default {
  async fetch(request: Request, bindings: Bindings, ctx: ExecutionContext): Promise<Response> {
    if (request.method === 'OPTIONS') return new Response('ok', { headers: CORS });

    const env: Env = {
      archiveAfterDays: Number(bindings.ARCHIVE_AFTER_DAYS || 30),
      aiKey: bindings.GEMINI_API_KEY || '',
      aiDaily: Number(bindings.AI_DAILY_CALLS || 300),
      webDaily: Number(bindings.WEB_DAILY_CALLS || 60),
      tavilyKey: bindings.TAVILY_API_KEY || '',
      FILES: bindings.FILES,
    };
    const api = createApi(d1Db(bindings.DB), env);

    try {
      if (request.method === 'GET') {
        const url = new URL(request.url);
        const action = url.searchParams.get('action') || '';
        if (action === 'shares.peek') {
          return reply(200, await api.handle('shares.peek', { token: url.searchParams.get('token') || '' }, ''));
        }
        return reply(200, await api.handle('health', {}, ''));
      }
      const text = await request.text();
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
      const header = request.headers.get('authorization') || '';
      const bearer = header.replace(/^Bearer\s+/i, '').trim();
      const body = await api.handle(action, payload, bearer || String(payload.token || ''));
      return reply(200, body);
    } catch (err) {
      if (err instanceof ApiError) return reply(err.code, { error: { code: err.code, message: err.message } });
      console.error('yoph worker:', err);
      return reply(500, { error: { code: 500, message: 'Server error: ' + (err as Error).message } });
    }
  },

  /* The maintenance work a request should not wait for. */
  async scheduled(_event: ScheduledController, bindings: Bindings, ctx: ExecutionContext): Promise<void> {
    const env: Env = {
      archiveAfterDays: Number(bindings.ARCHIVE_AFTER_DAYS || 30),
      aiKey: bindings.GEMINI_API_KEY || '',
      aiDaily: Number(bindings.AI_DAILY_CALLS || 300),
      webDaily: Number(bindings.WEB_DAILY_CALLS || 60),
      tavilyKey: bindings.TAVILY_API_KEY || '',
      FILES: bindings.FILES,
    };
    const db = d1Db(bindings.DB);
    const store = makeStore(db);
    const api = createApi(db, env);
    ctx.waitUntil((async () => {
      await store.pruneDesktopCommands();
      await store.pruneWebCache();
      await api.sweep();
    })());
  },
};
