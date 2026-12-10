import assert from 'node:assert/strict';
import { test } from 'node:test';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { slug, berkeleyStreets, oaklandStreets, writeSite, holidayPage } from '../scripts/build_pages.mjs';

const OAK = [
  { attributes: { NAME: 'COLLEGE', TYPE: 'AVE', DAY_ODD: 'M13', TIME_ODD: 'M3', DAY_EVEN: 'T13', TIME_EVEN: 'A1', L_F_ADD: 5401, L_T_ADD: 5499, R_F_ADD: 5400, R_T_ADD: 5498 } },
  { attributes: { NAME: 'COLLEGE', TYPE: 'AVE', DAY_ODD: 'M13', TIME_ODD: 'M3', DAY_EVEN: 'T13', TIME_EVEN: 'A1', L_F_ADD: 5401, L_T_ADD: 5499, R_F_ADD: 5400, R_T_ADD: 5498 } },
  { attributes: { NAME: '96th', TYPE: 'Ave', DAY_ODD: 'bad', DAY_EVEN: 'bad' } },
];

test('slug', () => {
  assert.equal(slug('College Ave'), 'college-ave');
  assert.equal(slug('6th Street'), '6th-street');
});

test('oakland grouping dedupes and drops unparseable streets', () => {
  const m = oaklandStreets(OAK);
  assert.deepEqual([...m.keys()], ['College Ave']);
  assert.equal(m.get('College Ave').length, 2);
  assert.match(m.get('College Ave')[1].when, /afternoon/);
});

test('real berkeley data builds pages + sitemap', () => {
  const rows = JSON.parse(fs.readFileSync('data/berkeley.json', 'utf8')).rows;
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'cc-'));
  const n = writeSite(dir, [
    { city: 'oakland', cityName: 'Oakland', streets: oaklandStreets(OAK) },
    { city: 'berkeley', cityName: 'Berkeley', streets: berkeleyStreets(rows) },
  ]);
  assert.ok(n > 200);
  const acton = fs.readFileSync(path.join(dir, 'streets/berkeley/acton/index.html'), 'utf8');
  assert.match(acton, /Street sweeping on Acton, Berkeley/);
  assert.match(acton, /rel="canonical" href="https:\/\/curbchecker.app\/streets\/berkeley\/acton\/"/);
  assert.ok(fs.existsSync(path.join(dir, 'streets/oakland/college-ave/index.html')));
  const sm = fs.readFileSync(path.join(dir, 'sitemap.xml'), 'utf8');
  assert.equal((sm.match(/<loc>/g) || []).length, n);
  assert.match(fs.readFileSync(path.join(dir, 'robots.txt'), 'utf8'), /Sitemap: https:\/\/curbchecker.app\/sitemap.xml/);
});

test('holiday page lists upcoming no-sweep days per city', () => {
  const { html, url } = holidayPage(undefined, new Date('2026-12-10T12:00:00'));
  assert.equal(url, 'https://curbchecker.app/holidays/');
  assert.match(html, /Friday, December 25, 2026/);
  assert.match(html, /Thursday, September 9, 2027/); // Oakland-only (Admission Day)
  assert.ok(!html.includes('2026-11-26'));
});
