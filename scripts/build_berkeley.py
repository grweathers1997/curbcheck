"""Build data/berkeley.json from the City of Berkeley street-sweeping schedule PDFs.

Runs in GitHub Actions (the city sites are reachable there). Usage:
    python scripts/build_berkeley.py            # download + parse
    python scripts/build_berkeley.py a.pdf ...  # parse local PDFs
"""
import json
import re
import sys
import urllib.request
from pathlib import Path

SOURCES = [
    "https://berkeleyca.gov/sites/default/files/2022-03/StreetSweepingSchedule_StNamesA-G.pdf",
    "https://berkeleyca.gov/sites/default/files/2022-03/StreetSweepingSchedule_StNamesH-Z.pdf",
    "https://berkeleyca.gov/sites/default/files/2022-03/StreetSweepingSchedule_StNumbered.pdf",
]

# e.g. "22 Acton W 1330 1398 2 nd Mon PM Gilman Hopkins 1300"
ROW = re.compile(
    r"^(?P<route>\d{1,3})\s+(?P<street>.+?)\s+(?P<side>[NSEW](?:/[NSEW])?)\s+(?P<from>\d{1,5})\s+(?:(?P<to>\d{1,5})\s+)?"
    r"(?P<week>[1-5])\s*(?:st|nd|rd|th)\s*(?P<day>Mon|Tues?|Wed|Thurs?|Fri)\w*\s+(?P<ampm>AM|PM)\b\s*(?P<rest>.*)$",
    re.IGNORECASE,
)


def parse_lines(lines):
    rows, skipped = [], []
    for raw in lines:
        line = " ".join(raw.split())
        if not line or not line[0].isdigit():
            continue
        m = ROW.match(line)
        if not m:
            skipped.append(line)
            continue
        g = m.groupdict()
        if "/" in g["side"]:  # both sides swept together: emit odd and even rows
            lo = int(g["from"]); hi = int(g["to"] or g["from"])
            base = {"route": g["route"], "street": g["street"].strip(), "week": int(g["week"]),
                    "day": g["day"][:3].title(), "ampm": g["ampm"].upper(), "between": g["rest"].strip()}
            ev_lo, od_lo = (lo if lo % 2 == 0 else lo + 1), (lo if lo % 2 else lo + 1)
            rows.append({**base, "side": g["side"], "from": ev_lo, "to": hi})
            rows.append({**base, "side": g["side"], "from": od_lo, "to": hi})
            continue
        rows.append({
            "route": g["route"],
            "street": g["street"].strip(),
            "side": g["side"].upper(),
            "from": int(g["from"]),
            "to": int(g["to"] or g["from"]),
            "week": int(g["week"]),
            "day": g["day"][:3].title(),
            "ampm": g["ampm"].upper(),
            "between": g["rest"].strip(),
        })
    return rows, skipped


def pdf_lines(path):
    import pdfplumber  # installed in the workflow
    out = []
    with pdfplumber.open(path) as pdf:
        for page in pdf.pages:
            out.extend((page.extract_text() or "").splitlines())
    return out


def main(argv):
    paths = argv[1:]
    if not paths:
        Path("build").mkdir(exist_ok=True)
        for url in SOURCES:
            dest = Path("build") / url.rsplit("/", 1)[-1]
            req = urllib.request.Request(url, headers={"User-Agent": "curbcheck-data-build"})
            dest.write_bytes(urllib.request.urlopen(req, timeout=60).read())
            paths.append(str(dest))
    rows, skipped = [], []
    for p in paths:
        r, s = parse_lines(pdf_lines(p))
        rows += r
        skipped += s
    Path("data").mkdir(exist_ok=True)
    Path("data/berkeley.json").write_text(json.dumps({"source": SOURCES, "rows": rows}, separators=(",", ":")))
    Path("data/berkeley_skipped.txt").write_text("\n".join(skipped))
    print(f"parsed {len(rows)} rows, skipped {len(skipped)} lines")
    if len(rows) < 500:
        sys.exit("too few rows parsed — PDF layout may have changed")


if __name__ == "__main__":
    main(sys.argv)
