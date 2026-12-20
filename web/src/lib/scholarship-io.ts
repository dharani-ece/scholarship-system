import type { ScholarshipInput } from "./validation/schemas";

/** Drizzle numeric columns take strings; map validated input to a DB row. */
export function toRow(i: ScholarshipInput) {
  return {
    name: i.name, category: i.category, provider: i.provider ?? null, providerType: i.providerType,
    description: i.description ?? null, amount: String(i.amount), seats: i.seats, budget: String(i.budget),
    deadline: i.deadline ?? null, minMarks: String(i.minMarks), maxIncome: String(i.maxIncome),
    allowedDepartments: i.allowedDepartments, allowedYears: i.allowedYears, allowedCategories: i.allowedCategories,
    allowedGender: i.allowedGender ?? null, officialLink: i.officialLink || null,
  };
}
