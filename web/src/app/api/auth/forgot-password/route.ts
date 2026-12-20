import { eq } from "drizzle-orm";
import { db, schema } from "@/db/client";
import { signResetToken } from "@/lib/auth";
import { queueTemplate } from "@/lib/email";
import { handle, readJson } from "@/lib/http";
import { clientIp, throttle } from "@/lib/rate-limit";
import { forgotSchema } from "@/lib/validation/schemas";

export const POST = (req: Request) => handle(async () => {
  const { email } = await readJson(req, forgotSchema);
  await throttle(email, clientIp(req));
  const [u] = await db().select().from(schema.users).where(eq(schema.users.email, email));
  if (u && u.isActive) {
    const token = await signResetToken(u.id, u.passwordHash);
    await queueTemplate("password_reset", u.email, { student_name: u.name, reset_link: `${process.env.APP_URL}/reset-password?token=${token}` });
  }
  return Response.json({ ok: true, message: "If that email exists, a reset link has been sent." }); // same answer either way
});
