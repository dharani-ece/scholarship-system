import { handle, requireRole } from "@/lib/http";
export const GET = () => handle(async () => {
  const u = await requireRole();
  return Response.json({ id: u.id, name: u.name, email: u.email, role: u.role });
});
