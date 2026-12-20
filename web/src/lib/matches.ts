/** Match syncing (SPEC section 9): keep `notified` on rows that stay matched, delete rows that no
 *  longer match, never duplicate (unique constraint + onConflictDoNothing). */
import { and, eq, inArray } from "drizzle-orm";
import { db, schema } from "@/db/client";
import { matchFor } from "./eligibility";
import { toProfile, toRules } from "./mapping";
import { todayIn } from "./time";

export async function syncMatchesForStudent(studentId: number) {
  const d = db();
  const [student] = await d.select().from(schema.students).where(eq(schema.students.id, studentId));
  if (!student) return;
  const scholarships = await d.select().from(schema.scholarships);
  const today = todayIn();
  const profile = toProfile(student);
  const want = new Map<number, { score: number; reason: string }>();
  for (const s of scholarships) {
    const r = matchFor(profile, toRules(s), today);
    if (r) want.set(s.id, { score: r.score, reason: `Meets all ${(r.score - 60) / 8} eligibility rule(s)` });
  }
  const have = await d.select().from(schema.eligibleMatches).where(eq(schema.eligibleMatches.studentId, studentId));
  const stale = have.filter((m) => !want.has(m.scholarshipId)).map((m) => m.id);
  if (stale.length) await d.delete(schema.eligibleMatches).where(inArray(schema.eligibleMatches.id, stale));
  for (const [scholarshipId, v] of want) {
    const existing = have.find((m) => m.scholarshipId === scholarshipId);
    if (existing) {
      await d.update(schema.eligibleMatches).set({ matchScore: v.score, reason: v.reason })
        .where(eq(schema.eligibleMatches.id, existing.id)); // notified untouched
    } else {
      await d.insert(schema.eligibleMatches)
        .values({ studentId, scholarshipId, matchScore: v.score, reason: v.reason }).onConflictDoNothing();
    }
  }
}

export async function syncMatchesForAll() {
  const all = await db().select({ id: schema.students.id }).from(schema.students);
  for (const s of all) await syncMatchesForStudent(s.id);
  return all.length;
}

export async function matchedStudentIds(scholarshipId: number) {
  return db().select().from(schema.eligibleMatches)
    .where(and(eq(schema.eligibleMatches.scholarshipId, scholarshipId)));
}
