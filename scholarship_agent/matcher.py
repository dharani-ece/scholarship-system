"""Rule-based eligibility (plan section 8, steps 3-4). The LLM never decides eligibility."""
import json
from dataclasses import dataclass, field
from datetime import date

# Track A is trusted once published; Track B must have passed a verification check.
LIVE_STATUS = {"A": "published", "B": "verified"}


@dataclass
class Match:
    id: int
    name: str
    provider: str
    track: str
    amount: str
    deadline: str
    apply_link: str
    apply_mode: str
    documents: list
    notes: str
    criteria_count: int
    reason: str = ""
    source_url: str = ""


@dataclass
class MatchResult:
    eligible: list = field(default_factory=list)
    skipped_already_sent: int = 0


def _norm(v):
    return str(v).strip().lower()


def _in(value, allowed):
    return not allowed or _norm(value) in {_norm(a) for a in allowed}


def is_eligible(student, rules) -> tuple[bool, int]:
    """Return (passes, number_of_criteria_checked). Missing student data fails a rule that is set."""
    n = 0
    mm = rules["min_marks"]
    if mm:
        n += 1
        if student["marks"] is None or student["marks"] < mm:
            return False, n
    mi = rules["max_income"]
    if mi:
        n += 1
        if student["family_income"] is None or student["family_income"] > mi:
            return False, n
    for rule_col, stu_col in (("categories", "category"), ("courses", "course"),
                              ("years", "year"), ("states", "state")):
        allowed = json.loads(rules[rule_col] or "[]")
        if allowed:
            n += 1
            if student[stu_col] is None or not _in(student[stu_col], allowed):
                return False, n
    if rules["gender"]:
        n += 1
        if _norm(student["gender"] or "") != _norm(rules["gender"]):
            return False, n
    return True, n


def find_matches(conn, roll_no: str, today: date | None = None) -> MatchResult:
    today = today or date.today()
    student = conn.execute("SELECT * FROM students WHERE roll_no=?", (roll_no,)).fetchone()
    if student is None:
        raise LookupError(f"Unknown roll number: {roll_no}")

    already = {r[0] for r in conn.execute(
        """SELECT ei.scholarship_id FROM email_items ei JOIN email_log e ON e.id = ei.email_id
           WHERE e.roll_no=? AND e.status IN ('pending_review','approved','sent')
             AND e.kind='matches'""", (roll_no,))}
    applied = {r[0] for r in conn.execute(
        "SELECT scholarship_id FROM applications WHERE roll_no=?", (roll_no,))}

    result = MatchResult()
    rows = conn.execute(
        """SELECT s.*, r.min_marks, r.max_income, r.categories, r.courses, r.years,
                  r.states, r.gender, r.other_notes
           FROM scholarships s JOIN eligibility_rules r ON r.scholarship_id = s.id
           WHERE (s.track='A' AND s.status='published') OR (s.track='B' AND s.status='verified')
           ORDER BY s.deadline, s.id""").fetchall()
    for row in rows:
        if row["deadline"] and date.fromisoformat(row["deadline"]) < today:
            continue
        ok, n = is_eligible(student, row)
        if not ok:
            continue
        if row["id"] in already or row["id"] in applied:
            result.skipped_already_sent += 1
            continue
        result.eligible.append(Match(
            id=row["id"], name=row["name"], provider=row["provider"] or "", track=row["track"],
            amount=row["amount"] or "Not specified", deadline=row["deadline"] or "",
            apply_link=row["apply_link"] or "", apply_mode=row["apply_mode"],
            documents=json.loads(row["documents_required"] or "[]"),
            notes=row["other_notes"] or "", criteria_count=n, source_url=row["source_url"] or ""))
    return result
