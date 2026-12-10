import datetime as dt
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent.parent / "scripts"))
from send_outreach import eligible, render  # noqa: E402


def row(i, email, status="approved", template="neighborhood", by="george", sent_at=""):
    return {"id": str(i), "org": f"Org{i}", "email": email, "category": "nbhd", "city": "Oakland",
            "template": template, "personal_line": "Hi.", "street_link": "", "status": status,
            "approved_by": by, "sent_at": sent_at}


def test_rules():
    early, late = dt.date(2026, 12, 15), dt.date(2027, 1, 10)
    rows = [row(1, "a@x.org"), row(2, "b@x.org", by=""), row(3, "c@blocked.org"), row(4, "d@x.org", status="draft")]
    dnc = {"@blocked.org"}
    assert [r["id"] for r in eligible(rows, dnc, early)] == ["1"]          # george gate + DNC + draft
    assert [r["id"] for r in eligible(rows, dnc, late)] == ["1", "2"]      # gate lifts after 12/23
    many = [row(i, f"{i}@y.org") for i in range(40)]
    assert len(eligible(many, set(), late)) == 15                          # daily cap


def test_one_first_contact_and_followup_timing():
    today = dt.date(2027, 1, 20)
    sent = row(1, "a@x.org", status="sent", sent_at="2027-01-05T17:00:00+00:00")
    again = row(2, "a@x.org")
    fu = row(3, "a@x.org", template="followup")
    assert [r["id"] for r in eligible([sent, again, fu], set(), today)] == ["3"]
    too_soon = row(1, "a@x.org", status="sent", sent_at="2027-01-15T17:00:00+00:00")
    assert eligible([too_soon, fu], set(), today) == []
    fu_done = row(4, "a@x.org", template="followup", status="sent", sent_at="2027-01-16T00:00:00+00:00")
    assert eligible([sent, fu_done, fu], set(), today) == []


def test_render_tracks_channel():
    subject, body = render(row(1, "a@x.org"))
    assert "Oakland" in subject
    assert "https://curbchecker.app/?src=email-nbhd" in body
    assert "{" not in body


def test_followup_subject_quotes_original():
    sent = row(1, "a@x.org", status="sent", sent_at="2027-01-05T17:00:00+00:00")
    fu = row(2, "a@x.org", template="followup")
    first_subject, _ = render(sent)
    subject, body = render(fu, [sent, fu])
    assert subject == f"Re: {first_subject}"
    assert "{" not in body
