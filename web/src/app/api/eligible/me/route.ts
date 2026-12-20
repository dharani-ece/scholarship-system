import { eq } from "drizzle-orm";
import { db, schema } from "@/db/client";
import { check, isOpen, isProfileComplete, rankEligible, rankNotEligible } from "@/lib/eligibility";
import { err, handle, requireRole } from "@/lib/http";
import { toProfile, toRules } from "@/lib/mapping";
import { todayIn } from "@/lib/time";

export const GET = () => handle(async () => {
  const u = await requireRole("student");
  const [stu] = await db().select().from(schema.students).where(eq(schema.students.userId, u.id));
  if (!stu) return err(404, "Profile not found");
  const profile = toProfile(stu);
  if (!isProfileComplete(profile)) return Response.json({ profileComplete: false, eligible: [], notEligible: [] });
  const today = todayIn();
  const eligible: Parameters<typeof rankEligible>[0] = [];
  const notEligible: { scholarship: unknown; failures: string[]; deadline: string | null }[] = [];
  for (const s of await db().select().from(schema.scholarships)) {
    const rules = toRules(s);
    if (!isOpen(rules, today)) continue;
    const { budget: _b, ...pub } = s;
    const r = check(profile, rules);
    if (r.eligible) eligible.push({ item: pub, score: r.score, amount: Number(s.amount), deadline: s.deadline });
    else notEligible.push({ scholarship: pub, failures: r.failures, deadline: s.deadline });
  }
  return Response.json({ profileComplete: true, eligible: rankEligible(eligible), notEligible: rankNotEligible(notEligible) });
});
