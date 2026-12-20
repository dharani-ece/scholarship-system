import bcrypt from "bcryptjs";
import { db, schema } from "./client";
import { DEFAULT_TEMPLATES } from "../lib/email";

/** Refuses production unless SEED_DEMO=true. Demo accounts use a known password: never load them in production. */
async function main() {
  if (process.env.VERCEL_ENV === "production" && process.env.SEED_DEMO !== "true") {
    throw new Error("Refusing to seed demo data in production (set SEED_DEMO=true to override)");
  }
  await db().insert(schema.emailTemplates).values(DEFAULT_TEMPLATES).onConflictDoNothing();
  const adminEmail = process.env.ADMIN_EMAIL, adminPw = process.env.ADMIN_PASSWORD;
  if (adminEmail && adminPw) {
    await db().insert(schema.users).values({ name: "Admin", email: adminEmail.toLowerCase(), role: "admin",
      passwordHash: await bcrypt.hash(adminPw, 10) }).onConflictDoNothing();
  }
  if (process.env.SEED_DEMO === "true") {
    const hash = await bcrypt.hash("demo1234", 10);
    await db().insert(schema.users).values([
      { name: "Demo Admin", email: "admin@demo.test", role: "admin", passwordHash: hash },
      { name: "Demo Officer", email: "officer@demo.test", role: "officer", passwordHash: hash },
    ]).onConflictDoNothing();
  }
  console.log("Seed complete");
}
main().catch((e) => { console.error(e); process.exit(1); });
