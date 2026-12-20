# Scholarship Fetching Agent (v1)

Built from [plan.md](plan.md). Give it a roll number; it finds eligible college (Track A) and external (Track B) scholarships and queues a reviewed email.

## What is built (plan phases 1, 3, partial 5, 6)
- `db.py` – SQLite schema from plan section 7 (students, scholarships, eligibility_rules, applications, email_log, audit_log).
- `matcher.py` – **SQL-style hard rules decide eligibility** (marks, income, category, course, year, state, gender), open deadlines only, Track A `published` / Track B `verified` only, skips already-sent or applied.
- `llm.py` – optional Claude (Sonnet 5.5) ranking and one-line reasons. Receives no identifying data; reply is validated; any failure falls back to a deterministic order.
- `composer.py` – Jinja2 email, college section first, all facts (deadline, amount, link) from the database, no income/category in the body.
- `mailer.py` – review queue: nothing is sent until staff approve. Console or SMTP backend.
- `reminders.py` – reminders at 7 and 2 days before a deadline, once each.
- `agent.py` – the pipeline: validate, consent check, audit log, rate limit, match, rank, compose, queue.

## Not built yet
Admin portal (Streamlit), Track A application statuses flow, daily crawler and Haiku extraction (phase 4), Postgres, bulk scheduling. See plan section 11.

## Run
```powershell
pip install -r requirements.txt
python -m scholarship_agent.cli init-demo
python -m scholarship_agent.cli run 21CS001
python -m scholarship_agent.cli queue
python -m scholarship_agent.cli approve 1 --by staff1
python -m scholarship_agent.cli send
python -m scholarship_agent.cli run-bulk rolls.csv
python -m scholarship_agent.cli reminders
python -m pytest
```
Copy `.env.example` to `.env` values into your environment. Set `ANTHROPIC_API_KEY` to enable LLM ranking, `MAIL_BACKEND=smtp` plus `SMTP_*` to send real mail.

## Note
`SPEC.md` describes a Next.js/Vercel system for a different, wider scholarship-management product; this agent follows `plan.md` only.
