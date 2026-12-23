// Generate one static page per street (Berkeley + Oakland), city indexes, sitemap and robots.
// Runs in the deploy workflow:  node scripts/build_pages.mjs <outDir>
// Oakland data is fetched from the city's ArcGIS layer at build time; if that fails the
// Berkeley pages still build (the deploy never fails because of Oakland).
import fs from 'node:fs';
import path from 'node:path';
import { parseOaklandDay, parseBerkeleyDay, describeRule, HOLIDAYS_BY_CITY } from '../src/schedule.js';

const SITE = 'https://curbchecker.app';
const OAK_LAYER = 'https://services.arcgis.com/9tC74aDHuml0x5Yz/arcgis/rest/services/OaklandDayRouteSweepingSegments/FeatureServer/0';

export const slug = (s) => String(s).toLowerCase().replace(/&/g, 'and').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
const esc = (s) => String(s ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const titleCase = (s) => String(s).toLowerCase().replace(/\b([a-z])/g, (m) => m.toUpperCase()).replace(/\b(\d+)(St|Nd|Rd|Th)\b/g, (m, n, x) => n + x.toLowerCase());

// ---------- load ----------
export function berkeleyStreets(rows) {
  const by = new Map();
  for (const r of rows) {
    const rule = parseBerkeleyDay(r.week, r.day);
    if (!rule) continue;
    const name = titleCase(r.street);
    if (!by.has(name)) by.set(name, []);
    by.get(name).push({
      range: `${r.from}–${r.to}`, lo: r.from,
      side: r.side.includes('/') ? 'Both sides' : `${r.from % 2 ? 'Odd' : 'Even'} (${r.side} side)`,
      when: `${describeRule(rule)}, ${r.ampm === 'AM' ? 'morning' : 'afternoon'}`,
      between: String(r.between || '').replace(/\s+\d+$/, ''), rule, startHour: r.ampm === 'AM' ? 8 : 12, endHour: r.ampm === 'AM' ? 12 : 16,
    });
  }
  return by;
}

export function oaklandStreets(features) {
  const by = new Map();
  const timeWord = (c) => (String(c || '').toUpperCase().startsWith('A') ? 'afternoon' : 'morning');
  const hours = (c) => (String(c || '').toUpperCase().startsWith('A') ? [12, 15] : [8, 11]);
  const seen = new Set();
  for (const { attributes: a } of features) {
    if (!a?.NAME) continue;
    const name = titleCase(`${a.PREFIX ? a.PREFIX + ' ' : ''}${a.NAME}${a.TYPE ? ' ' + a.TYPE : ''}`.trim());
    if (!by.has(name)) by.set(name, []);
    const lo = Math.min(...[a.L_F_ADD, a.L_T_ADD, a.R_F_ADD, a.R_T_ADD].map(Number).filter((n) => n > 0)) || 0;
    const hi = Math.max(...[a.L_F_ADD, a.L_T_ADD, a.R_F_ADD, a.R_T_ADD].map(Number).filter((n) => n > 0)) || 0;
    for (const [parity, day, time] of [['Odd', a.DAY_ODD, a.TIME_ODD], ['Even', a.DAY_EVEN, a.TIME_EVEN]]) {
      const rule = parseOaklandDay(day);
      if (!rule) continue;
      const key = `${name}|${lo}|${hi}|${parity}|${day}|${time}`;
      if (seen.has(key)) continue;
      seen.add(key);
      const [s, e] = hours(time);
      by.get(name).push({
        range: lo ? `${lo}–${hi}` : '—', lo, side: `${parity} addresses`,
        when: `${describeRule(rule)}, ${timeWord(time)}`, between: '', rule, startHour: s, endHour: e,
      });
    }
  }
  for (const [k, v] of by) if (!v.length) by.delete(k);
  return by;
}

async function fetchOakland() {
  const out = [];
  for (let offset = 0; offset < 60000; offset += 2000) {
    const q = new URLSearchParams({
      where: '1=1', outFields: 'PREFIX,NAME,TYPE,DAY_ODD,TIME_ODD,DAY_EVEN,TIME_EVEN,L_F_ADD,L_T_ADD,R_F_ADD,R_T_ADD',
      returnGeometry: 'false', resultOffset: String(offset), resultRecordCount: '2000', f: 'json',
    });
    const r = await fetch(`${OAK_LAYER}/query?${q}`);
    const j = await r.json();
    out.push(...(j.features || []));
    if (!j.exceededTransferLimit) break;
  }
  return out;
}

// ---------- render ----------
const CSS = `body{margin:0;font:16px/1.5 -apple-system,BlinkMacSystemFont,"Segoe UI",Roboto,sans-serif;color:#111827;background:#f8fafc}
main{max-width:720px;margin:0 auto;padding:16px}a{color:#0f766e}h1{font-size:24px;line-height:1.25;margin:8px 0}
.brand{font-weight:700;text-decoration:none;color:#111827}.brand span{color:#0f766e}
.cta{display:block;text-align:center;background:#0f766e;color:#fff;text-decoration:none;font-weight:600;padding:14px;border-radius:12px;margin:14px 0}
table{width:100%;border-collapse:collapse;background:#fff;border:1px solid #e5e7eb;border-radius:12px;overflow:hidden;font-size:14px}
th,td{text-align:left;padding:8px 10px;border-bottom:1px solid #e5e7eb;vertical-align:top}th{background:#f1f5f9;font-size:12px;color:#475569}
.next{font-weight:600;color:#b45309}h2{font-size:18px;margin:16px 0 4px}.answer{font-size:17px}.fine{font-size:12px;color:#6b7280}.cols{columns:2;gap:24px}.cols a{display:block;padding:2px 0}`;

function shell({ title, desc, canonical, body, script = '' }) {
  return `<!DOCTYPE html><html lang="en"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${esc(title)}</title><meta name="description" content="${esc(desc)}">
<link rel="canonical" href="${canonical}"><meta name="theme-color" content="#0f766e">
<meta property="og:title" content="${esc(title)}"><meta property="og:description" content="${esc(desc)}">
<meta property="og:url" content="${canonical}"><meta property="og:type" content="website"><meta property="og:site_name" content="curbchecker">
<meta property="og:image" content="${SITE}/og.png"><meta name="twitter:card" content="summary_large_image">
<link rel="icon" href="/icon.svg" type="image/svg+xml"><style>${CSS}</style></head>
<body><main><a class="brand" href="/"><span>●</span> curbchecker</a>${body}
<p class="fine">From city open data (City of Berkeley, Oakland Public Works). Schedules change and holidays are skipped — <b>the posted sign always wins</b>. Not affiliated with either city.</p>
</main>${script}</body></html>`;
}

function streetPage(city, cityName, name, segs) {
  segs.sort((a, b) => a.lo - b.lo || a.side.localeCompare(b.side));
  const url = `${SITE}/streets/${city}/${slug(name)}/`;
  const title = `${name} street sweeping schedule, ${cityName} | curbchecker`;
  const groups = scheduleSummary(segs);
  const top = groups[0];
  const desc = `When is street sweeping on ${name} in ${cityName}? ${cap(top.when)}${groups.length > 1 ? ' on most blocks' : ''}. See every block and side, and set a free reminder.`;
  const answer = summarySentence(name, groups);
  const rows = segs.map((s, i) => `<tr><td>${esc(s.range)}${s.between ? `<br><span class="fine">${esc(s.between)}</span>` : ''}</td><td>${esc(s.side)}</td><td>${esc(s.when)}<br><span class="next" data-i="${i}"></span></td></tr>`).join('');
  const rules = JSON.stringify(segs.map((s) => ({ ...s.rule, startHour: s.startHour, endHour: s.endHour, city })));
  const body = `<h1>Street sweeping on ${esc(name)}, ${cityName}</h1>
<h2>When is street sweeping on ${esc(name)}?</h2>
<p class="answer">${esc(answer)}</p>
<p>Sweeping days for every block of ${esc(name)} are below. Hours are approximate — check the posted sign.</p>
<a class="cta" href="/?a=${encodeURIComponent(`${name}, ${cityName}`)}">📍 Check my exact address &amp; set a reminder</a>
<table><thead><tr><th>Addresses</th><th>Side</th><th>Swept</th></tr></thead><tbody>${rows}</tbody></table>
<p><a href="/today/">Is there sweeping today?</a> · <a href="/streets/${city}/">All ${cityName} streets</a> · <a href="/flyer.html?street=${encodeURIComponent(`${name}, ${cityName}`)}">Print a sign for your building</a> · <a href="/holidays/">Holidays with no sweeping</a></p>`;
  const script = `<script type="module">import{nextSweep,fmtDay}from'/src/schedule.js';const R=${rules};
document.querySelectorAll('.next').forEach(el=>{const s=nextSweep(R[+el.dataset.i]);if(s)el.textContent='Next: '+fmtDay(s.start)+' (approx.)';});</script>`;
  const ld = { '@context': 'https://schema.org', '@type': 'BreadcrumbList', itemListElement: [
    { '@type': 'ListItem', position: 1, name: 'Street sweeping', item: `${SITE}/streets/` },
    { '@type': 'ListItem', position: 2, name: cityName, item: `${SITE}/streets/${city}/` },
    { '@type': 'ListItem', position: 3, name, item: url },
  ] };
  const ldScript = `<script type="application/ld+json">${JSON.stringify(ld).replace(/</g, '\\u003c')}</script>`;
  return { url, html: shell({ title, desc, canonical: url, body, script: ldScript + script }) };
}

const cap = (s) => s.charAt(0).toUpperCase() + s.slice(1);

// Group a street's segments by schedule, biggest first, so each page opens with a plain answer.
export function scheduleSummary(segs) {
  const by = new Map();
  for (const s of segs) {
    if (!by.has(s.when)) by.set(s.when, { when: s.when, ranges: new Set(), sides: new Set() });
    const g = by.get(s.when);
    g.ranges.add(s.lo ? Math.floor(s.lo / 100) : s.range);
    g.sides.add(/^Odd/.test(s.side) ? 'odd' : /^Even/.test(s.side) ? 'even' : 'both');
  }
  return [...by.values()]
    .map((g) => ({ when: g.when, blocks: g.ranges.size, side: g.sides.size === 1 && !g.sides.has('both') ? [...g.sides][0] : '' }))
    .sort((a, b) => b.blocks - a.blocks || a.when.localeCompare(b.when));
}

export function summarySentence(name, groups) {
  const DAYS = { Mon: 'Monday', Tue: 'Tuesday', Wed: 'Wednesday', Thu: 'Thursday', Fri: 'Friday', Sat: 'Saturday', Sun: 'Sunday' };
  const part = (g) => `${g.when.replace(/\b(Mon|Tue|Wed|Thu|Fri|Sat|Sun)\b/g, (d) => DAYS[d])}${g.side ? `, ${g.side} addresses` : ''}`;
  if (groups.length === 1) return `${name} is swept on the ${part(groups[0])}.`;
  const shown = groups.slice(0, 3).map((g) => `the ${part(g)} (${g.blocks} ${g.blocks === 1 ? 'block' : 'blocks'})`);
  const rest = groups.length > 3 ? ' A few other blocks have their own days.' : '';
  return `Sweeping on ${name} depends on the block: ${shown.join('; ')}.${rest} Find your block in the table.`;
}

function cityIndex(city, cityName, names) {
  const url = `${SITE}/streets/${city}/`;
  const body = `<h1>${cityName} street sweeping schedules</h1>
<p>Pick your street to see its sweeping days by block and side.</p>
<a class="cta" href="/">📍 Check where I'm parked</a>
<div class="cols">${names.map((n) => `<a href="/streets/${city}/${slug(n)}/">${esc(n)}</a>`).join('')}</div>`;
  return { url, html: shell({ title: `${cityName} street sweeping schedule by street | curbchecker`, desc: `Street sweeping days for ${names.length} streets in ${cityName}, by block and side of the street. Free reminders.`, canonical: url, body }) };
}

export function holidayPage(holidays = HOLIDAYS_BY_CITY, now = new Date()) {
  const url = `${SITE}/holidays/`;
  const today = now.toISOString().slice(0, 10);
  const fmt = (iso) => new Date(`${iso}T12:00:00`).toLocaleDateString('en-US', { weekday: 'long', month: 'long', day: 'numeric', year: 'numeric' });
  const list = (city) => [...holidays[city]].filter((d) => d >= today).sort().map((d) => `<li>${fmt(d)}</li>`).join('');
  const body = `<h1>Is there street sweeping on holidays in Oakland and Berkeley?</h1>
<p>No street sweeping on these city holidays. On every other scheduled day, sweeping goes ahead.</p>
<a class="cta" href="/">📍 Check my block's next sweeping day</a>
<h2>Oakland</h2><ul>${list('oakland')}</ul>
<p class="fine">From the City of Oakland's street sweeping page.</p>
<h2>Berkeley</h2><ul>${list('berkeley')}</ul>
<p class="fine">From the City of Berkeley's official holiday list. Berkeley doesn't publish a separate sweeping list, so check the posted sign around "reduced service days".</p>`;
  return { url, html: shell({ title: 'Street sweeping holidays, Oakland & Berkeley | curbchecker', desc: 'Is there street sweeping on Christmas, New Year\'s Day and other holidays in Oakland and Berkeley? The no-sweeping days for each city.', canonical: url, body }) };
}

// "Is there street sweeping today?" — one page, computed in the browser so it is right every day.
export function todayData(cities) {
  const out = {};
  for (const { city, streets } of cities) {
    if (!streets.size) continue; // e.g. Oakland fetch failed at build time: leave it out rather than say 0
    out[city] = [...streets.keys()].sort((a, b) => a.localeCompare(b, 'en', { numeric: true })).map((n) => {
      const seen = new Set();
      const r = [];
      for (const s of streets.get(n)) {
        const k = `${s.rule.day}|${s.rule.weeks.join('')}|${s.startHour}`;
        if (seen.has(k)) continue;
        seen.add(k);
        r.push([s.rule.day, s.rule.weeks.join(''), s.startHour < 12 ? 'm' : 'a']);
      }
      return [n, slug(n), r];
    });
  }
  return out;
}

export function todayPage(cities) {
  const url = `${SITE}/today/`;
  const data = JSON.stringify(todayData(cities)).replace(/</g, '\\u003c');
  const body = `<h1>Is there street sweeping today in Oakland and Berkeley?</h1>
<p class="answer" id="headline">Loading today's schedule…</p>
<a class="cta" href="/">📍 Check my exact block</a>
<p><a href="#" id="t0">Today</a> · <a href="#" id="t1">Tomorrow</a></p>
<div id="lists"></div>
<h2>How sweeping days work</h2>
<p>Both cities sweep each block on set days of the month, such as "1st &amp; 3rd Monday" or "2nd Thursday", usually in a morning or afternoon window. Streets below have sweeping on at least one block or side on the day shown, so check your own block and the posted sign.</p>
<p><a href="/holidays/">Holidays with no sweeping</a> · <a href="/streets/">All streets</a></p>`;
  const script = `<script type="module">import{weekOfMonth,holidaysFor}from'/src/schedule.js';
const D=${data},N={oakland:'Oakland',berkeley:'Berkeley'},DN=['Sunday','Monday','Tuesday','Wednesday','Thursday','Friday','Saturday'];
const iso=d=>d.getFullYear()+'-'+String(d.getMonth()+1).padStart(2,'0')+'-'+String(d.getDate()).padStart(2,'0');
function show(off){const d=new Date();d.setDate(d.getDate()+off);const w=weekOfMonth(d),label=off?'tomorrow':'today',date=d.toLocaleDateString('en-US',{weekday:'long',month:'long',day:'numeric'});
let total=0,html='';for(const c of Object.keys(D)){const hol=holidaysFor(c).has(iso(d));const hits=hol?[]:D[c].filter(([,,r])=>r.some(([day,wk])=>day===d.getDay()&&wk.includes(String(w))));total+=hits.length;
html+='<h2>'+N[c]+(hol?': no sweeping ('+'city holiday)':': '+hits.length+' streets')+'</h2>'+(hits.length?'<div class="cols">'+hits.map(([n,s,r])=>{const t=r.filter(([day,wk])=>day===d.getDay()&&wk.includes(String(w))).map(x=>x[2]==='m'?'AM':'PM');return'<a href="/streets/'+c+'/'+s+'/">'+n+' <span class="fine">'+[...new Set(t)].join('/')+'</span></a>'}).join('')+'</div>':'')}
document.getElementById('headline').textContent=total?'Yes. '+date+' is the '+['','1st','2nd','3rd','4th','5th'][w]+' '+DN[d.getDay()]+' of the month, and '+total+' streets have sweeping '+label+'. Find yours below.':'No scheduled street sweeping '+label+' ('+date+') in Oakland or Berkeley.';
document.getElementById('lists').innerHTML=html;}
document.getElementById('t0').onclick=e=>{e.preventDefault();show(0)};document.getElementById('t1').onclick=e=>{e.preventDefault();show(1)};show(0);</script>`;
  return { url, html: shell({ title: 'Is there street sweeping today? Oakland & Berkeley | curbchecker', desc: 'Is street sweeping happening today in Oakland or Berkeley? See every street swept today and tomorrow, and check your block for free.', canonical: url, body, script }) };
}

export function writeSite(outDir, cities) {
  const urls = [`${SITE}/`];
  const write = (rel, html) => { const p = path.join(outDir, rel); fs.mkdirSync(path.dirname(p), { recursive: true }); fs.writeFileSync(p, html); };
  const hub = [];
  for (const { city, cityName, streets } of cities) {
    if (!streets.size) continue;
    const names = [...streets.keys()].sort((a, b) => a.localeCompare(b, 'en', { numeric: true }));
    for (const n of names) {
      const p = streetPage(city, cityName, n, streets.get(n));
      write(`streets/${city}/${slug(n)}/index.html`, p.html);
      urls.push(p.url);
    }
    const idx = cityIndex(city, cityName, names);
    write(`streets/${city}/index.html`, idx.html);
    urls.push(idx.url);
    hub.push(`<li><a href="/streets/${city}/">${cityName}</a> (${names.length} streets)</li>`);
  }
  const hol = holidayPage();
  write('holidays/index.html', hol.html);
  urls.push(hol.url);
  const tod = todayPage(cities);
  write('today/index.html', tod.html);
  urls.push(tod.url);
  write('streets/index.html', shell({ title: 'Street sweeping schedules — Oakland & Berkeley | curbchecker', desc: 'Street sweeping schedules by street for Oakland and Berkeley.', canonical: `${SITE}/streets/`, body: `<h1>Street sweeping schedules</h1><ul>${hub.join('')}</ul>` }));
  urls.push(`${SITE}/streets/`, `${SITE}/widget.html`);
  const today = new Date().toISOString().slice(0, 10);
  write('sitemap.xml', `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${urls.map((u) => `<url><loc>${u}</loc><lastmod>${today}</lastmod></url>`).join('\n')}\n</urlset>\n`);
  write('robots.txt', `User-agent: *\nAllow: /\nDisallow: /stats.html\nSitemap: ${SITE}/sitemap.xml\n`);
  return urls.length;
}

// ---------- main ----------
if (import.meta.url === `file://${process.argv[1]}`) {
  const outDir = process.argv[2] || '_site';
  const berkeley = berkeleyStreets(JSON.parse(fs.readFileSync('data/berkeley.json', 'utf8')).rows);
  let oakland = new Map();
  try { oakland = oaklandStreets(await fetchOakland()); } catch (e) { console.warn('Oakland fetch failed:', e.message); }
  const n = writeSite(outDir, [
    { city: 'oakland', cityName: 'Oakland', streets: oakland },
    { city: 'berkeley', cityName: 'Berkeley', streets: berkeley },
  ]);
  console.log(`pages: ${n} (Oakland streets ${oakland.size}, Berkeley streets ${berkeley.size})`);
}
