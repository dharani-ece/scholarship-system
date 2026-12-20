import {
  pgTable, pgEnum, serial, integer, text, boolean, numeric, date, timestamp, index, uniqueIndex,
} from "drizzle-orm/pg-core";

export const roleEnum = pgEnum("role", ["student", "officer", "admin"]);
export const categoryEnum = pgEnum("student_category", ["General", "OBC", "SC", "ST", "EWS"]);
export const genderEnum = pgEnum("gender", ["Male", "Female", "Other"]);
export const scholarshipCategoryEnum = pgEnum("scholarship_category", ["college_approved", "outside"]);
export const providerTypeEnum = pgEnum("provider_type", ["college", "government", "private", "trust"]);
export const scholarshipStatusEnum = pgEnum("scholarship_status", ["open", "closed"]);
export const applicationStatusEnum = pgEnum("application_status", [
  "draft", "submitted", "verified", "approved", "rejected", "disbursed", // college
  "applied", "awarded", "not_awarded", // outside
]);
export const emailStatusEnum = pgEnum("email_status", ["queued", "sending", "sent", "failed"]);

export const users = pgTable("users", {
  id: serial("id").primaryKey(),
  name: text("name").notNull(),
  email: text("email").notNull().unique(), // always stored lowercase
  phone: text("phone"),
  passwordHash: text("password_hash").notNull(),
  role: roleEnum("role").notNull().default("student"),
  isActive: boolean("is_active").notNull().default(true),
  optionalMail: boolean("optional_mail").notNull().default(true),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});

export const students = pgTable("students", {
  id: serial("id").primaryKey(),
  userId: integer("user_id").notNull().unique().references(() => users.id),
  rollNo: text("roll_no"),
  department: text("department"),
  year: integer("year"),
  marksPercent: numeric("marks_percent", { precision: 5, scale: 2 }),
  familyIncome: numeric("family_income", { precision: 12, scale: 2 }),
  category: categoryEnum("category"),
  gender: genderEnum("gender"),
  dob: date("dob"),
  address: text("address"),
});

export const scholarships = pgTable("scholarships", {
  id: serial("id").primaryKey(),
  name: text("name").notNull(),
  category: scholarshipCategoryEnum("category").notNull(),
  provider: text("provider"),
  providerType: providerTypeEnum("provider_type").notNull(),
  description: text("description"),
  amount: numeric("amount", { precision: 12, scale: 2 }).notNull().default("0"),
  seats: integer("seats").notNull().default(0),
  budget: numeric("budget", { precision: 12, scale: 2 }).notNull().default("0"),
  deadline: date("deadline"),
  minMarks: numeric("min_marks", { precision: 5, scale: 2 }).notNull().default("0"),
  maxIncome: numeric("max_income", { precision: 12, scale: 2 }).notNull().default("0"),
  allowedDepartments: text("allowed_departments").array().notNull().default([]),
  allowedYears: integer("allowed_years").array().notNull().default([]),
  allowedCategories: text("allowed_categories").array().notNull().default([]),
  allowedGender: genderEnum("allowed_gender"),
  officialLink: text("official_link"),
  status: scholarshipStatusEnum("status").notNull().default("open"),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});

export const applications = pgTable("applications", {
  id: serial("id").primaryKey(),
  refNo: text("ref_no").notNull().unique(), // SCH-YYYY-00045
  studentId: integer("student_id").notNull().references(() => students.id),
  scholarshipId: integer("scholarship_id").notNull().references(() => scholarships.id),
  status: applicationStatusEnum("status").notNull(),
  providerRefNo: text("provider_ref_no"),
  awardAmount: numeric("award_amount", { precision: 12, scale: 2 }),
  score: integer("score"),
  remarks: text("remarks"),
  submittedAt: timestamp("submitted_at", { withTimezone: true }),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
}, (t) => [uniqueIndex("applications_student_scholarship").on(t.studentId, t.scholarshipId)]);

export const documents = pgTable("documents", {
  id: serial("id").primaryKey(),
  applicationId: integer("application_id").notNull().references(() => applications.id),
  docType: text("doc_type").notNull(),
  blobPathname: text("blob_pathname").notNull(),
  size: integer("size").notNull(),
  contentType: text("content_type").notNull(),
  verified: boolean("verified").notNull().default(false),
  remarks: text("remarks"),
  aiRemarks: text("ai_remarks"),
  uploadedAt: timestamp("uploaded_at", { withTimezone: true }).notNull().defaultNow(),
});

export const disbursements = pgTable("disbursements", {
  id: serial("id").primaryKey(),
  applicationId: integer("application_id").notNull().references(() => applications.id),
  amount: numeric("amount", { precision: 12, scale: 2 }).notNull(),
  paidOn: date("paid_on").notNull(),
  transactionRef: text("transaction_ref"),
});

export const emailTemplates = pgTable("email_templates", {
  id: serial("id").primaryKey(),
  event: text("event").notNull().unique(),
  subject: text("subject").notNull(),
  body: text("body").notNull(),
});

export const emailLog = pgTable("email_log", {
  id: serial("id").primaryKey(),
  recipient: text("recipient").notNull(),
  templateId: integer("template_id").references(() => emailTemplates.id),
  subject: text("subject").notNull(),
  body: text("body").notNull(),
  campaign: text("campaign"),
  mandatory: boolean("mandatory").notNull().default(true),
  status: emailStatusEnum("status").notNull().default("queued"),
  attempts: integer("attempts").notNull().default(0),
  error: text("error"),
  scheduledFor: timestamp("scheduled_for", { withTimezone: true }).notNull().defaultNow(),
  sentAt: timestamp("sent_at", { withTimezone: true }),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
}, (t) => [index("email_log_status_scheduled").on(t.status, t.scheduledFor)]);

export const eligibleMatches = pgTable("eligible_matches", {
  id: serial("id").primaryKey(),
  studentId: integer("student_id").notNull().references(() => students.id),
  scholarshipId: integer("scholarship_id").notNull().references(() => scholarships.id),
  matchScore: integer("match_score").notNull(),
  reason: text("reason"),
  notified: boolean("notified").notNull().default(false),
}, (t) => [uniqueIndex("eligible_matches_student_scholarship").on(t.studentId, t.scholarshipId)]);

export const collegeLetterRequests = pgTable("college_letter_requests", {
  id: serial("id").primaryKey(),
  studentId: integer("student_id").notNull().references(() => students.id),
  scholarshipId: integer("scholarship_id").notNull().references(() => scholarships.id),
  purpose: text("purpose"),
  status: text("status").notNull().default("pending"),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});

export const loginAttempts = pgTable("login_attempts", {
  id: serial("id").primaryKey(),
  key: text("key").notNull(),
  at: timestamp("at", { withTimezone: true }).notNull().defaultNow(),
}, (t) => [index("login_attempts_key_at").on(t.key, t.at)]);

export const reminderLog = pgTable("reminder_log", {
  studentId: integer("student_id").notNull(),
  scholarshipId: integer("scholarship_id").notNull(),
  daysBefore: integer("days_before").notNull(),
}, (t) => [uniqueIndex("reminder_log_unique").on(t.studentId, t.scholarshipId, t.daysBefore)]);
