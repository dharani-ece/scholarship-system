/** Email queue (SPEC section 10): render a template, insert a `queued` row, send later in batches. */
import { and, eq, lt, lte, or, sql } from "drizzle-orm";
import { Resend } from "resend";
import { db, schema } from "@/db/client";

export function render(tpl: string, vars: Record<string, string | number>): string {
  return tpl.replace(/\{\{\s*(\w+)\s*\}\}/g, (_, k) => (k in vars ? String(vars[k]) : ""));
}

export async function queueEmail(o: {
  recipient: string; subject: string; body: string; campaign?: string; mandatory?: boolean; scheduledFor?: Date;
}) {
  await db().insert(schema.emailLog).values({
    recipient: o.recipient, subject: o.subject, body: o.body, campaign: o.campaign,
    mandatory: o.mandatory ?? true, scheduledFor: o.scheduledFor ?? new Date(),
  });
}

export async function queueTemplate(event: string, recipient: string, vars: Record<string, string | number>, opts: { mandatory?: boolean } = {}) {
  const [t] = await db().select().from(schema.emailTemplates).where(eq(schema.emailTemplates.event, event));
  if (!t) return;
  await queueEmail({ recipient, subject: render(t.subject, vars), body: render(t.body, vars), campaign: event, mandatory: opts.mandatory });
}

const BATCH = 50;
const MAX_ATTEMPTS = 3;

/** Send due `queued` rows (and failed rows with attempts < 3) in batches until the time budget is used. */
export async function sendDue(budgetMs: number): Promise<{ sent: number; failed: number }> {
  const started = Date.now();
  const out = { sent: 0, failed: 0 };
  const key = process.env.RESEND_API_KEY;
  const from = process.env.EMAIL_FROM;
  const redirect = process.env.EMAIL_DEV_REDIRECT;
  if (!key || !from) return out; // not configured: leave rows queued
  const resend = new Resend(key);
  while (Date.now() - started < budgetMs) {
    const rows = await db().select().from(schema.emailLog).where(and(
      lte(schema.emailLog.scheduledFor, new Date()),
      or(eq(schema.emailLog.status, "queued"),
        and(eq(schema.emailLog.status, "failed"), lt(schema.emailLog.attempts, MAX_ATTEMPTS))))).limit(BATCH);
    if (!rows.length) break;
    for (const r of rows) {
      const to = redirect || r.recipient;
      const subject = redirect ? `[to ${r.recipient}] ${r.subject}` : r.subject; // real recipient in the subject
      try {
        const res = await resend.emails.send({ from, to, subject, text: r.body });
        if (res.error) throw new Error(res.error.message);
        await db().update(schema.emailLog).set({ status: "sent", sentAt: new Date(), attempts: sql`${schema.emailLog.attempts} + 1`, error: null })
          .where(eq(schema.emailLog.id, r.id));
        out.sent++;
      } catch (e) {
        await db().update(schema.emailLog).set({ status: "failed", attempts: sql`${schema.emailLog.attempts} + 1`, error: String((e as Error).message).slice(0, 300) })
          .where(eq(schema.emailLog.id, r.id));
        out.failed++;
      }
    }
  }
  return out;
}

export const DEFAULT_TEMPLATES = [
  { event: "welcome", subject: "Welcome, {{ student_name }}", body: "Hi {{ student_name }},\n\nYour scholarship portal account is ready. Complete your profile to see scholarships you may be eligible for." },
  { event: "application_submitted", subject: "Application {{ ref_no }} received", body: "Hi {{ student_name }},\n\nWe received your application {{ ref_no }} for {{ scholarship_name }}." },
  { event: "status_changed", subject: "Update on application {{ ref_no }}", body: "Hi {{ student_name }},\n\nYour application {{ ref_no }} for {{ scholarship_name }} is now: {{ status }}." },
  { event: "deadline_reminder", subject: "{{ scholarship_name }} closes in {{ days }} day(s)", body: "Hi {{ student_name }},\n\n{{ scholarship_name }} closes on {{ deadline }} ({{ days }} day(s) left). Please apply before then." },
  { event: "new_match", subject: "New scholarship you may qualify for: {{ scholarship_name }}", body: "Hi {{ student_name }},\n\nBased on your profile you may be eligible for {{ scholarship_name }}. Log in to see details and apply." },
  { event: "password_reset", subject: "Reset your password", body: "Hi {{ student_name }},\n\nUse this link within 30 minutes to set a new password:\n{{ reset_link }}\n\nIf you did not ask for this, ignore this email." },
];
