import { z } from "zod";
import { eq, sql } from "drizzle-orm";
import { db, schema } from "@/db/client";
import { isOpen, isProfileComplete, check } from "@/lib/eligibility";
import { queueTemplate } from "@/lib/email";
import { err, handle, readJson, requireRole } from "@/lib/http";
import { toProfile, toRules } from "@/lib/mapping";
import { todayIn } from "@/lib/time";

const body = z.object({ scholarshipId: z.number().int().positive() });

export const GET = () => handle(async () => {
  const u = await requireRole("student");
  const [stu] = await db().select().from(schema.students).where(eq(schema.students.userId, u.id));
  if (!stu) return Response.json([]);
  return Response.json(await db().select().from(schema.applications).where(eq(schema.applications.studentId, stu.id)));
});

/** Apply (college scholarships). Blocked if not eligible, deadline passed, profile incomplete or already applied. */
export const POST = (req: Request) => handle(async () => {
  const u = await requireRole("student");
  const { scholarshipId } = await readJson(req, body);
  const [stu] = await db().select().from(schema.students).where(eq(schema.students.userId, u.id));
  const [sch] = await db().select().from(schema.scholarships).where(eq(schema.scholarships.id, scholarshipId));
  if (!stu || !sch) return err(404, "Not found");
  const profile = toProfile(stu);
  if (!isProfileComplete(profile)) return err(422, "Complete your profile before applying");
  if (!isOpen(toRules(sch), todayIn())) return err(422, "This scholarship is closed or past its deadline");
  if (sch.category !== "college_approved") return err(422, "Apply to outside scholarships on the provider's site, then record it in the tracker");
  const r = check(profile, toRules(sch));
  if (!r.eligible) return err(422, `Not eligible: ${r.failures.join("; ")}`);
  const year = todayIn().slice(0, 4);
  try {
    const [seq] = await db().select({ n: sql<number>`count(*)::int + 1` }).from(schema.applications);
    const refNo = `SCH-${year}-${String(seq.n).padStart(5, "0")}`;
    const [app] = await db().insert(schema.applications).values({
      refNo, studentId: stu.id, scholarshipId, status: "submitted", submittedAt: new Date(),
    }).returning();
    await queueTemplate("application_submitted", u.email, { student_name: u.name, ref_no: refNo, scholarship_name: sch.name });
    return Response.json(app, { status: 201 });
  } catch (e) {
    if (String((e as { message?: string }).message).includes("applications_student_scholarship")) return err(409, "You have already applied");
    throw e;
  }
});
