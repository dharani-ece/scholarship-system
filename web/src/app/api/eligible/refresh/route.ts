import { handle, requireRole } from "@/lib/http";
import { syncMatchesForAll } from "@/lib/matches";

export const POST = () => handle(async () => {
  await requireRole("admin");
  return Response.json({ studentsRecomputed: await syncMatchesForAll() });
});
