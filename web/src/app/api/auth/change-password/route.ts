import { eq } from "drizzle-orm";
import { db, schema } from "@/db/client";
import { hashPassword, verifyPassword } from "@/lib/auth";
import { err, handle, readJson, requireRole } from "@/lib/http";
import { changePasswordSchema } from "@/lib/validation/schemas";

export const POST = (req: Request) => handle(async () => {
  const u = await requireRole();
  const b = await readJson(req, changePasswordSchema);
  if (!(await verifyPassword(b.currentPassword, u.passwordHash))) return err(400, "Current password is wrong");
  await db().update(schema.users).set({ passwordHash: await hashPassword(b.newPassword) }).where(eq(schema.users.id, u.id));
  return Response.json({ ok: true });
});
