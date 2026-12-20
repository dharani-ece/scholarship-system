import { z } from "zod";
import { eq } from "drizzle-orm";
import { db, schema } from "@/db/client";
import { err, handle, readJson, requireRole } from "@/lib/http";

export const PATCH = (req: Request, ctx: { params: Promise<{ id: string }> }) => handle(async () => {
  const admin = await requireRole("admin");
  const id = Number((await ctx.params).id);
  const { isActive } = await readJson(req, z.object({ isActive: z.boolean() }));
  if (id === admin.id) return err(400, "Admins cannot disable their own account");
  const r = await db().update(schema.users).set({ isActive }).where(eq(schema.users.id, id)).returning({ id: schema.users.id });
  return r.length ? Response.json({ id, isActive }) : err(404, "User not found");
});
