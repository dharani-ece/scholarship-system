import { desc } from "drizzle-orm";
import { db, schema } from "@/db/client";
import { err, handle, readJson, requireRole } from "@/lib/http";
import { syncMatchesForAll } from "@/lib/matches";
import { toRow } from "@/lib/scholarship-io";
import { todayIn } from "@/lib/time";
import { normalizeScholarship, scholarshipBusinessErrors, scholarshipSchema } from "@/lib/validation/schemas";

export const GET = () => handle(async () => {
  const u = await requireRole();
  const rows = await db().select().from(schema.scholarships).orderBy(desc(schema.scholarships.id));
  if (u.role !== "student") return Response.json(rows);
  // Students see open ones only, never the budget.
  const today = todayIn();
  return Response.json(rows.filter((s) => s.status === "open" && (!s.deadline || s.deadline >= today))
    .map(({ budget: _budget, ...rest }) => rest));
});

export const POST = (req: Request) => handle(async () => {
  const u = await requireRole("admin", "officer");
  const input = normalizeScholarship(await readJson(req, scholarshipSchema));
  const bad = scholarshipBusinessErrors(input, todayIn(), { creating: true, role: u.role as "officer" | "admin" });
  if (bad) return err(u.role === "officer" && input.category === "college_approved" ? 403 : 422, bad);
  const [s] = await db().insert(schema.scholarships).values(toRow(input)).returning();
  await syncMatchesForAll();
  return Response.json(s, { status: 201 });
});
