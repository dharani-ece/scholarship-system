import { neon } from "@neondatabase/serverless";
import { drizzle as drizzleNeon } from "drizzle-orm/neon-http";
import * as schema from "./schema";

type Db = ReturnType<typeof drizzleNeon<typeof schema>>;
type G = typeof globalThis & { __db?: Db; __dbReady?: Promise<void> };
const g = globalThis as G;

/** Production: Neon (needs DATABASE_URL). Local development with no DATABASE_URL: embedded
 *  Postgres (PGlite) stored in .data/pglite, migrated and seeded on first use. Never used on Vercel. */
const useLocal = () => !process.env.DATABASE_URL && !process.env.VERCEL;

export function db(): Db {
  if (g.__db) return g.__db;
  const url = process.env.DATABASE_URL;
  if (url) return (g.__db = drizzleNeon(neon(url), { schema }));
  if (!useLocal()) throw new Error("DATABASE_URL is not set");
  throw new Error("Local database not ready: call await dbReady() first");
}

/** Awaited by every route via handle(). No-op for Neon. */
export function dbReady(): Promise<void> {
  if (g.__db || !useLocal()) return Promise.resolve();
  return (g.__dbReady ??= initLocal().catch((e) => { g.__dbReady = undefined; throw e; }));
}

async function initLocal() {
  const { PGlite } = await import("@electric-sql/pglite");
  const { drizzle } = await import("drizzle-orm/pglite");
  const { migrate } = await import("drizzle-orm/pglite/migrator");
  const bcrypt = (await import("bcryptjs")).default;
  const { DEFAULT_TEMPLATES } = await import("../lib/email");
  (await import("node:fs")).mkdirSync(".data", { recursive: true });
  const client = new PGlite(".data/pglite");
  const local = drizzle(client, { schema });
  await migrate(local, { migrationsFolder: "./drizzle" });
  await local.insert(schema.emailTemplates).values(DEFAULT_TEMPLATES).onConflictDoNothing();
  // Local-only demo staff (see README); the seed script refuses to do this in production.
  const hash = await bcrypt.hash("demo1234", 10);
  await local.insert(schema.users).values([
    { name: "Demo Admin", email: "admin@demo.test", role: "admin", passwordHash: hash },
    { name: "Demo Officer", email: "officer@demo.test", role: "officer", passwordHash: hash },
  ]).onConflictDoNothing();
  g.__db = local as unknown as Db; // same query API; only the driver differs
}

export { schema };
