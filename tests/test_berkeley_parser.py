import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent.parent / "scripts"))
from build_berkeley import parse_lines  # noqa: E402

SAMPLE = """Rte Street Name Side From To Day of Month AM PM From To Opt-Out
61 Acroft Ct S 1400 1498 1 st Fri AM Acton Terminus
61 Acton E 1201 1301 1 st Fri PM City Limit Hopkins
22 Acton W 1330 1398 2 nd Mon PM Gilman Hopkins 1300
51 Acton W 1330 1599 1 st Thurs PM Hopkins Keoncrest 1500
22 Hopkins S 1100 1498 2nd Mon PM Cedar Sacramento
62 Acton W 2500 3122 2 nd Fri AM Dwight 66""".splitlines()


def test_parse_sample():
    rows, skipped = parse_lines(SAMPLE)
    assert len(rows) == 6, skipped
    assert rows[0]["street"] == "Acroft Ct"
    assert rows[2] == {
        "route": "22", "street": "Acton", "side": "W", "from": 1330, "to": 1398,
        "week": 2, "day": "Mon", "ampm": "PM", "between": "Gilman Hopkins 1300",
    }
    assert rows[3]["day"] == "Thu"
    assert rows[4]["week"] == 2
