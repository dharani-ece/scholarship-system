import type { schema } from "@/db/client";
import type { ScholarshipRules, StudentProfile } from "./eligibility";

type StudentRow = typeof schema.students.$inferSelect;
type ScholarshipRow = typeof schema.scholarships.$inferSelect;
const num = (v: string | null) => (v == null ? null : Number(v));

export const toProfile = (s: StudentRow): StudentProfile => ({
  department: s.department, year: s.year, marksPercent: num(s.marksPercent),
  familyIncome: num(s.familyIncome), category: s.category, gender: s.gender,
});

export const toRules = (s: ScholarshipRow): ScholarshipRules => ({
  status: s.status, deadline: s.deadline, minMarks: Number(s.minMarks), maxIncome: Number(s.maxIncome),
  allowedDepartments: s.allowedDepartments, allowedYears: s.allowedYears,
  allowedCategories: s.allowedCategories, allowedGender: s.allowedGender, amount: Number(s.amount),
});
