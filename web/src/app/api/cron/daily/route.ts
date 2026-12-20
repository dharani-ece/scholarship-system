import { and, eq } from "drizzle-orm";
import { db, schema } from "@/db/client";
import { queueTemplate, sendDue } from "@/lib/email";
import { err, handle } from "@/lib/http";
import { syncMatchesForAll } from "@/lib/matches";
import { daysBetween, todayIn } from "@/lib/time";

export const maxDuration = 60;
const REMINDER_DAYS = [7, 1];

/** Order: refresh matches, queue reminders, queue new-match mail, then send. Safe to run twice. */
export const GET = (req: Request) => handle(async () => {
  const secret = process.env.CRON_SECRET;
  if (!secret || req.headers.get("authorization") !== `Bearer ${secret}`) return err(401, "Unauthorized");
  const started = Date.now();
  await syncMatchesForAll();
  const today = todayIn();
  let reminders = 0, newMatches = 0;

  const matches = await db().select({
    m: schema.eligibleMatches, s: schema.scholarships, st: schema.students, u: schema.users,
  }).from(schema.eligibleMatches)
    .innerJoin(schema.scholarships, eq(schema.scholarships.id, schema.eligibleMatches.scholarshipId))
    .innerJoin(schema.students, eq(schema.students.id, schema.eligibleMatches.studentId))
    .innerJoin(schema.users, eq(schema.users.id, schema.students.userId));

  for (const { m, s, st, u } of matches) {
    if (!u.isActive) continue;
    if (s.deadline) {
      const days = daysBetween(today, s.deadline);
      if (REMINDER_DAYS.includes(days)) {
        const done = await db().insert(schema.reminderLog)
          .values({ studentId: st.id, scholarshipId: s.id, daysBefore: days }).onConflictDoNothing().returning();
        if (done.length) {
          await queueTemplate("deadline_reminder", u.email, { student_name: u.name, scholarship_name: s.name, deadline: s.deadline, days });
          reminders++;
        }
      }
    }
    if (!m.notified) {
      if (u.optionalMail) await queueTemplate("new_match", u.email, { student_name: u.name, scholarship_name: s.name }, { mandatory: false });
      await db().update(schema.eligibleMatches).set({ notified: true })
        .where(and(eq(schema.eligibleMatches.id, m.id)));
      newMatches++;
    }
  }
  const budget = Math.max(0, maxDuration * 1000 * 0.8 - (Date.now() - started)); // ~80% of run time
  const sent = await sendDue(budget);
  return Response.json({ reminders, newMatches, ...sent });
});
