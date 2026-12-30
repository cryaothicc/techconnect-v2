import { sql } from 'drizzle-orm';
import type { PostgresJsDatabase } from 'drizzle-orm/postgres-js';

export async function lockUserPair<T extends Record<string, unknown>>(
  db: PostgresJsDatabase<T>,
  a: string,
  b: string,
) {
  const key = JSON.stringify([a, b].sort());
  await db.execute(
    sql`select pg_advisory_xact_lock(hashtextextended(${key}, 0))`,
  );
}
