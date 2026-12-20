"""Command line interface.

  python -m scholarship_agent.cli init-demo
  python -m scholarship_agent.cli run 21CS001
  python -m scholarship_agent.cli run-bulk rolls.csv
  python -m scholarship_agent.cli queue | approve ID --by NAME | reject ID --by NAME | send
  python -m scholarship_agent.cli reminders
"""
import argparse
import csv
import sys

from . import agent, mailer, reminders
from .config import Settings
from .db import connect
from .seed import seed_demo


def read_rolls(path: str) -> list[str]:
    with open(path, newline="", encoding="utf-8") as f:
        rows = [r for r in csv.reader(f) if r]
    if rows and rows[0][0].strip().lower() in {"roll_no", "rollno", "roll"}:
        rows = rows[1:]
    return [r[0].strip() for r in rows if r[0].strip()]


def main(argv=None) -> int:
    p = argparse.ArgumentParser(prog="scholarship-agent")
    p.add_argument("--actor", default="cli", help="who is running this (for the audit log)")
    sub = p.add_subparsers(dest="cmd", required=True)
    sub.add_parser("init-demo")
    sub.add_parser("queue")
    sub.add_parser("send")
    sub.add_parser("reminders")
    r = sub.add_parser("run"); r.add_argument("roll_no")
    b = sub.add_parser("run-bulk"); b.add_argument("csv_path")
    for name in ("approve", "reject"):
        a = sub.add_parser(name); a.add_argument("email_id", type=int); a.add_argument("--by", required=True)
    args = p.parse_args(argv)

    settings = Settings()
    conn = connect(settings.db_path)

    if args.cmd == "init-demo":
        seed_demo(conn); print(f"Demo data loaded into {settings.db_path}")
    elif args.cmd == "run":
        print(agent.run_for_roll_no(conn, args.roll_no, settings, args.actor))
    elif args.cmd == "run-bulk":
        for res in agent.run_bulk(conn, read_rolls(args.csv_path), settings, args.actor):
            print(res)
    elif args.cmd == "queue":
        for e in mailer.list_pending(conn):
            print(f"#{e['id']} [{e['kind']}] to {e['to_addr']} ({e['roll_no']}): {e['subject']}\n{e['body']}\n")
    elif args.cmd in ("approve", "reject"):
        getattr(mailer, args.cmd)(conn, args.email_id, args.by); print(f"Email {args.email_id}: {args.cmd}d")
    elif args.cmd == "send":
        print(mailer.send_approved(conn, settings))
    elif args.cmd == "reminders":
        print(f"{reminders.queue_reminders(conn, settings)} reminder(s) queued for review")
    return 0


if __name__ == "__main__":
    sys.exit(main())
