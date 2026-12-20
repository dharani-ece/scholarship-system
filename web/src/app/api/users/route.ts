import { z } from "zod";
import { eq } from "drizzle-orm";
import { db, schema } from "@/db/client";
import { hashPassword } from "@/lib/auth";
import { err, handle, readJson, requireRole } from "@/lib/http";

const createStaff = z.object({
  name: z.string().trim().min(1), email: z.string().trim().toLowerCase().email(),
  password: z.string().min(8), role: z.enum(["officer", "admin"]), // staff creation allows officer and admin only
});

export const GET = () => handle(async () => {
  await requireRole("admin");
  const rows = await db().select({ id: schema.users.id, name: schema.users.name, email: schema.users.email,
    role: schema.users.role, isActive: schema.users.isActive }).from(schema.users);
  return Response.json(rows);
});

export const POST = (req: Request) => handle(async () => {
  await requireRole("admin");
  const b = await readJson(req, createStaff);
  const [dup] = await db().select({ id: schema.users.id }).from(schema.users).where(eq(schema.users.email, b.email));
  if (dup) return err(409, "Email already registered");
  const [u] = await db().insert(schema.users).values({ ...b, passwordHash: await hashPassword(b.password) }).returning();
  return Response.json({ id: u.id, email: u.email, role: u.role }, { status: 201 });
});
