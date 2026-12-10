import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  parseOaklandDay, parseBerkeleyDay, nextSweep, verdict, weekOfMonth, berkeleyMatch, normStreet, buildICS,
} from '../src/schedule.js';

test('oakland day codes', () => {
  assert.deepEqual(parseOaklandDay('M13'), { day: 1, weeks: [1, 3] });
  assert.deepEqual(parseOaklandDay('T24'), { day: 2, weeks: [2, 4] });
  assert.deepEqual(parseOaklandDay('TH13'), { day: 4, weeks: [1, 3] });
  assert.equal(parseOaklandDay('???'), null);
});

test('berkeley day parse', () => {
  assert.deepEqual(parseBerkeleyDay('2', 'Mon'), { day: 1, weeks: [2] });
  assert.deepEqual(parseBerkeleyDay(1, 'Thurs'), { day: 4, weeks: [1] });
  assert.deepEqual(parseBerkeleyDay(1, 'Tues'), { day: 2, weeks: [1] });
});

test('week of month', () => {
  assert.equal(weekOfMonth(new Date(2026, 11, 7)), 1); // Mon Dec 7 2026
  assert.equal(weekOfMonth(new Date(2026, 11, 14)), 2);
  assert.equal(weekOfMonth(new Date(2026, 11, 21)), 3);
});

test('next sweep: 1st & 3rd Monday from Tue Dec 8 2026 → Mon Dec 21', () => {
  const s = nextSweep({ day: 1, weeks: [1, 3], startHour: 8, endHour: 11 }, new Date(2026, 11, 8, 12));
  assert.equal(s.start.getDate(), 21);
  assert.equal(s.start.getHours(), 8);
});

test('next sweep skips holiday (Fri Dec 25 2026 is 4th Fri)', () => {
  const s = nextSweep({ day: 5, weeks: [4], startHour: 8, endHour: 12 }, new Date(2026, 11, 20));
  assert.equal(s.start.getMonth(), 0); // Jan 22 2027
  assert.equal(s.start.getDate(), 22);
});

test('verdict states', () => {
  const sw = { start: new Date(2026, 11, 21, 8), end: new Date(2026, 11, 21, 11) };
  assert.equal(verdict(sw, new Date(2026, 11, 21, 9)).status, 'now');
  assert.equal(verdict(sw, new Date(2026, 11, 20, 20)).status, 'soon');
  assert.equal(verdict(sw, new Date(2026, 11, 10, 9)).status, 'ok');
  assert.equal(verdict(null).status, 'unknown');
});

test('same-day window already passed rolls forward', () => {
  const s = nextSweep({ day: 1, weeks: [3], startHour: 8, endHour: 11 }, new Date(2026, 11, 21, 12));
  assert.equal(s.start.getMonth(), 2); // Jan 18 (MLK) and Feb 15 (Presidents) skipped → Mar 15 2027
  assert.equal(s.start.getDate(), 15);
  assert.ok(s.start > new Date(2026, 11, 21, 12));
});

test('street normalization + berkeley match by parity', () => {
  assert.equal(normStreet('Acton St'), 'ACTON');
  assert.equal(normStreet('6th Street'), '6');
  const rows = [
    { street: 'Acton', from: 2000, to: 2498, week: 2, day: 'Mon', ampm: 'AM' },
    { street: 'Acton', from: 2001, to: 2499, week: 1, day: 'Fri', ampm: 'AM' },
  ];
  assert.equal(berkeleyMatch(rows, 'Acton Street', 2400)[0].day, 'Mon');
  assert.equal(berkeleyMatch(rows, 'Acton St', 2401)[0].day, 'Fri');
});

test('ics has monthly rule', () => {
  const ics = buildICS({ title: 't', rule: { day: 1, weeks: [1, 3] }, startHour: 8, endHour: 11, location: 'x', firstDate: new Date(2026, 11, 21) });
  assert.match(ics, /RRULE:FREQ=MONTHLY;BYDAY=1MO,3MO/);
  assert.match(ics, /DTSTART;TZID=America\/Los_Angeles:20261221T080000/);
});

test('holidays are per city', async () => {
  const { holidaysFor } = await import('../src/schedule.js');
  // Oakland skips Farmworkers Day (Wed Mar 31 2027); Berkeley observes it on Mon Mar 29.
  const oak = nextSweep({ day: 3, weeks: [5], startHour: 8, endHour: 11, city: 'oakland' }, new Date(2027, 2, 20));
  assert.notEqual(oak.start.getMonth(), 2);
  const bk = nextSweep({ day: 3, weeks: [5], startHour: 8, endHour: 12, city: 'berkeley' }, new Date(2027, 2, 20));
  assert.equal(bk.start.getMonth(), 2);
  assert.equal(bk.start.getDate(), 31);
  // California Admission Day is Oakland-only.
  assert.ok(holidaysFor('oakland').has('2027-09-09'));
  assert.ok(!holidaysFor('berkeley').has('2027-09-09'));
  // Both cities skip Christmas.
  assert.ok(holidaysFor('berkeley').has('2026-12-25') && holidaysFor('oakland').has('2026-12-25'));
});
