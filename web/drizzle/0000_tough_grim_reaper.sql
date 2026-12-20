CREATE TYPE "public"."application_status" AS ENUM('draft', 'submitted', 'verified', 'approved', 'rejected', 'disbursed', 'applied', 'awarded', 'not_awarded');--> statement-breakpoint
CREATE TYPE "public"."student_category" AS ENUM('General', 'OBC', 'SC', 'ST', 'EWS');--> statement-breakpoint
CREATE TYPE "public"."email_status" AS ENUM('queued', 'sending', 'sent', 'failed');--> statement-breakpoint
CREATE TYPE "public"."gender" AS ENUM('Male', 'Female', 'Other');--> statement-breakpoint
CREATE TYPE "public"."provider_type" AS ENUM('college', 'government', 'private', 'trust');--> statement-breakpoint
CREATE TYPE "public"."role" AS ENUM('student', 'officer', 'admin');--> statement-breakpoint
CREATE TYPE "public"."scholarship_category" AS ENUM('college_approved', 'outside');--> statement-breakpoint
CREATE TYPE "public"."scholarship_status" AS ENUM('open', 'closed');--> statement-breakpoint
CREATE TABLE "applications" (
	"id" serial PRIMARY KEY NOT NULL,
	"ref_no" text NOT NULL,
	"student_id" integer NOT NULL,
	"scholarship_id" integer NOT NULL,
	"status" "application_status" NOT NULL,
	"provider_ref_no" text,
	"award_amount" numeric(12, 2),
	"score" integer,
	"remarks" text,
	"submitted_at" timestamp with time zone,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "applications_ref_no_unique" UNIQUE("ref_no")
);
--> statement-breakpoint
CREATE TABLE "college_letter_requests" (
	"id" serial PRIMARY KEY NOT NULL,
	"student_id" integer NOT NULL,
	"scholarship_id" integer NOT NULL,
	"purpose" text,
	"status" text DEFAULT 'pending' NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "disbursements" (
	"id" serial PRIMARY KEY NOT NULL,
	"application_id" integer NOT NULL,
	"amount" numeric(12, 2) NOT NULL,
	"paid_on" date NOT NULL,
	"transaction_ref" text
);
--> statement-breakpoint
CREATE TABLE "documents" (
	"id" serial PRIMARY KEY NOT NULL,
	"application_id" integer NOT NULL,
	"doc_type" text NOT NULL,
	"blob_pathname" text NOT NULL,
	"size" integer NOT NULL,
	"content_type" text NOT NULL,
	"verified" boolean DEFAULT false NOT NULL,
	"remarks" text,
	"ai_remarks" text,
	"uploaded_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "eligible_matches" (
	"id" serial PRIMARY KEY NOT NULL,
	"student_id" integer NOT NULL,
	"scholarship_id" integer NOT NULL,
	"match_score" integer NOT NULL,
	"reason" text,
	"notified" boolean DEFAULT false NOT NULL
);
--> statement-breakpoint
CREATE TABLE "email_log" (
	"id" serial PRIMARY KEY NOT NULL,
	"recipient" text NOT NULL,
	"template_id" integer,
	"subject" text NOT NULL,
	"body" text NOT NULL,
	"campaign" text,
	"mandatory" boolean DEFAULT true NOT NULL,
	"status" "email_status" DEFAULT 'queued' NOT NULL,
	"attempts" integer DEFAULT 0 NOT NULL,
	"error" text,
	"scheduled_for" timestamp with time zone DEFAULT now() NOT NULL,
	"sent_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "email_templates" (
	"id" serial PRIMARY KEY NOT NULL,
	"event" text NOT NULL,
	"subject" text NOT NULL,
	"body" text NOT NULL,
	CONSTRAINT "email_templates_event_unique" UNIQUE("event")
);
--> statement-breakpoint
CREATE TABLE "login_attempts" (
	"id" serial PRIMARY KEY NOT NULL,
	"key" text NOT NULL,
	"at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "reminder_log" (
	"student_id" integer NOT NULL,
	"scholarship_id" integer NOT NULL,
	"days_before" integer NOT NULL
);
--> statement-breakpoint
CREATE TABLE "scholarships" (
	"id" serial PRIMARY KEY NOT NULL,
	"name" text NOT NULL,
	"category" "scholarship_category" NOT NULL,
	"provider" text,
	"provider_type" "provider_type" NOT NULL,
	"description" text,
	"amount" numeric(12, 2) DEFAULT '0' NOT NULL,
	"seats" integer DEFAULT 0 NOT NULL,
	"budget" numeric(12, 2) DEFAULT '0' NOT NULL,
	"deadline" date,
	"min_marks" numeric(5, 2) DEFAULT '0' NOT NULL,
	"max_income" numeric(12, 2) DEFAULT '0' NOT NULL,
	"allowed_departments" text[] DEFAULT '{}' NOT NULL,
	"allowed_years" integer[] DEFAULT '{}' NOT NULL,
	"allowed_categories" text[] DEFAULT '{}' NOT NULL,
	"allowed_gender" "gender",
	"official_link" text,
	"status" "scholarship_status" DEFAULT 'open' NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "students" (
	"id" serial PRIMARY KEY NOT NULL,
	"user_id" integer NOT NULL,
	"roll_no" text,
	"department" text,
	"year" integer,
	"marks_percent" numeric(5, 2),
	"family_income" numeric(12, 2),
	"category" "student_category",
	"gender" "gender",
	"dob" date,
	"address" text,
	CONSTRAINT "students_user_id_unique" UNIQUE("user_id")
);
--> statement-breakpoint
CREATE TABLE "users" (
	"id" serial PRIMARY KEY NOT NULL,
	"name" text NOT NULL,
	"email" text NOT NULL,
	"phone" text,
	"password_hash" text NOT NULL,
	"role" "role" DEFAULT 'student' NOT NULL,
	"is_active" boolean DEFAULT true NOT NULL,
	"optional_mail" boolean DEFAULT true NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "users_email_unique" UNIQUE("email")
);
--> statement-breakpoint
ALTER TABLE "applications" ADD CONSTRAINT "applications_student_id_students_id_fk" FOREIGN KEY ("student_id") REFERENCES "public"."students"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "applications" ADD CONSTRAINT "applications_scholarship_id_scholarships_id_fk" FOREIGN KEY ("scholarship_id") REFERENCES "public"."scholarships"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "college_letter_requests" ADD CONSTRAINT "college_letter_requests_student_id_students_id_fk" FOREIGN KEY ("student_id") REFERENCES "public"."students"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "college_letter_requests" ADD CONSTRAINT "college_letter_requests_scholarship_id_scholarships_id_fk" FOREIGN KEY ("scholarship_id") REFERENCES "public"."scholarships"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "disbursements" ADD CONSTRAINT "disbursements_application_id_applications_id_fk" FOREIGN KEY ("application_id") REFERENCES "public"."applications"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "documents" ADD CONSTRAINT "documents_application_id_applications_id_fk" FOREIGN KEY ("application_id") REFERENCES "public"."applications"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "eligible_matches" ADD CONSTRAINT "eligible_matches_student_id_students_id_fk" FOREIGN KEY ("student_id") REFERENCES "public"."students"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "eligible_matches" ADD CONSTRAINT "eligible_matches_scholarship_id_scholarships_id_fk" FOREIGN KEY ("scholarship_id") REFERENCES "public"."scholarships"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "email_log" ADD CONSTRAINT "email_log_template_id_email_templates_id_fk" FOREIGN KEY ("template_id") REFERENCES "public"."email_templates"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "students" ADD CONSTRAINT "students_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "applications_student_scholarship" ON "applications" USING btree ("student_id","scholarship_id");--> statement-breakpoint
CREATE UNIQUE INDEX "eligible_matches_student_scholarship" ON "eligible_matches" USING btree ("student_id","scholarship_id");--> statement-breakpoint
CREATE INDEX "email_log_status_scheduled" ON "email_log" USING btree ("status","scheduled_for");--> statement-breakpoint
CREATE INDEX "login_attempts_key_at" ON "login_attempts" USING btree ("key","at");--> statement-breakpoint
CREATE UNIQUE INDEX "reminder_log_unique" ON "reminder_log" USING btree ("student_id","scholarship_id","days_before");