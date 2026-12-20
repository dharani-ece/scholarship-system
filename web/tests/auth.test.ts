import { beforeAll, describe, expect, it } from "vitest";

beforeAll(() => { process.env.AUTH_SECRET = "x".repeat(40); });

describe("tokens", () => {
  it("a reset token is never accepted as a session", async () => {
    const { signResetToken, verifySessionToken } = await import("@/lib/auth");
    expect(await verifySessionToken(await signResetToken(1, "hash12345678"))).toBeNull();
  });
  it("a session token is not a reset token", async () => {
    const { signSession, verifyResetToken } = await import("@/lib/auth");
    expect(await verifyResetToken(await signSession(1))).toBeNull();
  });
  it("session round trip and tamper detection", async () => {
    const { signSession, verifySessionToken } = await import("@/lib/auth");
    const t = await signSession(42);
    expect(await verifySessionToken(t)).toBe(42);
    expect(await verifySessionToken(t.slice(0, -2) + "xx")).toBeNull();
  });
  it("reset token binds to the last 8 chars of the hash", async () => {
    const { signResetToken, verifyResetToken } = await import("@/lib/auth");
    const r = await verifyResetToken(await signResetToken(7, "abcdefghIJKLMNOP"));
    expect(r).toEqual({ userId: 7, h: "IJKLMNOP" });
  });
});
