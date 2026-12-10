// curbchecker — schedule logic shared by the browser app and the tests.
// Pure functions only: no DOM, no network.

const DAY_INDEX = { SUN: 0, MON: 1, TUE: 2, WED: 3, THU: 4, FRI: 5, SAT: 6 };
const DAY_NAMES = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const ORD = ['', '1st', '2nd', '3rd', '4th', '5th'];

// Holidays when sweeping is skipped, per city. ISO dates, local time. Verify each December.
// Oakland: the city's published "no street sweeping" list (oaklandca.gov Street Sweeping page,
//   read 2026-12-10), including observed dates.
// Berkeley: the city's official holiday list (berkeleyca.gov City Holidays, read 2026-12-10).
//   Berkeley doesn't publish a sweeping-specific list; its "reduced service days" are NOT
//   skipped here until the city confirms, because skipping a real sweep costs a ticket.
export const HOLIDAYS_BY_CITY = {
  oakland: new Set([
    '2026-12-25', '2027-01-01', '2027-01-18', '2027-02-15', '2027-03-31', '2027-05-31',
    '2027-06-18', '2027-06-19', '2027-07-04', '2027-07-05', '2027-09-06', '2027-09-09',
    '2027-11-11', '2027-11-25', '2027-11-26', '2027-12-24', '2027-12-25',
  ]),
  berkeley: new Set([
    '2026-12-25', '2027-01-01', '2027-01-18', '2027-02-12', '2027-02-15', '2027-03-29',
    '2027-05-17', '2027-05-31', '2027-06-18', '2027-07-05', '2027-09-06', '2027-10-11',
    '2027-11-11', '2027-11-25', '2027-11-26', '2027-12-24',
  ]),
};
/** Holidays for a rule's city. A rule with no city gets only the holidays both cities share. */
export function holidaysFor(city) {
  const c = String(city || '').toLowerCase();
  if (HOLIDAYS_BY_CITY[c]) return HOLIDAYS_BY_CITY[c];
  const [a, b] = Object.values(HOLIDAYS_BY_CITY);
  return new Set([...a].filter((d) => b.has(d)));
}
// Back-compat export: the shared set.
export const HOLIDAYS = holidaysFor(null);

const iso = (d) =>
  `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;

/** Which occurrence (1-5) of its weekday is this date within its month? */
export function weekOfMonth(date) {
  return Math.floor((date.getDate() - 1) / 7) + 1;
}

/**
 * Parse an Oakland day code like "M13" (Mon, 1st & 3rd), "T24", "W1", "TH13", "F24".
 * Returns { day: 0-6, weeks: [1,3] } or null.
 */
export function parseOaklandDay(code) {
  if (!code) return null;
  const m = String(code).trim().toUpperCase().match(/^(TH|SA|SU|M|T|W|F)(\d{1,5})?$/);
  if (!m) return null;
  const map = { M: 1, T: 2, W: 3, TH: 4, F: 5, SA: 6, SU: 0 };
  const weeks = m[2] ? [...new Set(m[2].split('').map(Number))].filter((w) => w >= 1 && w <= 5) : [1, 2, 3, 4, 5];
  return { day: map[m[1]], weeks };
}

/**
 * Parse a Berkeley row's "2nd Mon" / "1 st Thurs" into { day, weeks }.
 */
export function parseBerkeleyDay(weekStr, dayStr) {
  const w = parseInt(String(weekStr), 10);
  const d = String(dayStr).trim().toUpperCase().slice(0, 3);
  const key = d === 'THU' ? 'THU' : d === 'TUE' ? 'TUE' : d;
  if (!(key in DAY_INDEX) || !(w >= 1 && w <= 5)) return null;
  return { day: DAY_INDEX[key], weeks: [w] };
}

/**
 * Next sweep start on or after `from`. `rule` = { day, weeks, startHour, endHour, city }.
 * Skips holidays. Returns { start: Date, end: Date } or null within `horizonDays`.
 */
export function nextSweep(rule, from = new Date(), horizonDays = 120) {
  if (!rule) return null;
  const startHour = rule.startHour ?? 8;
  const endHour = rule.endHour ?? 12;
  const holidays = holidaysFor(rule.city);
  const base = new Date(from.getFullYear(), from.getMonth(), from.getDate());
  for (let i = 0; i <= horizonDays; i++) {
    const d = new Date(base.getFullYear(), base.getMonth(), base.getDate() + i);
    if (d.getDay() !== rule.day) continue;
    if (!rule.weeks.includes(weekOfMonth(d))) continue;
    if (holidays.has(iso(d))) continue;
    const start = new Date(d.getFullYear(), d.getMonth(), d.getDate(), startHour);
    const end = new Date(d.getFullYear(), d.getMonth(), d.getDate(), endHour);
    if (end <= from) continue; // today's window already over
    return { start, end };
  }
  return null;
}

/**
 * The answer card: { status: 'ok'|'soon'|'now', headline, until }.
 * 'now' = inside a sweep window; 'soon' = window starts within 24h.
 */
export function verdict(sweep, now = new Date()) {
  if (!sweep) return { status: 'unknown', headline: 'No sweeping found in the next 4 months', until: null };
  if (now >= sweep.start && now < sweep.end) {
    return { status: 'now', headline: `No parking — sweeping until ${fmtTime(sweep.end)}`, until: sweep.end };
  }
  const hrs = (sweep.start - now) / 36e5;
  const when = `${fmtDay(sweep.start, now)} at ${fmtTime(sweep.start)}`;
  return { status: hrs <= 24 ? 'soon' : 'ok', headline: `OK to park until ${when}`, until: sweep.start };
}

export function describeRule(rule) {
  if (!rule) return '';
  const weeks = rule.weeks.length >= 5 ? 'every' : rule.weeks.map((w) => ORD[w]).join(' & ');
  return `${weeks} ${DAY_NAMES[rule.day]} of the month`;
}

export function fmtTime(d) {
  return d.toLocaleTimeString('en-US', { hour: 'numeric', minute: d.getMinutes() ? '2-digit' : undefined });
}

export function fmtDay(d, now = new Date()) {
  const a = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const b = new Date(d.getFullYear(), d.getMonth(), d.getDate());
  const diff = Math.round((b - a) / 864e5);
  if (diff === 0) return 'today';
  if (diff === 1) return 'tomorrow';
  return d.toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric' });
}

/**
 * Berkeley lookup. rows: [{street, side, from, to, week, day, ampm}], street names normalized.
 * Returns matching rows for this house number (parity + range).
 */
export function berkeleyMatch(rows, street, number) {
  const s = normStreet(street);
  const n = Number(number);
  return rows.filter((r) => normStreet(r.street) === s && n >= r.from && n <= r.to && (r.from % 2) === (n % 2));
}

/** Rows on the same street (both sides) near this number — used when parity is unknown. */
export function berkeleyNearby(rows, street, number) {
  const s = normStreet(street);
  const n = Number(number);
  return rows.filter((r) => normStreet(r.street) === s && n >= r.from - 1 && n <= r.to + 1);
}

export function normStreet(name) {
  return String(name || '')
    .toUpperCase()
    .replace(/\./g, '')
    .replace(/\b(STREET|ST|AVENUE|AVE|AV|ROAD|RD|DRIVE|DR|COURT|CT|PLACE|PL|WAY|LANE|LN|BOULEVARD|BLVD|TERRACE|TER|PATH|CIRCLE|CIR)\b/g, '')
    .replace(/\b(NORTH|SOUTH|EAST|WEST)\b/g, (m) => m[0])
    .replace(/\b(\d+)(ST|ND|RD|TH)\b/g, '$1')
    .replace(/\s+/g, ' ')
    .trim();
}

// Berkeley AM/PM windows. The schedule PDFs don't print clock hours; these are the
// default assumptions and are shown to the user as "check the posted sign".
export const BERKELEY_HOURS = { AM: [8, 12], PM: [12, 16] };

/** Build an .ics with a recurring event (monthly nth-weekday) and a 12h + 1h alarm. */
export function buildICS({ title, rule, startHour, endHour, location, firstDate }) {
  const days = ['SU', 'MO', 'TU', 'WE', 'TH', 'FR', 'SA'];
  const byday = rule.weeks.map((w) => `${w}${days[rule.day]}`).join(',');
  const d = firstDate;
  const p = (x) => String(x).padStart(2, '0');
  const dt = (h) => `${d.getFullYear()}${p(d.getMonth() + 1)}${p(d.getDate())}T${p(h)}0000`;
  const uid = `curbchecker-${Date.now()}@curbchecker`;
  return [
    'BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//curbchecker//EN', 'BEGIN:VEVENT',
    `UID:${uid}`,
    `DTSTAMP:${new Date().toISOString().replace(/[-:]/g, '').slice(0, 15)}Z`,
    `DTSTART;TZID=America/Los_Angeles:${dt(startHour)}`,
    `DTEND;TZID=America/Los_Angeles:${dt(endHour)}`,
    `RRULE:FREQ=MONTHLY;BYDAY=${byday}`,
    `SUMMARY:${title}`,
    `LOCATION:${location}`,
    'DESCRIPTION:Street sweeping — move your car. Check posted signs; holidays may be skipped. (curbchecker)',
    'BEGIN:VALARM', 'TRIGGER:-PT12H', 'ACTION:DISPLAY', 'DESCRIPTION:Street sweeping tomorrow — move your car', 'END:VALARM',
    'BEGIN:VALARM', 'TRIGGER:-PT1H', 'ACTION:DISPLAY', 'DESCRIPTION:Street sweeping in 1 hour', 'END:VALARM',
    'END:VEVENT', 'END:VCALENDAR',
  ].join('\r\n');
}
