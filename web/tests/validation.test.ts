import { describe, expect, it } from "vitest";
import { normalizeScholarship, profileSchema, registerSchema, scholarshipBusinessErrors, scholarshipSchema } from "@/lib/validation/schemas";

const base = { name: "Merit Award", category: "college_approved" as const, amount: 1000 };

describe("register", () => {
  it("lowercases email and rejects short passwords", () => {
    expect(registerSchema.parse({ name: "A", email: "A@X.COM", password: "12345678" }).email).toBe("a@x.com");
    expect(registerSchema.safeParse({ name: "A", email: "a@x.com", password: "123" }).success).toBe(false);
  });
  it("never accepts a role from the body", () =>
    expect(registerSchema.safeParse({ name: "A", email: "a@x.com", password: "12345678", role: "admin" }).success).toBe(false));
});

describe("scholarship input", () => {
  it("name length and ranges", () => {
    expect(scholarshipSchema.safeParse({ ...base, name: "ab" }).success).toBe(false);
    expect(scholarshipSchema.safeParse({ ...base, minMarks: 101 }).success).toBe(false);
    expect(scholarshipSchema.safeParse({ ...base, allowedYears: [7] }).success).toBe(false);
    expect(scholarshipSchema.safeParse({ ...base, amount: -1 }).success).toBe(false);
  });
  it("link must be http(s)", () => {
    expect(scholarshipSchema.safeParse({ ...base, officialLink: "ftp://x" }).success).toBe(false);
    expect(scholarshipSchema.safeParse({ ...base, officialLink: "https://x.org" }).success).toBe(true);
  });
  it("past deadline rejected on create only", () => {
    const i = scholarshipSchema.parse({ ...base, deadline: "2020-01-01" });
    expect(scholarshipBusinessErrors(i, "2026-12-20", { creating: true, role: "admin" })).toMatch(/past deadline/);
    expect(scholarshipBusinessErrors(i, "2026-12-20", { creating: false, role: "admin" })).toBeNull();
  });
  it("officers cannot create college scholarships", () =>
    expect(scholarshipBusinessErrors(scholarshipSchema.parse(base), "2026-12-20", { creating: true, role: "officer" })).toMatch(/Officers/));
  it("outside needs provider, non-college type, and link", () => {
    const o = scholarshipSchema.parse({ ...base, category: "outside", providerType: "college" });
    expect(scholarshipBusinessErrors(o, "2026-12-20", { creating: true, role: "admin" })).toMatch(/provider name/);
    const o2 = scholarshipSchema.parse({ ...base, category: "outside", provider: "NSP", providerType: "college" });
    expect(scholarshipBusinessErrors(o2, "2026-12-20", { creating: true, role: "admin" })).toMatch(/non-college/);
    const o3 = scholarshipSchema.parse({ ...base, category: "outside", provider: "NSP", providerType: "government" });
    expect(scholarshipBusinessErrors(o3, "2026-12-20", { creating: true, role: "admin" })).toMatch(/official link/);
  });
  it("normalize: college forces provider type; outside zeroes seats and budget", () => {
    expect(normalizeScholarship(scholarshipSchema.parse({ ...base, providerType: "private" })).providerType).toBe("college");
    const o = normalizeScholarship(scholarshipSchema.parse({ ...base, category: "outside", seats: 5, budget: 9 }));
    expect([o.seats, o.budget]).toEqual([0, 0]);
  });
});

describe("profile", () => {
  const ok = { department: "CSE", year: 2, marksPercent: 70, familyIncome: 0, category: "OBC", gender: "Male" };
  it("accepts valid and rejects out-of-range", () => {
    expect(profileSchema.safeParse(ok).success).toBe(true);
    expect(profileSchema.safeParse({ ...ok, year: 7 }).success).toBe(false);
    expect(profileSchema.safeParse({ ...ok, marksPercent: 101 }).success).toBe(false);
    expect(profileSchema.safeParse({ ...ok, dob: "2999-01-01" }).success).toBe(false);
  });
});
