/** Pure eligibility rules, no database. Behaviour mirrors the Python reference (SPEC section 9). */
import { todayIn } from "./time";

export interface StudentProfile {
  department: string | null;
  year: number | null;
  marksPercent: number | null;
  familyIncome: number | null;
  category: string | null;
  gender: string | null;
}

export interface ScholarshipRules {
  status: "open" | "closed";
  deadline: string | null; // YYYY-MM-DD
  minMarks: number;
  maxIncome: number;
  allowedDepartments: string[];
  allowedYears: number[];
  allowedCategories: string[];
  allowedGender: string | null;
  amount?: number;
}

export function isOpen(s: Pick<ScholarshipRules, "status" | "deadline">, today = todayIn()): boolean {
  return s.status === "open" && (!s.deadline || s.deadline >= today);
}

/** A student can be matched only with a complete profile. */
export function isProfileComplete(p: StudentProfile): boolean {
  return Boolean(
    p.department && p.gender && p.category && p.year &&
      p.marksPercent != null && p.marksPercent > 0 &&
      p.familyIncome != null && p.familyIncome > 0,
  );
}

export function countRules(s: ScholarshipRules): number {
  return [
    s.minMarks > 0, s.maxIncome > 0, s.allowedDepartments.length > 0,
    s.allowedYears.length > 0, s.allowedCategories.length > 0, !!s.allowedGender,
  ].filter(Boolean).length;
}

export interface CheckResult {
  eligible: boolean;
  failures: string[];
  score: number;
}

export function check(p: StudentProfile, s: ScholarshipRules): CheckResult {
  const failures: string[] = [];
  const marks = p.marksPercent ?? 0;
  const income = p.familyIncome ?? 0;
  if (s.minMarks > 0 && marks < s.minMarks) failures.push(`Marks ${marks}% are below the required ${s.minMarks}%`);
  if (s.maxIncome > 0 && income > s.maxIncome) failures.push(`Family income ${income} is above the limit of ${s.maxIncome}`);
  if (s.allowedDepartments.length && !(p.department && s.allowedDepartments.includes(p.department)))
    failures.push(`Department ${p.department ?? "(not set)"} is not in: ${s.allowedDepartments.join(", ")}`);
  if (s.allowedYears.length && !(p.year && s.allowedYears.includes(p.year)))
    failures.push(`Year ${p.year ?? "(not set)"} is not in: ${s.allowedYears.join(", ")}`);
  if (s.allowedCategories.length && !(p.category && s.allowedCategories.includes(p.category)))
    failures.push(`Category ${p.category ?? "(not set)"} is not in: ${s.allowedCategories.join(", ")}`);
  if (s.allowedGender && p.gender !== s.allowedGender) failures.push(`Open to ${s.allowedGender} students only`);
  return { eligible: failures.length === 0, failures, score: Math.min(100, 60 + 8 * countRules(s)) };
}

/** Eligible only if the profile is complete AND the scholarship is open AND all rules pass. */
export function matchFor(p: StudentProfile, s: ScholarshipRules, today = todayIn()): CheckResult | null {
  if (!isProfileComplete(p) || !isOpen(s, today)) return null;
  const r = check(p, s);
  return r.eligible ? r : null;
}

export interface Ranked<T> { item: T; score: number; amount: number; deadline: string | null }

/** Score high to low, then amount high to low, then soonest deadline (empty last). */
export function rankEligible<T>(rows: Ranked<T>[]): Ranked<T>[] {
  return [...rows].sort((a, b) =>
    b.score - a.score || b.amount - a.amount || (a.deadline ?? "9999-12-31").localeCompare(b.deadline ?? "9999-12-31"));
}

/** Not-eligible list: fewest failed rules first, then soonest deadline. */
export function rankNotEligible<T extends { failures: string[]; deadline: string | null }>(rows: T[]): T[] {
  return [...rows].sort((a, b) =>
    a.failures.length - b.failures.length || (a.deadline ?? "9999-12-31").localeCompare(b.deadline ?? "9999-12-31"));
}
