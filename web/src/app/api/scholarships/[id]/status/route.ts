import { z } from "zod";
import { eq } from "drizzle-orm";
import { db, schema } from "@/db/client";
import { err, handle, readJson, requireRole } from "@/lib/http";
import { syncMatchesForAll } from "@/lib/matches";

export const PATCH = (req: Request, ctx: { params: Promise<{ id: string }> }) => handle(async () => {
  await requireRole("admin", "officer");
  const { status } = await readJson(req, z.object({ status: z.enum(["open", "closed"]) }));
  const r = await db().update(schema.scholarships).set({ status })
    .where(eq(schema.scholarships.id, Number((await ctx.params).id))).returning({ id: schema.scholarships.id });
  if (!r.length) return err(404, "Scholarship not found");
  await syncMatchesForAll();
  return Response.json({ status });
});
