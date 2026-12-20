import { NextResponse } from "next/server";
import { ZodType } from "zod";
import { currentUser, type User } from "./auth";
import { dbReady } from "@/db/client";

export class HttpError extends Error {
  constructor(public status: number, message: string) { super(message); }
}
export const err = (status: number, message: string) => NextResponse.json({ error: message }, { status });

/** Run a handler; HttpError becomes {error}, anything else a generic 500 (no internals leaked). */
export async function handle(fn: () => Promise<Response>): Promise<Response> {
  try { await dbReady(); return await fn(); }
  catch (e) {
    if (e instanceof HttpError) return err(e.status, e.message);
    console.error(e);
    return err(500, "Internal server error");
  }
}

/** State-changing routes accept JSON only and check Origin against APP_URL. */
export async function readJson<T>(req: Request, schemaOrNull: ZodType<T>): Promise<T> {
  if (!(req.headers.get("content-type") ?? "").includes("application/json")) throw new HttpError(400, "JSON body required");
  const origin = req.headers.get("origin");
  const site = process.env.APP_URL;
  if (origin && site && new URL(site).origin !== origin) throw new HttpError(403, "Bad origin");
  let raw: unknown;
  try { raw = await req.json(); } catch { throw new HttpError(400, "Invalid JSON"); }
  const parsed = schemaOrNull.safeParse(raw);
  if (!parsed.success) throw new HttpError(422, parsed.error.issues.map((i) => i.message).join("; "));
  return parsed.data;
}

export type Role = User["role"];
/** Real check, repeated in every handler (the proxy only redirects). 401 signed out, 403 wrong role. */
export async function requireRole(...roles: Role[]): Promise<User> {
  const u = await currentUser();
  if (!u) throw new HttpError(401, "Not signed in");
  if (roles.length && !roles.includes(u.role)) throw new HttpError(403, "Not allowed");
  return u;
}
