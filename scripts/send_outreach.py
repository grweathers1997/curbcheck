"""Send today's approved outreach emails (max 15/day), honoring every rule in PROTOCOL.md.

Runs daily from .github/workflows/outreach.yml. It sends only when the SMTP_USER and
SMTP_APP_PASSWORD repo secrets exist; otherwise it does a dry run and prints what it would send.

outreach/queue.csv columns:
  id,org,email,category,city,template,personal_line,street_link,status,approved_by,sent_at
  status: draft | approved | sent | skip
  Before 2026-12-23 a row also needed approved_by=george (lifted by George that day).
"""
import csv
import datetime as dt
import os
import smtplib
import ssl
import sys
from email.message import EmailMessage
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
Q = ROOT / "outreach/queue.csv"
DNC = ROOT / "outreach/do-not-contact.txt"
TPL = ROOT / "outreach/templates"
DAILY_CAP = 15
GEORGE_GATE_UNTIL = dt.date(2026, 12, 23)  # George lifted per-batch review on 2026-12-23
FIELDS = ["id", "org", "email", "category", "city", "template", "personal_line", "street_link", "status", "approved_by", "sent_at"]


def load_dnc():
    if not DNC.exists():
        return set()
    out = set()
    for line in DNC.read_text().splitlines():
        line = line.split("#", 1)[0].strip().lower()
        if line:
            out.add(line)
    return out


def blocked(email, dnc):
    e = email.strip().lower()
    return e in dnc or ("@" + e.split("@")[-1]) in dnc


def original_subject(row, rows):
    """Subject of the first-contact email this follow-up answers (same address, already sent)."""
    for r in rows or []:
        if (r is not row and r["email"].strip().lower() == row["email"].strip().lower()
                and r["template"] != "followup" and r["status"] == "sent"):
            return render(r)[0]
    return f"Free street-sweeping reminders for {row['city']}"


def render(row, rows=None):
    text = (TPL / f"{row['template']}.md").read_text()
    src = f"email-{row['category']}".lower().replace(" ", "-")
    fields = {
        "org": row["org"], "city": row["city"], "personal_line": row["personal_line"].strip(),
        "link": f"https://curbchecker.app/?src={src}",
        "street_link": row.get("street_link") or f"https://curbchecker.app/streets/{row['city'].lower()}/?src={src}",
        "original_subject": original_subject(row, rows) if row["template"] == "followup" else "",
    }
    for k, v in fields.items():
        text = text.replace("{" + k + "}", v)
    subject, body = text.split("\n", 1)
    return subject.replace("Subject:", "").strip(), body.strip() + "\n"


def eligible(rows, dnc, today):
    sent_emails = {}
    for r in rows:
        if r["status"] == "sent" and r["sent_at"]:
            sent_emails.setdefault(r["email"].lower(), []).append((r["template"], r["sent_at"]))
    picks = []
    for r in rows:
        if r["status"] != "approved" or not r["email"] or blocked(r["email"], dnc):
            continue
        if today < GEORGE_GATE_UNTIL and r.get("approved_by", "").strip().lower() != "george":
            continue
        prior = sent_emails.get(r["email"].lower(), [])
        if r["template"] == "followup":
            first = [p for p in prior if p[0] != "followup"]
            if not first or any(p[0] == "followup" for p in prior):
                continue
            if (today - dt.date.fromisoformat(first[0][1][:10])).days < 10:
                continue
        elif prior:
            continue  # one first-contact email per address, ever
        picks.append(r)
        if len(picks) >= DAILY_CAP:
            break
    return picks


def main():
    today = dt.date.today()
    rows = list(csv.DictReader(Q.open())) if Q.exists() else []
    dnc = load_dnc()
    picks = eligible(rows, dnc, today)
    user, pw = os.environ.get("SMTP_USER"), os.environ.get("SMTP_APP_PASSWORD")
    live = bool(user and pw)
    print(f"{len(picks)} eligible today; mode={'LIVE' if live else 'DRY RUN'}")
    if not picks:
        return
    server = None
    if live:
        server = smtplib.SMTP_SSL("smtp.gmail.com", 465, context=ssl.create_default_context())
        server.login(user, pw)
    for r in picks:
        subject, body = render(r, rows)
        if live:
            msg = EmailMessage()
            msg["From"] = f"curbchecker <{user}>"
            msg["Reply-To"] = "hello@curbchecker.app"
            msg["To"] = r["email"]
            msg["Subject"] = subject
            msg.set_content(body)
            server.send_message(msg)
            r["status"], r["sent_at"] = "sent", dt.datetime.now(dt.timezone.utc).isoformat(timespec="seconds")
        print(f"- {r['id']} {r['org']} <{r['email']}> [{r['template']}] {subject}")
    if server:
        server.quit()
        with Q.open("w", newline="") as f:
            w = csv.DictWriter(f, fieldnames=FIELDS)
            w.writeheader()
            for r in rows:
                w.writerow({k: r.get(k, "") for k in FIELDS})


if __name__ == "__main__":
    sys.exit(main())
