import { eq } from "drizzle-orm";
import { db, schema } from "@/db/client";
import { err, handle, readJson, requireRole } from "@/lib/http";
import { syncMatchesForAll } from "@/lib/matches";
import { toRow } from "@/lib/scholarship-io";
import { todayIn } from "@/lib/time";
import { normalizeScholarship, scholarshipBusinessErrors, scholarshipSchema } from "@/lib/validation/schemas";

type Ctx = { params: Promise<{ id: string }> };

export const GET = (_r: Request, ctx: Ctx) => handle(async () => {
  const u = await requireRole();
  const [s] = await db().select().from(schema.scholarships).where(eq(schema.scholarships.id, Number((await ctx.params).id)));
  if (!s) return err(404, "Scholarship not found");
  if (u.role === "student") {
    if (s.status !== "open") return err(404, "Scholarship not found");
    const { budget: _b, ...rest } = s;
    return Response.json(rest);
  }
  return Response.json(s);
});

export const PUT = (req: Request, ctx: Ctx) => handle(async () => {
  const u = await requireRole("admin", "officer");
  const id = Number((await ctx.params).id);
  const [cur] = await db().select().from(schema.scholarships).where(eq(schema.scholarships.id, id));
  if (!cur) return err(404, "Scholarship not found");
  const input = normalizeScholarship(await readJson(req, scholarshipSchema));
  if (input.category !== cur.category) return err(422, "Category cannot change");
  if (u.role === "officer" && cur.category === "college_approved") return err(403, "Officers cannot edit college scholarships");
  const bad = scholarshipBusinessErrors(input, todayIn(), { creating: false, role: u.role as "officer" | "admin" });
  if (bad) return err(422, bad);
  const [s] = await db().update(schema.scholarships).set(toRow(input)).where(eq(schema.scholarships.id, id)).returning();
  await syncMatchesForAll();
  return Response.json(s);
});
