import { eq } from "drizzle-orm";
import { db, schema } from "@/db/client";
import { setSessionCookie, verifyPassword } from "@/lib/auth";
import { err, handle, readJson } from "@/lib/http";
import { clientIp, throttle } from "@/lib/rate-limit";
import { loginSchema } from "@/lib/validation/schemas";

export const POST = (req: Request) => handle(async () => {
  const { email, password } = await readJson(req, loginSchema);
  await throttle(email, clientIp(req));
  const [u] = await db().select().from(schema.users).where(eq(schema.users.email, email));
  // Same message for unknown email, wrong password and disabled account.
  if (!u || !u.isActive || !(await verifyPassword(password, u.passwordHash))) return err(401, "Invalid email or password");
  await setSessionCookie(u.id);
  return Response.json({ id: u.id, name: u.name, email: u.email, role: u.role });
});
