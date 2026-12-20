import { eq } from "drizzle-orm";
import { db, schema } from "@/db/client";
import { handle, requireRole } from "@/lib/http";

export const GET = (_r: Request, ctx: { params: Promise<{ id: string }> }) => handle(async () => {
  await requireRole("officer", "admin");
  const rows = await db().select({
    studentId: schema.students.id, name: schema.users.name, email: schema.users.email, rollNo: schema.students.rollNo,
    department: schema.students.department, year: schema.students.year, score: schema.eligibleMatches.matchScore,
  }).from(schema.eligibleMatches)
    .innerJoin(schema.students, eq(schema.students.id, schema.eligibleMatches.studentId))
    .innerJoin(schema.users, eq(schema.users.id, schema.students.userId))
    .where(eq(schema.eligibleMatches.scholarshipId, Number((await ctx.params).id)));
  return Response.json(rows.sort((a, b) => b.score - a.score)); // best fit first
});
