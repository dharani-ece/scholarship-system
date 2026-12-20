import { clearSessionCookie } from "@/lib/auth";
import { handle } from "@/lib/http";
export const POST = () => handle(async () => { await clearSessionCookie(); return Response.json({ ok: true }); });
