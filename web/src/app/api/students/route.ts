import { and, eq, ilike, or } from "drizzle-orm";
import { db, schema } from "@/db/client";
import { handle, requireRole } from "@/lib/http";

export const GET = (req: Request) => handle(async () => {
  await requireRole("officer", "admin");
  const p = new URL(req.url).searchParams;
  const q = p.get("q"), dept = p.get("department"), year = p.get("year");
  const where = and(
    q ? or(ilike(schema.users.name, `%${q}%`), ilike(schema.users.email, `%${q}%`), ilike(schema.students.rollNo, `%${q}%`)) : undefined,
    dept ? eq(schema.students.department, dept) : undefined,
    year ? eq(schema.students.year, Number(year)) : undefined,
  );
  const rows = await db().select({
    id: schema.students.id, name: schema.users.name, email: schema.users.email, rollNo: schema.students.rollNo,
    department: schema.students.department, year: schema.students.year, marksPercent: schema.students.marksPercent,
  }).from(schema.students).innerJoin(schema.users, eq(schema.users.id, schema.students.userId)).where(where).limit(200);
  return Response.json(rows);
});
