/* One small adapter so the handlers only know `query(text, params)`.
 * postgres.js is used in production; the tests drive the same handlers with
 * PGlite, a Postgres compiled to WebAssembly. */

import postgres from 'npm:postgres@3.4.5';
import type { Db } from './lib.ts';

export function makeDb(url: string): Db {
  const sql = postgres(url, {
    prepare: false,      // Supabase's pooler runs transactions, not prepared statements
    max: 5,
    idle_timeout: 20,
    connect_timeout: 15,
  });
  return {
    async query<T>(text: string, params: unknown[] = []): Promise<T[]> {
      const rows = await sql.unsafe(text, params as never[]);
      return rows as unknown as T[];
    },
  };
}
