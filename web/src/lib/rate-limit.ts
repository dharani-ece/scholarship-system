import { and, eq, gte, sql } from "drizzle-orm";
import { db, schema } from "@/db/client";
import { HttpError } from "./http";

const MAX = 5;
const WINDOW_MIN = 15;

/** 5 attempts per 15 minutes per email + IP, counted in login_attempts. */
export async function throttle(email: string, ip: string) {
  const key = `${email}|${ip}`;
  const since = new Date(Date.now() - WINDOW_MIN * 60_000);
  const [{ n }] = await db().select({ n: sql<number>`count(*)::int` }).from(schema.loginAttempts)
    .where(and(eq(schema.loginAttempts.key, key), gte(schema.loginAttempts.at, since)));
  if (n >= MAX) throw new HttpError(429, "Too many attempts. Try again in 15 minutes.");
  await db().insert(schema.loginAttempts).values({ key });
}

export const clientIp = (req: Request) => req.headers.get("x-forwarded-for")?.split(",")[0].trim() ?? "unknown";
