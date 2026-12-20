"""SQLite storage. Schema follows plan section 7 (swap for PostgreSQL later; SQL is kept portable)."""
import json
import sqlite3
from contextlib import contextmanager

SCHEMA = """
CREATE TABLE IF NOT EXISTS students (
    roll_no TEXT PRIMARY KEY, name TEXT NOT NULL, email TEXT,
    course TEXT, branch TEXT, year INTEGER, marks REAL,
    category TEXT, gender TEXT, state TEXT, family_income REAL,
    disability INTEGER DEFAULT 0, minority INTEGER DEFAULT 0,
    consent_to_email INTEGER NOT NULL DEFAULT 0
);
CREATE TABLE IF NOT EXISTS scholarships (
    id INTEGER PRIMARY KEY AUTOINCREMENT, name TEXT NOT NULL, provider TEXT,
    track TEXT NOT NULL CHECK (track IN ('A','B')),
    amount TEXT, deadline TEXT, apply_link TEXT,
    apply_mode TEXT NOT NULL CHECK (apply_mode IN ('college','external')),
    documents_required TEXT DEFAULT '[]',
    status TEXT NOT NULL DEFAULT 'draft',
    source_url TEXT, fetched_at TEXT, verified_by TEXT, verified_at TEXT
);
CREATE TABLE IF NOT EXISTS eligibility_rules (
    scholarship_id INTEGER PRIMARY KEY REFERENCES scholarships(id),
    min_marks REAL, max_income REAL,
    categories TEXT DEFAULT '[]', courses TEXT DEFAULT '[]', years TEXT DEFAULT '[]',
    states TEXT DEFAULT '[]', gender TEXT, other_notes TEXT
);
CREATE TABLE IF NOT EXISTS applications (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    roll_no TEXT NOT NULL REFERENCES students(roll_no),
    scholarship_id INTEGER NOT NULL REFERENCES scholarships(id),
    status TEXT NOT NULL DEFAULT 'applied',
    submitted_at TEXT, reviewed_by TEXT, remarks TEXT,
    UNIQUE (roll_no, scholarship_id)
);
CREATE TABLE IF NOT EXISTS email_log (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    roll_no TEXT NOT NULL, kind TEXT NOT NULL DEFAULT 'matches',
    subject TEXT, body TEXT, to_addr TEXT,
    status TEXT NOT NULL DEFAULT 'pending_review'
        CHECK (status IN ('pending_review','approved','sent','rejected','failed')),
    created_at TEXT, approved_by TEXT, sent_at TEXT, message_id TEXT, error TEXT
);
CREATE TABLE IF NOT EXISTS email_items (
    email_id INTEGER NOT NULL REFERENCES email_log(id),
    scholarship_id INTEGER NOT NULL REFERENCES scholarships(id),
    PRIMARY KEY (email_id, scholarship_id)
);
CREATE TABLE IF NOT EXISTS reminder_log (
    roll_no TEXT NOT NULL, scholarship_id INTEGER NOT NULL, days_before INTEGER NOT NULL,
    email_id INTEGER, PRIMARY KEY (roll_no, scholarship_id, days_before)
);
CREATE TABLE IF NOT EXISTS audit_log (
    id INTEGER PRIMARY KEY AUTOINCREMENT, at TEXT NOT NULL, actor TEXT NOT NULL,
    action TEXT NOT NULL, roll_no TEXT, detail TEXT
);
"""

LIST_COLS = ("categories", "courses", "years", "states")


def connect(path: str = ":memory:") -> sqlite3.Connection:
    if path != ":memory:":
        import os
        os.makedirs(os.path.dirname(os.path.abspath(path)), exist_ok=True)
    conn = sqlite3.connect(path)
    conn.row_factory = sqlite3.Row
    conn.execute("PRAGMA foreign_keys = ON")
    conn.executescript(SCHEMA)
    return conn


@contextmanager
def transaction(conn):
    try:
        yield conn
        conn.commit()
    except Exception:
        conn.rollback()
        raise


def add_student(conn, **s):
    cols = ",".join(s)
    conn.execute(f"INSERT OR REPLACE INTO students ({cols}) VALUES ({','.join('?' * len(s))})", list(s.values()))
    conn.commit()


def add_scholarship(conn, *, rules=None, documents=None, **s) -> int:
    """Insert a scholarship plus its eligibility rules. Returns the new id."""
    s["documents_required"] = json.dumps(documents or [])
    cols = ",".join(s)
    cur = conn.execute(f"INSERT INTO scholarships ({cols}) VALUES ({','.join('?' * len(s))})", list(s.values()))
    sid = cur.lastrowid
    r = dict(rules or {})
    for c in LIST_COLS:
        r[c] = json.dumps(r.get(c, []))
    r["scholarship_id"] = sid
    conn.execute(f"INSERT INTO eligibility_rules ({','.join(r)}) VALUES ({','.join('?' * len(r))})", list(r.values()))
    conn.commit()
    return sid


def audit(conn, actor: str, action: str, roll_no: str | None = None, detail: str = "", now: str | None = None):
    from datetime import datetime
    conn.execute(
        "INSERT INTO audit_log (at, actor, action, roll_no, detail) VALUES (?,?,?,?,?)",
        (now or datetime.now().isoformat(timespec="seconds"), actor, action, roll_no, detail),
    )
    conn.commit()
