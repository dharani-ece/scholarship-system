import { eq } from "drizzle-orm";
import { db, schema } from "@/db/client";
import { err, handle, readJson, requireRole } from "@/lib/http";
import { syncMatchesForStudent } from "@/lib/matches";
import { profileSchema } from "@/lib/validation/schemas";

export const GET = () => handle(async () => {
  const u = await requireRole("student");
  const [s] = await db().select().from(schema.students).where(eq(schema.students.userId, u.id));
  return s ? Response.json(s) : err(404, "Profile not found");
});

export const PUT = (req: Request) => handle(async () => {
  const u = await requireRole("student");
  const b = await readJson(req, profileSchema);
  const [s] = await db().update(schema.students).set({
    rollNo: b.rollNo ?? null, department: b.department, year: b.year, marksPercent: String(b.marksPercent),
    familyIncome: String(b.familyIncome), category: b.category, gender: b.gender, dob: b.dob ?? null, address: b.address ?? null,
  }).where(eq(schema.students.userId, u.id)).returning();
  if (!s) return err(404, "Profile not found");
  await syncMatchesForStudent(s.id); // saving refreshes matches
  return Response.json(s);
});
