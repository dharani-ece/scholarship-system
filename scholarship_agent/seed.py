"""Demo data so the agent can be tried end to end. Not for production."""
from datetime import date, timedelta

from .db import add_scholarship, add_student


def seed_demo(conn, today: date | None = None):
    today = today or date.today()
    d = lambda n: (today + timedelta(days=n)).isoformat()
    add_student(conn, roll_no="21CS001", name="Asha K", email="asha@example.com", course="BE", branch="CSE",
                year=3, marks=82.0, category="OBC", gender="female", state="Tamil Nadu",
                family_income=180000, consent_to_email=1)
    add_student(conn, roll_no="21ME014", name="Ravi S", email="ravi@example.com", course="BE", branch="MECH",
                year=2, marks=61.0, category="General", gender="male", state="Tamil Nadu",
                family_income=900000, consent_to_email=1)
    add_student(conn, roll_no="21EC022", name="Meena P", email="meena@example.com", course="BE", branch="ECE",
                year=4, marks=90.0, category="SC", gender="female", state="Kerala",
                family_income=100000, consent_to_email=0)
    add_scholarship(conn, name="College Merit Scholarship", provider="College", track="A",
                    amount="INR 25,000", deadline=d(20), apply_mode="college", status="published",
                    documents=["Marksheet", "Fee receipt"], rules={"min_marks": 75, "years": [2, 3, 4]})
    add_scholarship(conn, name="Management Need-Based Aid", provider="College", track="A",
                    amount="INR 40,000", deadline=d(30), apply_mode="college", status="published",
                    documents=["Income certificate"], rules={"max_income": 250000})
    add_scholarship(conn, name="Post Matric Scholarship for OBC/SC", provider="State Government", track="B",
                    amount="Up to INR 30,000", deadline=d(45), apply_mode="external", status="verified",
                    apply_link="https://example.gov.in/pms", source_url="https://example.gov.in/pms",
                    documents=["Caste certificate", "Income certificate"],
                    rules={"categories": ["OBC", "SC", "ST"], "max_income": 250000, "states": ["Tamil Nadu"]})
    add_scholarship(conn, name="Girls in Engineering Foundation Award", provider="Example Foundation", track="B",
                    amount="INR 50,000", deadline=d(15), apply_mode="external", status="verified",
                    apply_link="https://example.org/gie", documents=["Marksheet"],
                    rules={"gender": "female", "courses": ["BE"], "min_marks": 70})
    add_scholarship(conn, name="Unverified Crawled Scholarship", provider="Unknown", track="B",
                    amount="INR 1,00,000", deadline=d(10), apply_mode="external", status="needs_review",
                    apply_link="https://suspicious.example", rules={})
    add_scholarship(conn, name="Expired Scholarship", provider="College", track="A", amount="INR 10,000",
                    deadline=d(-5), apply_mode="college", status="published", rules={})
