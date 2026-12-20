from datetime import date, timedelta
from types import SimpleNamespace

import pytest

from scholarship_agent import agent, llm, mailer, matcher, reminders
from scholarship_agent.config import Settings
from scholarship_agent.db import add_scholarship, add_student, connect
from scholarship_agent.seed import seed_demo

TODAY = date(2026, 12, 20)


@pytest.fixture
def conn():
    c = connect(":memory:")
    seed_demo(c, TODAY)
    return c


@pytest.fixture
def settings():
    return Settings(db_path=":memory:", use_llm=False, anthropic_api_key="")


def names(res):
    return {m.name for m in res.eligible}


def test_asha_matches_expected(conn):
    got = names(matcher.find_matches(conn, "21CS001", TODAY))
    assert got == {"College Merit Scholarship", "Management Need-Based Aid",
                   "Post Matric Scholarship for OBC/SC", "Girls in Engineering Foundation Award"}


def test_ravi_matches_nothing_income_and_marks(conn):
    assert matcher.find_matches(conn, "21ME014", TODAY).eligible == []


def test_unverified_and_expired_never_match(conn):
    got = names(matcher.find_matches(conn, "21CS001", TODAY))
    assert "Unverified Crawled Scholarship" not in got and "Expired Scholarship" not in got


def test_boundaries_equal_passes(conn):
    add_student(conn, roll_no="B1", name="B", email="b@x.com", course="BE", year=2, marks=75.0,
                category="General", gender="male", state="X", family_income=250000, consent_to_email=1)
    got = names(matcher.find_matches(conn, "B1", TODAY))
    assert "College Merit Scholarship" in got and "Management Need-Based Aid" in got


def test_deadline_today_is_open_yesterday_is_closed(conn):
    add_scholarship(conn, name="Today", track="A", deadline=TODAY.isoformat(), apply_mode="college",
                    status="published", rules={})
    add_scholarship(conn, name="Yesterday", track="A", deadline=(TODAY - timedelta(days=1)).isoformat(),
                    apply_mode="college", status="published", rules={})
    got = names(matcher.find_matches(conn, "21CS001", TODAY))
    assert "Today" in got and "Yesterday" not in got


def test_unknown_roll_number(conn, settings):
    assert agent.run_for_roll_no(conn, "NOPE1", settings, today=TODAY).status == "not_found"


def test_invalid_roll_format_rejected(conn, settings):
    assert agent.run_for_roll_no(conn, "x'; DROP TABLE students;--", settings, today=TODAY).status == "not_found"
    assert conn.execute("SELECT COUNT(*) FROM students").fetchone()[0] == 3


def test_no_consent_blocks_email(conn, settings):
    assert agent.run_for_roll_no(conn, "21EC022", settings, today=TODAY).status == "no_consent"
    assert conn.execute("SELECT COUNT(*) FROM email_log").fetchone()[0] == 0


def test_email_content_college_first_and_no_sensitive_data(conn, settings):
    res = agent.run_for_roll_no(conn, "21CS001", settings, today=TODAY)
    assert res.status == "queued" and res.count == 4
    e = conn.execute("SELECT * FROM email_log WHERE id=?", (res.email_id,)).fetchone()
    body = e["body"]
    assert e["status"] == "pending_review"
    assert body.index("COLLEGE SCHOLARSHIPS") < body.index("EXTERNAL SCHOLARSHIPS")
    assert "management approval is required" in body
    assert "https://example.gov.in/pms" in body
    for secret in ("180000", "OBC", "income", "82.0"):
        assert secret not in body.replace("Income certificate", "").replace("Post Matric Scholarship for OBC/SC", "")
    assert "will get" not in body and "may be eligible" in body


def test_never_emailed_twice(conn, settings):
    agent.run_for_roll_no(conn, "21CS001", settings, today=TODAY)
    again = agent.run_for_roll_no(conn, "21CS001", settings, today=TODAY)
    assert again.status == "no_matches"


def test_rejected_email_allows_resend(conn, settings):
    r = agent.run_for_roll_no(conn, "21CS001", settings, today=TODAY)
    mailer.reject(conn, r.email_id, "staff")
    assert agent.run_for_roll_no(conn, "21CS001", settings, today=TODAY).status == "queued"


def test_applied_scholarships_excluded(conn, settings):
    conn.execute("INSERT INTO applications (roll_no, scholarship_id) VALUES ('21CS001', 1)")
    conn.commit()
    assert "College Merit Scholarship" not in names(matcher.find_matches(conn, "21CS001", TODAY))


def test_only_approved_emails_are_sent(conn, settings):
    r = agent.run_for_roll_no(conn, "21CS001", settings, today=TODAY)
    sent = []
    assert mailer.send_approved(conn, settings, send_fn=lambda *a: sent.append(a) or "id1") == {"sent": 0, "failed": 0}
    assert sent == []
    mailer.approve(conn, r.email_id, "staff")
    assert mailer.send_approved(conn, settings, send_fn=lambda *a: sent.append(a) or "id1")["sent"] == 1
    assert sent[0][0] == "asha@example.com"
    assert conn.execute("SELECT status, approved_by FROM email_log").fetchone()[:] == ("sent", "staff")


def test_send_failure_recorded(conn, settings):
    r = agent.run_for_roll_no(conn, "21CS001", settings, today=TODAY)
    mailer.approve(conn, r.email_id, "staff")
    def boom(*a): raise RuntimeError("smtp down")
    assert mailer.send_approved(conn, settings, send_fn=boom)["failed"] == 1
    assert conn.execute("SELECT status FROM email_log").fetchone()[0] == "failed"


def test_cannot_approve_twice(conn, settings):
    r = agent.run_for_roll_no(conn, "21CS001", settings, today=TODAY)
    mailer.approve(conn, r.email_id, "staff")
    with pytest.raises(ValueError):
        mailer.approve(conn, r.email_id, "staff")


def test_audit_log_written_and_rate_limit(conn):
    s = Settings(db_path=":memory:", use_llm=False, max_lookups_per_hour=2)
    agent.run_for_roll_no(conn, "21ME014", s, actor="u1", today=TODAY)
    agent.run_for_roll_no(conn, "21ME014", s, actor="u1", today=TODAY)
    assert agent.run_for_roll_no(conn, "21ME014", s, actor="u1", today=TODAY).status == "rate_limited"
    assert agent.run_for_roll_no(conn, "21ME014", s, actor="u2", today=TODAY).status == "no_matches"
    assert conn.execute("SELECT COUNT(*) FROM audit_log WHERE action='lookup' AND actor='u1'").fetchone()[0] == 2


def test_bulk(conn, settings):
    res = agent.run_bulk(conn, ["21CS001", "21ME014", "21EC022", "ZZ"], settings, today=TODAY)
    assert [r.status for r in res] == ["queued", "no_matches", "no_consent", "not_found"]


def test_reminders_at_7_and_2_days_once(conn, settings):
    r = agent.run_for_roll_no(conn, "21CS001", settings, today=TODAY)
    mailer.approve(conn, r.email_id, "staff")
    mailer.send_approved(conn, settings, send_fn=lambda *a: "m")
    # Girls award deadline = today+15 -> 7 days left on today+8
    assert reminders.queue_reminders(conn, settings, TODAY + timedelta(days=8)) == 1
    assert reminders.queue_reminders(conn, settings, TODAY + timedelta(days=8)) == 0
    assert reminders.queue_reminders(conn, settings, TODAY + timedelta(days=13)) == 2  # Girls award (2 days) + Merit (7 days)
    kinds = conn.execute("SELECT DISTINCT kind, status FROM email_log WHERE kind='reminder'").fetchall()
    assert [tuple(k) for k in kinds] == [("reminder", "pending_review")]


# ---- LLM layer: validation and fallback ----

def _matches(conn):
    return matcher.find_matches(conn, "21CS001", TODAY).eligible


def test_llm_fallback_without_key(conn, settings):
    out = llm.rank_and_explain({}, _matches(conn), settings)
    assert [m.track for m in out] == sorted(m.track for m in out)
    assert all(m.reason for m in out)


def test_llm_reply_is_validated(conn):
    ms = _matches(conn)
    ids = [m.id for m in ms]
    reply = f'[{{"id": {ids[2]}, "reason": "Best fit."}}, {{"id": 9999, "reason": "ghost"}}, {{"id": {ids[2]}, "reason": "dup"}}]'
    client = SimpleNamespace(messages=SimpleNamespace(
        create=lambda **kw: SimpleNamespace(content=[SimpleNamespace(text=reply)])))
    out = llm.rank_and_explain({"course": "BE"}, ms, Settings(use_llm=True, anthropic_api_key="k"), client=client)
    assert out[0].id == ids[2] and out[0].reason == "Best fit."
    assert sorted(m.id for m in out) == sorted(ids)  # nothing lost, ghost dropped


def test_llm_error_falls_back(conn):
    def boom(**kw): raise RuntimeError("api down")
    client = SimpleNamespace(messages=SimpleNamespace(create=boom))
    out = llm.rank_and_explain({}, _matches(conn), Settings(use_llm=True, anthropic_api_key="k"), client=client)
    assert len(out) == 4


def test_llm_prompt_has_no_identifying_data(conn):
    prompt = llm._prompt({"course": "BE", "branch": "CSE", "year": 3}, _matches(conn))
    for secret in ("21CS001", "Asha", "asha@example.com", "180000"):
        assert secret not in prompt
