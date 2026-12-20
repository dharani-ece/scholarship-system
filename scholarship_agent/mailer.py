"""Review queue and sending (plan section 8 step 7). v1: every email waits for staff approval."""
import smtplib
import uuid
from datetime import datetime
from email.message import EmailMessage

from .db import audit


def _now():
    return datetime.now().isoformat(timespec="seconds")


def list_pending(conn):
    return conn.execute("SELECT * FROM email_log WHERE status='pending_review' ORDER BY id").fetchall()


def approve(conn, email_id: int, approver: str):
    cur = conn.execute("UPDATE email_log SET status='approved', approved_by=? WHERE id=? AND status='pending_review'",
                       (approver, email_id))
    if cur.rowcount == 0:
        raise ValueError(f"Email {email_id} is not pending review")
    conn.commit()
    audit(conn, approver, "approve_email", detail=str(email_id))


def reject(conn, email_id: int, approver: str):
    cur = conn.execute("UPDATE email_log SET status='rejected', approved_by=? WHERE id=? AND status='pending_review'",
                       (approver, email_id))
    if cur.rowcount == 0:
        raise ValueError(f"Email {email_id} is not pending review")
    conn.commit()
    audit(conn, approver, "reject_email", detail=str(email_id))


def _send_smtp(settings, to_addr, subject, body) -> str:
    msg = EmailMessage()
    msg["From"], msg["To"], msg["Subject"] = settings.mail_from, to_addr, subject
    msg_id = f"<{uuid.uuid4()}@scholarship-agent>"
    msg["Message-ID"] = msg_id
    msg.set_content(body)
    with smtplib.SMTP(settings.smtp_host, settings.smtp_port, timeout=30) as s:
        s.starttls()
        if settings.smtp_user:
            s.login(settings.smtp_user, settings.smtp_password)
        s.send_message(msg)
    return msg_id


def send_approved(conn, settings, send_fn=None) -> dict:
    """Send every approved email. Only 'approved' rows are ever sent, never pending ones."""
    out = {"sent": 0, "failed": 0}
    for row in conn.execute("SELECT * FROM email_log WHERE status='approved' ORDER BY id").fetchall():
        try:
            if send_fn:
                mid = send_fn(row["to_addr"], row["subject"], row["body"])
            elif settings.mail_backend == "smtp":
                mid = _send_smtp(settings, row["to_addr"], row["subject"], row["body"])
            else:
                print(f"--- [console mail] To: {row['to_addr']} | {row['subject']}\n{row['body']}\n")
                mid = f"console-{row['id']}"
            conn.execute("UPDATE email_log SET status='sent', sent_at=?, message_id=? WHERE id=?",
                         (_now(), mid, row["id"]))
            out["sent"] += 1
        except Exception as e:  # keep going; record the failure
            conn.execute("UPDATE email_log SET status='failed', error=? WHERE id=?", (str(e)[:300], row["id"]))
            out["failed"] += 1
        conn.commit()
    audit(conn, "system", "send_approved", detail=str(out))
    return out
