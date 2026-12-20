import bcrypt from "bcryptjs";
import { SignJWT, jwtVerify } from "jose";
import { cookies } from "next/headers";
import { eq } from "drizzle-orm";
import { db, schema } from "@/db/client";

export const SESSION_COOKIE = "session";
const SESSION_SECONDS = 8 * 60 * 60;
const RESET_SECONDS = 30 * 60;

function key(): Uint8Array {
  const s = process.env.AUTH_SECRET;
  if (!s || s.length < 32) throw new Error("AUTH_SECRET must be set (32+ characters)");
  return new TextEncoder().encode(s);
}

export const hashPassword = (pw: string) => bcrypt.hash(pw, 10);
export const verifyPassword = (pw: string, hash: string) => bcrypt.compare(pw, hash);

/** Session JWT carries the user id only. */
export async function signSession(userId: number): Promise<string> {
  return new SignJWT({ purpose: "session" })
    .setProtectedHeader({ alg: "HS256" }).setSubject(String(userId))
    .setIssuedAt().setExpirationTime(`${SESSION_SECONDS}s`).sign(key());
}

export async function verifySessionToken(token: string): Promise<number | null> {
  try {
    const { payload } = await jwtVerify(token, key(), { algorithms: ["HS256"] });
    if (payload.purpose !== "session" || !payload.sub) return null; // a reset token is never a session
    return Number(payload.sub);
  } catch { return null; }
}

/** Reset token is tied to the last 8 chars of the current hash, so it works once. */
export async function signResetToken(userId: number, passwordHash: string): Promise<string> {
  return new SignJWT({ purpose: "reset", h: passwordHash.slice(-8) })
    .setProtectedHeader({ alg: "HS256" }).setSubject(String(userId))
    .setIssuedAt().setExpirationTime(`${RESET_SECONDS}s`).sign(key());
}

export async function verifyResetToken(token: string): Promise<{ userId: number; h: string } | null> {
  try {
    const { payload } = await jwtVerify(token, key(), { algorithms: ["HS256"] });
    if (payload.purpose !== "reset" || !payload.sub || typeof payload.h !== "string") return null;
    return { userId: Number(payload.sub), h: payload.h };
  } catch { return null; }
}

export async function setSessionCookie(userId: number) {
  (await cookies()).set(SESSION_COOKIE, await signSession(userId), {
    httpOnly: true, secure: process.env.NODE_ENV === "production", sameSite: "lax", path: "/", maxAge: SESSION_SECONDS,
  });
}
export async function clearSessionCookie() { (await cookies()).delete(SESSION_COOKIE); }

export type User = typeof schema.users.$inferSelect;

/** Re-reads the user on every request, so a disabled account is locked out at once. */
export async function currentUser(): Promise<User | null> {
  const token = (await cookies()).get(SESSION_COOKIE)?.value;
  if (!token) return null;
  const id = await verifySessionToken(token);
  if (!id) return null;
  const [u] = await db().select().from(schema.users).where(eq(schema.users.id, id)).limit(1);
  return u && u.isActive ? u : null;
}
