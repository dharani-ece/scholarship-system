"""Deadline reminders at 7 and 2 days (plan section 8 step 8). Safe to run daily."""
from datetime import date, datetime

from . import composer
from .matcher import Match
import json


def queue_reminders(conn, settings, today: date | None = None) -> int:
    today = today or date.today()
    queued = 0
    rows = conn.execute(
        """SELECT DISTINCT e.roll_no, s.* FROM email_log e
           JOIN email_items ei ON ei.email_id = e.id
           JOIN scholarships s ON s.id = ei.scholarship_id
           WHERE e.status='sent' AND e.kind='matches' AND s.deadline IS NOT NULL""").fetchall()
    for r in rows:
        days = composer.days_left(r["deadline"], today)
        if days not in settings.reminder_days:
            continue
        student = conn.execute("SELECT * FROM students WHERE roll_no=?", (r["roll_no"],)).fetchone()
        if not student or not student["consent_to_email"] or not student["email"]:
            continue
        if conn.execute("SELECT 1 FROM applications WHERE roll_no=? AND scholarship_id=?",
                        (r["roll_no"], r["id"])).fetchone():
            continue
        if conn.execute("SELECT 1 FROM reminder_log WHERE roll_no=? AND scholarship_id=? AND days_before=?",
                        (r["roll_no"], r["id"], days)).fetchone():
            continue
        m = Match(id=r["id"], name=r["name"], provider=r["provider"] or "", track=r["track"],
                  amount=r["amount"] or "", deadline=r["deadline"], apply_link=r["apply_link"] or "",
                  apply_mode=r["apply_mode"], documents=json.loads(r["documents_required"] or "[]"),
                  notes="", criteria_count=0)
        subject, body = composer.compose_reminder_email(student, m, days, settings)
        cur = conn.execute(
            """INSERT INTO email_log (roll_no, kind, subject, body, to_addr, status, created_at)
               VALUES (?, 'reminder', ?, ?, ?, 'pending_review', ?)""",
            (r["roll_no"], subject, body, student["email"], datetime.now().isoformat(timespec="seconds")))
        conn.execute("INSERT INTO reminder_log VALUES (?,?,?,?)", (r["roll_no"], r["id"], days, cur.lastrowid))
        conn.commit()
        queued += 1
    return queued
