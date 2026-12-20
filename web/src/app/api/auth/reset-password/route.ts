import { eq } from "drizzle-orm";
import { db, schema } from "@/db/client";
import { hashPassword, verifyResetToken } from "@/lib/auth";
import { err, handle, readJson } from "@/lib/http";
import { passwordResetSchema } from "@/lib/validation/schemas";

export const POST = (req: Request) => handle(async () => {
  const { token, password } = await readJson(req, passwordResetSchema);
  const t = await verifyResetToken(token);
  if (!t) return err(400, "Invalid or expired reset link");
  const [u] = await db().select().from(schema.users).where(eq(schema.users.id, t.userId));
  if (!u || !u.isActive || u.passwordHash.slice(-8) !== t.h) return err(400, "Invalid or expired reset link"); // already used
  await db().update(schema.users).set({ passwordHash: await hashPassword(password) }).where(eq(schema.users.id, u.id));
  return Response.json({ ok: true });
});
