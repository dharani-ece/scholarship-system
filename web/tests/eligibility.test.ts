import { describe, expect, it } from "vitest";
import { check, isOpen, isProfileComplete, matchFor, rankEligible, rankNotEligible, type ScholarshipRules, type StudentProfile } from "@/lib/eligibility";
import { todayIn, daysBetween } from "@/lib/time";

const stu: StudentProfile = { department: "CSE", year: 3, marksPercent: 80, familyIncome: 200000, category: "OBC", gender: "Female" };
const sch = (o: Partial<ScholarshipRules> = {}): ScholarshipRules => ({
  status: "open", deadline: null, minMarks: 0, maxIncome: 0, allowedDepartments: [], allowedYears: [],
  allowedCategories: [], allowedGender: null, ...o,
});
const TODAY = "2026-12-20";

describe("boundaries", () => {
  it("marks exactly the minimum qualify", () => expect(check(stu, sch({ minMarks: 80 })).eligible).toBe(true));
  it("marks below minimum fail with a sentence", () => {
    const r = check({ ...stu, marksPercent: 79 }, sch({ minMarks: 80 }));
    expect(r.failures).toEqual(["Marks 79% are below the required 80%"]);
  });
  it("income exactly the maximum qualifies", () => expect(check(stu, sch({ maxIncome: 200000 })).eligible).toBe(true));
  it("income above maximum fails", () => expect(check(stu, sch({ maxIncome: 199999 })).eligible).toBe(false));
  it("zero or empty rules are skipped", () => expect(check(stu, sch()).eligible).toBe(true));
});

describe("list and gender rules", () => {
  it("department list", () => {
    expect(check(stu, sch({ allowedDepartments: ["ECE"] })).eligible).toBe(false);
    expect(check(stu, sch({ allowedDepartments: ["ECE", "CSE"] })).eligible).toBe(true);
  });
  it("years", () => expect(check(stu, sch({ allowedYears: [1, 2] })).eligible).toBe(false));
  it("categories", () => expect(check(stu, sch({ allowedCategories: ["SC", "ST"] })).eligible).toBe(false));
  it("gender", () => {
    expect(check(stu, sch({ allowedGender: "Male" })).eligible).toBe(false);
    expect(check(stu, sch({ allowedGender: "Female" })).eligible).toBe(true);
  });
  it("all failed rules are reported", () =>
    expect(check(stu, sch({ minMarks: 90, allowedYears: [1] })).failures).toHaveLength(2));
});

describe("open and profile", () => {
  it("closed never matches", () => expect(matchFor(stu, sch({ status: "closed" }), TODAY)).toBeNull());
  it("deadline today is open, yesterday is closed", () => {
    expect(isOpen({ status: "open", deadline: TODAY }, TODAY)).toBe(true);
    expect(isOpen({ status: "open", deadline: "2026-12-19" }, TODAY)).toBe(false);
  });
  it("incomplete profile never matches", () => {
    expect(isProfileComplete({ ...stu, familyIncome: 0 })).toBe(false);
    expect(matchFor({ ...stu, marksPercent: null }, sch(), TODAY)).toBeNull();
  });
});

describe("score and ranking", () => {
  it("score = min(100, 60 + 8 * rules)", () => {
    expect(check(stu, sch()).score).toBe(60);
    expect(check(stu, sch({ minMarks: 50, maxIncome: 1e6, allowedGender: "Female" })).score).toBe(84);
    expect(check(stu, sch({ minMarks: 1, maxIncome: 1e7, allowedDepartments: ["CSE"], allowedYears: [3], allowedCategories: ["OBC"], allowedGender: "Female" })).score).toBe(100);
  });
  it("ranks score, then amount, then deadline", () => {
    const r = rankEligible([
      { item: "a", score: 68, amount: 100, deadline: "2027-01-01" },
      { item: "b", score: 76, amount: 10, deadline: null },
      { item: "c", score: 68, amount: 500, deadline: null },
      { item: "d", score: 68, amount: 100, deadline: "2026-12-25" },
    ]).map((x) => x.item);
    expect(r).toEqual(["b", "c", "d", "a"]);
  });
  it("not eligible: fewest failures first, then soonest deadline", () => {
    const r = rankNotEligible([
      { id: 1, failures: ["x", "y"], deadline: "2026-12-21" },
      { id: 2, failures: ["x"], deadline: "2027-02-01" },
      { id: 3, failures: ["x"], deadline: "2027-01-01" },
    ]).map((x) => x.id);
    expect(r).toEqual([3, 2, 1]);
  });
});

describe("time zone", () => {
  it("uses IST, not UTC, for 'today'", () => {
    // 20:00 UTC on the 20th is already 01:30 on the 21st in India.
    expect(todayIn("Asia/Kolkata", new Date("2026-12-20T20:00:00Z"))).toBe("2026-12-21");
    expect(todayIn("UTC", new Date("2026-12-20T20:00:00Z"))).toBe("2026-12-20");
  });
  it("daysBetween", () => expect(daysBetween("2026-12-20", "2026-12-27")).toBe(7));
});
