import {
  parseOaklandDay, parseBerkeleyDay, nextSweep, verdict, describeRule, fmtTime, fmtDay,
  berkeleyNearby, BERKELEY_HOURS, buildICS, normStreet,
} from './schedule.js';

const CFG = window.CURBCHECK_CONFIG;
const $ = (id) => document.getElementById(id);
const HOME_KEY = 'curbcheck.home';

// ---------- free, no-signup analytics (Abacus counters; see stats.html) ----------
// Counts totals per event and per ISO week, plus weekly-unique devices
// (one hit per device per week, tracked with a local flag — no IDs leave the phone).
const NS = CFG.COUNTER_NS;
function isoWeek(d = new Date()) {
  const t = new Date(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()));
  const day = t.getUTCDay() || 7;
  t.setUTCDate(t.getUTCDate() + 4 - day);
  const y = new Date(Date.UTC(t.getUTCFullYear(), 0, 1));
  return `${t.getUTCFullYear()}w${String(Math.ceil(((t - y) / 864e5 + 1) / 7)).padStart(2, '0')}`;
}
function hit(key) {
  if (!CFG.COUNTER_URL || !NS) return;
  try { fetch(`${CFG.COUNTER_URL}/hit/${NS}/${key}`, { mode: 'cors', keepalive: true }).catch(() => {}); } catch (_) { /* ignore */ }
}
function onceThisWeek(flag, key) {
  const wk = isoWeek();
  try {
    if (localStorage.getItem(`curbcheck.${flag}`) === wk) return;
    localStorage.setItem(`curbcheck.${flag}`, wk);
  } catch (_) { return; }
  hit(`${key}-${wk}`);
}
function track(event) {
  hit(`${event}-total`);
  hit(`${event}-${isoWeek()}`);
  if (event === 'open') onceThisWeek('seenWeek', 'wau');
  if (event === 'open' && store.get(HOME_KEY)) onceThisWeek('homeWeek', 'wau-home');
}

// ---------- storage (wrapped: may throw in private modes) ----------
const store = {
  get(k) { try { return JSON.parse(localStorage.getItem(k)); } catch (_) { return null; } },
  set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch (_) { /* ignore */ } },
  del(k) { try { localStorage.removeItem(k); } catch (_) { /* ignore */ } },
};

// ---------- map ----------
const map = L.map('map', { zoomControl: false }).setView([37.83, -122.27], 12);
L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
  maxZoom: 19, attribution: '© OpenStreetMap',
}).addTo(map);
let layer = L.layerGroup().addTo(map);

// ---------- geocoding ----------
async function geocode(q) {
  const u = `${CFG.GEOCODER}/search?format=jsonv2&addressdetails=1&limit=1&viewbox=-122.37,37.90,-122.11,37.70&bounded=1&q=${encodeURIComponent(q)}`;
  const r = await (await fetch(u)).json();
  if (!r.length) throw new Error('Address not found in Oakland/Berkeley.');
  return toPlace(r[0]);
}
async function reverse(lat, lon) {
  const u = `${CFG.GEOCODER}/reverse?format=jsonv2&addressdetails=1&zoom=18&lat=${lat}&lon=${lon}`;
  return toPlace(await (await fetch(u)).json());
}
function toPlace(r) {
  const a = r.address || {};
  return {
    lat: +r.lat, lon: +r.lon,
    number: a.house_number ? parseInt(a.house_number, 10) : null,
    street: a.road || '',
    city: (a.city || a.town || a.village || '').toLowerCase(),
    label: [a.house_number, a.road].filter(Boolean).join(' ') + (a.city ? `, ${a.city}` : ''),
  };
}

// ---------- data sources ----------
// Oakland time codes: M# = morning slot, A# = afternoon slot (assumed windows; sign wins).
function oaklandHours(code) {
  const c = String(code || '').toUpperCase();
  if (c.startsWith('A')) return [12, 15];
  if (c.startsWith('N')) return [0, 6];
  return [8, 11];
}

async function oaklandSides(place) {
  const q = new URLSearchParams({
    geometry: `${place.lon},${place.lat}`, geometryType: 'esriGeometryPoint', inSR: '4326',
    spatialRel: 'esriSpatialRelIntersects', distance: '45', units: 'esriSRUnit_Meter',
    outFields: 'NAME,TYPE,ROUTE,DAY_ODD,TIME_ODD,DAY_EVEN,TIME_EVEN',
    returnGeometry: 'true', outSR: '4326', f: 'json',
  });
  const res = await (await fetch(`${CFG.OAKLAND_LAYER}/query?${q}`)).json();
  const feats = res.features || [];
  if (!feats.length) return { sides: [], geoms: [] };
  const want = normStreet(place.street);
  const named = feats.filter((f) => normStreet(f.attributes.NAME) === want || want.startsWith(normStreet(f.attributes.NAME)));
  const f = (named.length ? named : feats)[0];
  const a = f.attributes;
  const mk = (parity, day, time) => {
    const p = parseOaklandDay(day);
    if (!p) return null;
    const [s, e] = oaklandHours(time);
    return { label: `${parity} addresses`, parity, rule: { ...p, startHour: s, endHour: e, city: 'oakland' }, hoursAssumed: true };
  };
  const sides = [mk('Odd', a.DAY_ODD, a.TIME_ODD), mk('Even', a.DAY_EVEN, a.TIME_EVEN)].filter(Boolean);
  return { sides, geoms: [f.geometry], street: `${a.NAME} ${a.TYPE || ''}`.trim() };
}

let berkeleyRows = null;
async function berkeleySides(place) {
  if (!berkeleyRows) {
    try { berkeleyRows = (await (await fetch(CFG.BERKELEY_DATA)).json()).rows; }
    catch (_) { berkeleyRows = []; }
  }
  if (!place.street) return { sides: [] };
  const n = place.number ?? 0;
  let rows = place.number ? berkeleyNearby(berkeleyRows, place.street, n) : [];
  if (!rows.length) rows = berkeleyRows.filter((r) => normStreet(r.street) === normStreet(place.street)).slice(0, 2);
  const sides = rows.slice(0, 2).map((r) => {
    const p = parseBerkeleyDay(r.week, r.day);
    const [s, e] = BERKELEY_HOURS[r.ampm] || [8, 12];
    return {
      label: `${r.from % 2 ? 'Odd' : 'Even'} side (${r.from}–${r.to})`,
      parity: r.from % 2 ? 'Odd' : 'Even',
      rule: p && { ...p, startHour: s, endHour: e, city: 'berkeley' }, hoursAssumed: true, between: r.between,
    };
  }).filter((x) => x.rule);
  return { sides, street: place.street };
}

// ---------- render ----------
function sideHTML(side, now) {
  const sw = nextSweep(side.rule, now);
  const v = verdict(sw, now);
  return { v, html: `<div class="side"><h3>${side.label}</h3>
    <p><span class="verdict-inline ${v.status}">${v.headline}</span></p>
    <p>Swept ${describeRule(side.rule)}${side.hoursAssumed ? ' · hours approximate' : ''}</p></div>` };
}

async function check(place, source) {
  const out = $('result');
  out.classList.remove('hidden');
  out.innerHTML = '<p class="where">Checking…</p>';
  layer.clearLayers();
  map.setView([place.lat, place.lon], 17);
  L.circleMarker([place.lat, place.lon], { radius: 7, color: '#0f766e' }).addTo(layer);

  let data = { sides: [] };
  try {
    if (place.city.includes('berkeley')) data = await berkeleySides(place);
    else if (place.city.includes('oakland')) data = await oaklandSides(place);
  } catch (e) {
    out.innerHTML = `<p class="verdict unknown">Couldn't reach city data</p><p class="where">${e.message}</p>`;
    return;
  }
  (data.geoms || []).forEach((g) => g?.paths && L.polyline(g.paths.map((p) => p.map(([x, y]) => [y, x])), { color: '#0f766e', weight: 6 }).addTo(layer));
  track(`check-${source}`);

  const saved = store.get(HOME_KEY);
  const isHome = !!saved && saved.place.lat === place.lat && saved.place.lon === place.lon;
  const covered = place.city.includes('berkeley') || place.city.includes('oakland');
  if (!covered) {
    out.innerHTML = `<p class="verdict unknown">Not covered yet</p><p class="where">${place.label || 'This spot'} — curbchecker covers Oakland and Berkeley for now.</p>`;
    return;
  }
  if (!data.sides.length) {
    out.innerHTML = `<p class="verdict unknown">No scheduled sweeping found here</p>
      <p class="where">${place.label}</p><p class="note">Some blocks aren't in the city data. Check the posted sign.</p>`;
    return;
  }
  const now = new Date();
  // If we know the house number, put that side first.
  const sides = [...data.sides].sort((a, b) =>
    place.number == null ? 0 : (a.parity === (place.number % 2 ? 'Odd' : 'Even') ? -1 : 1));
  const rendered = sides.map((s) => sideHTML(s, now));
  const top = rendered[0].v;
  const knowSide = place.number != null;
  out.innerHTML = `
    <p class="verdict ${top.status}">${knowSide ? top.headline : 'Depends which side you’re on'}</p>
    <p class="where">${place.label || data.street}</p>
    ${rendered.map((r) => r.html).join('')}
    ${isHome ? '' : `<button id="save-home" class="primary save">⭐ Save as my street</button>
    <p class="note">Next time you open curbchecker, your street's answer shows up first. Saved only on this phone.</p>`}
    <div class="actions">
      <button id="add-cal">📅 Remind me</button>
      <button id="share">🔗 Share</button>
    </div>
    <p class="note">Reminders go into your phone's calendar (alerts 12h and 1h before). Hours are approximate — the posted sign wins.</p>`;
  if ($('save-home')) $('save-home').onclick = () => {
    store.set(HOME_KEY, { place, savedAt: Date.now() });
    track('save-home');
    onceThisWeek('homeWeek', 'wau-home'); // count this week, not only from the next visit
    renderHome(true);
    $('save-home').textContent = '✓ Saved — it will show first next time';
    $('save-home').disabled = true;
    const note = $('save-home').nextElementSibling;
    if (note) {
      note.innerHTML = 'Neighbors and roommates park here too. <a href="#" id="share-nudge">Send them this block →</a>';
      $('share-nudge').onclick = (e) => { e.preventDefault(); track('share-nudge'); $('share').click(); };
    }
  };
  $('share').onclick = async () => {
    const url = `${location.origin}/?a=${encodeURIComponent(place.label || data.street)}&src=share`;
    try {
      if (navigator.share) await navigator.share({ title: 'curbchecker', text: 'Street sweeping for this block:', url });
      else { await navigator.clipboard.writeText(url); $('share').textContent = '✓ Link copied'; }
      track('share');
    } catch (_) { /* cancelled */ }
  };
  $('add-cal').onclick = () => {
    const s = sides[0];
    const sw = nextSweep(s.rule, now);
    if (!sw) return;
    const ics = buildICS({
      title: `Move car — street sweeping (${place.label || data.street})`,
      rule: s.rule, startHour: s.rule.startHour, endHour: s.rule.endHour,
      location: place.label || data.street, firstDate: sw.start,
    });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([ics], { type: 'text/calendar' }));
    a.download = 'street-sweeping.ics';
    a.click();
    track('add-reminder');
  };
}

async function renderHome(justSaved = false) {
  const h = store.get(HOME_KEY);
  const card = $('home-card');
  if (!h) { card.classList.add('hidden'); return; }
  card.classList.remove('hidden');
  card.innerHTML = `<p class="where">⭐ My street<span class="pill">${esc(h.place.label)}</span></p>
    <p class="where">${justSaved ? 'Saved' : 'Answer shown below'} · <a href="#" id="forget">forget</a></p>`;
  card.onclick = (e) => { if (e.target.id === 'forget') { e.preventDefault(); store.del(HOME_KEY); renderHome(); return; } check(h.place, 'home'); };
}
function esc(s) { return String(s ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c])); }

// ---------- wiring ----------
$('locate').onclick = () => {
  if (!navigator.geolocation) return alert('Location not available — type an address instead.');
  $('locate').textContent = 'Finding you…';
  navigator.geolocation.getCurrentPosition(async (pos) => {
    $('locate').textContent = '📍 Check where I am';
    try { await check(await reverse(pos.coords.latitude, pos.coords.longitude), 'gps'); }
    catch (e) { alert(e.message); }
  }, () => { $('locate').textContent = '📍 Check where I am'; alert('Location permission denied — type an address instead.'); },
  { enableHighAccuracy: true, timeout: 10000 });
};
$('addr-form').onsubmit = async (e) => {
  e.preventDefault();
  const q = $('addr').value.trim();
  if (!q) return;
  try { await check(await geocode(q), 'address'); } catch (err) {
    $('result').classList.remove('hidden');
    $('result').innerHTML = `<p class="verdict unknown">${err.message}</p>`;
  }
};
renderHome();
track('open');
// Returning with a saved street: show its answer right away (unless a shared link asks for another address).
try {
  const h = store.get(HOME_KEY);
  if (h && !new URLSearchParams(location.search).get('a')) check(h.place, 'home');
} catch (_) { /* ignore */ }
// Channel attribution: links we share carry ?src=<channel> (e.g. email-nbhd, newsletter-d1).
try {
  const src = (new URLSearchParams(location.search).get('src') || '').toLowerCase().replace(/[^a-z0-9-]/g, '').slice(0, 40);
  if (src) { hit(`src-${src}-total`); hit(`src-${src}-${isoWeek()}`); }
} catch (_) { /* ignore */ }
// Deep link: /?a=<address> opens straight to that block's answer (shareable).
try {
  const a = new URLSearchParams(location.search).get('a');
  if (a) { $('addr').value = a; $('addr-form').requestSubmit(); }
} catch (_) { /* ignore */ }
if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js').catch(() => {});

// exported for debugging in console
window.curbchecker = { check, fmtTime, fmtDay };
