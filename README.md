# curbchecker

_Repo name is still `curbcheck`; the product is **curbchecker**._
Parking Business Idea

Live at **https://curbchecker.app** · **Can I park here, and until when?** A no-download web app for street sweeping in Oakland and Berkeley.

## v1 scope (deliberately small)
- One question answered: open → location or address → green/amber/red answer with the next sweep time.
- Oakland: live query of the city's `OaklandDayRouteSweepingSegments` ArcGIS layer (day/week codes per odd/even side).
- Berkeley: the city's schedule PDFs parsed into `data/berkeley.json` by a weekly GitHub Action.
- Engagement loop: "⭐ This is my street" (saved on device) + "📅 Remind me" (recurring calendar event, 12h and 1h alerts).
- Zero backend, zero cost: static files on GitHub Pages; OpenStreetMap tiles and Nominatim geocoding.

## Not in v1 (on purpose)
Meters, permits, time limits, sign-photo scanning (needs an API key + a small backend), push notifications, SF.

## Known data caveats
- Oakland time codes (`M3`, `A1` …) aren't documented; the app assumes morning = 8–11, afternoon = 12–3 and labels hours "approximate".
- Oakland's layer is dated Feb 2024 and covers parking-controlled day routes only.
- Berkeley PDFs give AM/PM, not clock hours (app assumes 8–12 / 12–4).
- The posted sign always wins — the UI says so.

## Success metric
Weekly active users with a saved street. Counted free via Abacus (no account); see `/stats.html` for weekly users, users with a saved street, checks, saves, reminders.

## Run locally
```
python3 -m http.server 8000   # then open http://localhost:8000
node --test tests/schedule.test.mjs tests/pages.test.mjs && python -m pytest -q tests/
```

## Collaboration
See [PROTOCOL.md](PROTOCOL.md).
