"""Agent for one roll number (plan section 8). A fixed pipeline, not a free-roaming agent."""
import time
from dataclasses import dataclass
from datetime import date, datetime

from . import composer, llm, matcher
from .config import Settings
from .db import audit


@dataclass
class RunResult:
    roll_no: str
    status: str            # queued | no_matches | no_consent | no_email | not_found | rate_limited
    email_id: int | None = None
    count: int = 0
    message: str = ""


def _rate_limited(conn, actor: str, limit: int) -> bool:
    since = datetime.fromtimestamp(time.time() - 3600).isoformat(timespec="seconds")
    n = conn.execute("SELECT COUNT(*) FROM audit_log WHERE actor=? AND action='lookup' AND at>=?",
                     (actor, since)).fetchone()[0]
    return n >= limit


def run_for_roll_no(conn, roll_no: str, settings: Settings | None = None, actor: str = "cli",
                    today: date | None = None, client=None) -> RunResult:
    settings = settings or Settings()
    today = today or date.today()
    roll_no = roll_no.strip()

    # 1. Validate input, rate limit, and write the audit entry.
    if not roll_no or len(roll_no) > 30 or not all(c.isalnum() or c in "-_/" for c in roll_no):
        return RunResult(roll_no, "not_found", message="Invalid roll number format")
    if _rate_limited(conn, actor, settings.max_lookups_per_hour):
        return RunResult(roll_no, "rate_limited", message="Lookup limit reached; try later")
    audit(conn, actor, "lookup", roll_no)

    student = conn.execute("SELECT * FROM students WHERE roll_no=?", (roll_no,)).fetchone()
    if student is None:
        return RunResult(roll_no, "not_found", message="No student with this roll number")
    if not student["consent_to_email"]:
        return RunResult(roll_no, "no_consent", message="Student has not consented to email")
    if not student["email"]:
        return RunResult(roll_no, "no_email", message="No email address on file")

    # 2-4. Hard rules, open deadlines, remove already sent or applied.
    found = matcher.find_matches(conn, roll_no, today)
    if not found.eligible:
        return RunResult(roll_no, "no_matches", message="No new eligible scholarships")

    # 5. Rank and explain. Only non-identifying fields reach the LLM.
    profile = {"course": student["course"], "branch": student["branch"], "year": student["year"]}
    ranked = llm.rank_and_explain(profile, found.eligible, settings, client=client)

    # 6-7. Compose (college first) and put into the review queue.
    subject, body = composer.compose_matches_email(student, ranked, settings)
    cur = conn.execute(
        """INSERT INTO email_log (roll_no, kind, subject, body, to_addr, status, created_at)
           VALUES (?, 'matches', ?, ?, ?, 'pending_review', ?)""",
        (roll_no, subject, body, student["email"], datetime.now().isoformat(timespec="seconds")))
    email_id = cur.lastrowid
    conn.executemany("INSERT INTO email_items (email_id, scholarship_id) VALUES (?, ?)",
                     [(email_id, m.id) for m in ranked])
    conn.commit()

    # 8. Log.
    audit(conn, actor, "queue_email", roll_no, f"email={email_id} scholarships={[m.id for m in ranked]}")
    return RunResult(roll_no, "queued", email_id, len(ranked))


def run_bulk(conn, roll_nos, settings=None, actor="cli", today=None, client=None) -> list[RunResult]:
    return [run_for_roll_no(conn, r, settings, actor, today, client) for r in roll_nos if r.strip()]
