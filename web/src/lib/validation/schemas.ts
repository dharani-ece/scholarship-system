import { z } from "zod";

export const DEPARTMENTS = ["CSE", "ECE", "EEE", "MECH", "CIVIL", "IT", "AIDS", "MBA", "Other"] as const;
export const CATEGORIES = ["General", "OBC", "SC", "ST", "EWS"] as const;
export const GENDERS = ["Male", "Female", "Other"] as const;
export const PROVIDER_TYPES = ["college", "government", "private", "trust"] as const;

const httpUrl = z.string().refine((v) => /^https?:\/\//i.test(v), "Link must start with http:// or https://");

export const registerSchema = z.object({
  name: z.string().trim().min(1, "Name is required").max(100),
  email: z.string().trim().toLowerCase().email("Enter a valid email"),
  password: z.string().min(8, "Password must be at least 8 characters"),
  phone: z.string().trim().max(20).optional(),
}).strict(); // role is never read from the body: unknown keys (e.g. "role") are rejected

export const loginSchema = z.object({
  email: z.string().trim().toLowerCase().email(),
  password: z.string().min(1),
});

export const profileSchema = z.object({
  rollNo: z.string().trim().max(30).optional(),
  department: z.enum(DEPARTMENTS),
  year: z.number().int().min(1).max(6),
  marksPercent: z.number().min(0).max(100),
  familyIncome: z.number().min(0),
  category: z.enum(CATEGORIES),
  gender: z.enum(GENDERS),
  dob: z.string().refine((v) => !Number.isNaN(Date.parse(v)) && v < new Date().toISOString().slice(0, 10),
    "Date of birth must be in the past").optional(),
  address: z.string().max(500).optional(),
});

export const scholarshipSchema = z.object({
  name: z.string().trim().min(3, "Name must be 3-150 characters").max(150),
  category: z.enum(["college_approved", "outside"]),
  provider: z.string().trim().max(150).optional(),
  providerType: z.enum(PROVIDER_TYPES).default("college"),
  description: z.string().max(5000).optional(),
  amount: z.number().min(0),
  seats: z.number().int().min(0).default(0),
  budget: z.number().min(0).default(0),
  deadline: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).nullable().optional(),
  minMarks: z.number().min(0).max(100).default(0),
  maxIncome: z.number().min(0).default(0),
  allowedDepartments: z.array(z.enum(DEPARTMENTS)).default([]),
  allowedYears: z.array(z.number().int().min(1).max(6)).default([]),
  allowedCategories: z.array(z.enum(CATEGORIES)).default([]),
  allowedGender: z.enum(GENDERS).nullable().optional(),
  officialLink: httpUrl.optional().or(z.literal("")),
});
export type ScholarshipInput = z.infer<typeof scholarshipSchema>;

/** Business rules that depend on category and the caller (SPEC section 9). Returns an error message or null. */
export function scholarshipBusinessErrors(
  input: ScholarshipInput, today: string, opts: { creating: boolean; role: "officer" | "admin" },
): string | null {
  if (opts.role === "officer" && input.category === "college_approved")
    return "Officers cannot create or edit college scholarships";
  if (opts.creating && input.deadline && input.deadline < today) return "A new scholarship cannot have a past deadline";
  if (input.category === "outside") {
    if (!input.provider) return "Outside scholarships need a provider name";
    if (input.providerType === "college") return "Outside scholarships need a non-college provider type";
    if (!input.officialLink) return "Outside scholarships need an official link";
  }
  return null;
}

/** College scholarships force provider type college; outside force seats and budget to 0. */
export function normalizeScholarship(input: ScholarshipInput): ScholarshipInput {
  if (input.category === "college_approved") return { ...input, providerType: "college" };
  return { ...input, seats: 0, budget: 0 };
}

export const passwordResetSchema = z.object({ token: z.string().min(10), password: z.string().min(8) });
export const changePasswordSchema = z.object({ currentPassword: z.string().min(1), newPassword: z.string().min(8) });
export const forgotSchema = z.object({ email: z.string().trim().toLowerCase().email() });
