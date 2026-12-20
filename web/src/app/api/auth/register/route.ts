import { eq } from "drizzle-orm";
import { db, schema } from "@/db/client";
import { hashPassword, setSessionCookie } from "@/lib/auth";
import { queueTemplate } from "@/lib/email";
import { err, handle, readJson } from "@/lib/http";
import { registerSchema } from "@/lib/validation/schemas";

export const POST = (req: Request) => handle(async () => {
  const body = await readJson(req, registerSchema);
  const [exists] = await db().select({ id: schema.users.id }).from(schema.users).where(eq(schema.users.email, body.email));
  if (exists) return err(409, "Email already registered");
  // role is never read from the request: registration always creates a student
  const [u] = await db().insert(schema.users).values({
    name: body.name, email: body.email, phone: body.phone, passwordHash: await hashPassword(body.password), role: "student",
  }).returning();
  await db().insert(schema.students).values({ userId: u.id });
  await queueTemplate("welcome", u.email, { student_name: u.name });
  await setSessionCookie(u.id);
  return Response.json({ id: u.id, name: u.name, email: u.email, role: u.role }, { status: 201 });
});
