import { randomUUID } from 'node:crypto';
import { eq } from 'drizzle-orm';
import { drizzle } from 'drizzle-orm/postgres-js';
import postgres from 'postgres';
import * as schema from './schema';

// Local operator tool. Never expose role assignment through a public route.
const url = process.env.DATABASE_URL;
const userId = process.argv[2];
if (
  !url ||
  !userId ||
  process.argv[3] !== '--confirm-local' ||
  process.env.ALLOW_LOCAL_ADMIN_BOOTSTRAP !== '1'
)
  throw new Error(
    'Local bootstrap requires DATABASE_URL, a user ID, --confirm-local and ALLOW_LOCAL_ADMIN_BOOTSTRAP=1',
  );
if (!['localhost', '127.0.0.1', '[::1]'].includes(new URL(url).hostname))
  throw new Error('Admin bootstrap is restricted to a loopback database');

const client = postgres(url, { max: 1, prepare: false });
try {
  const db = drizzle(client, { schema });
  await db.transaction(async (tx) => {
    const account = (
      await tx
        .select({ verified: schema.user.emailVerified })
        .from(schema.user)
        .where(eq(schema.user.id, userId))
        .limit(1)
    )[0];
    if (!account?.verified)
      throw new Error('A verified local account is required');
    const inserted = await tx
      .insert(schema.userRoles)
      .values({ userId, role: 'admin' })
      .onConflictDoNothing()
      .returning({ role: schema.userRoles.role });
    if (inserted.length)
      await tx.insert(schema.auditLogs).values({
        actorId: null,
        action: 'role.admin_bootstrapped_local',
        entityType: 'role',
        entityId: userId,
        metadata: {},
        correlationId: randomUUID(),
      });
  });
  console.log('Local admin bootstrap completed');
} finally {
  await client.end();
}
