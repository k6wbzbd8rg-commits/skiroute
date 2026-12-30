'use strict';
/* Öffnungsstatus von Liften und Pisten. Quelle: LiftRadar (liftradar.eu, CC BY 4.0), etwa dreimal täglich aus den Meldungen der Skigebiete.
   Die Zuordnung zu den OpenStreetMap-Daten läuft über Pistennummer, Schwierigkeit und Name. Was sich nicht eindeutig zuordnen lässt, bleibt „unbekannt“. */
const Status = (() => {
  const BASE = 'https://liftradar.eu/', HOUR = 3600000, MAX_AGE = 30 * HOUR;
  const SITES = { // Seite des Skigebiets zum Nachprüfen
    skiwelt: 'https://www.skiwelt.at/', kitzbuehel: 'https://www.kitzski.at/', 'ischgl-silvretta-arena': 'https://www.ischgl.com/', mayrhofen: 'https://www.mayrhofner-bergbahnen.com/', 'zillertal-arena': 'https://www.zillertalarena.com/',
    'skicircus-saalbach': 'https://www.saalbach.com/', soelden: 'https://www.soelden.com/', 'serfaus-fiss-ladis': 'https://www.serfaus-fiss-ladis.at/',
  };
  const ROMAN = { i: '1', ii: '2', iii: '3', iv: '4', v: '5' };
  const DROP = /^(gondelbahn|sesselbahn|schlepplift|tellerschlepplift|bahn|lift|abfahrt|abfahrten|talabfahrt|piste|skiroute|sektion|sb|eub|er|cld|bj|\d+(er|sb|eub|sk|cld)|\d{4})$/;
  const plain = (s) => String(s || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/ß/g, 'ss');
  function key(name) { // Name ohne Bauart: „8er Gondelbahn Brandstadl II“ → brandstadl, Nummer 2
    let num = ''; const w = [];
    plain(name).replace(/^[a-z]\d{1,2}\s+/, '').split(/[^a-z0-9]+/).filter(Boolean).forEach((x, i) => {
      if (DROP.test(x)) return;
      if (ROMAN[x] && i) num = ROMAN[x]; else if (/^\d$/.test(x)) num = x; else w.push(x.replace(/(.{3,})(bahn|lift)$/, '$1'));
    });
    return { num, s: w.join('') };
  }
  function dist(a, b) { let p = Array.from({ length: b.length + 1 }, (_, i) => i); for (let i = 1; i <= a.length; i++) { const c = [i]; for (let j = 1; j <= b.length; j++) c[j] = Math.min(p[j] + 1, c[j - 1] + 1, p[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1)); p = c; } return p[b.length]; }
  function same(a, b) { // 0 = passt nicht, sonst Güte
    if (!a.s || !b.s || (a.num && b.num && a.num !== b.num)) return 0;
    const n = a.num === b.num ? 0.5 : 0;
    if (a.s === b.s) return 2 + n;
    return Math.min(a.s.length, b.s.length) >= 8 && dist(a.s, b.s) <= 2 ? 1 + n : 0;
  }
  const norm = (s) => (s === 'open' ? 'open' : s === 'closed' || s === 'preparation' ? 'closed' : null);
  const agree = (l) => { const s = new Set(l.map((x) => norm(x.status))); return s.size === 1 ? [...s][0] : null; };
  function best(k, list) { let top = 0, out = []; for (const x of list) { const q = same(k, x.k); if (q > top) { top = q; out = [x]; } else if (q && q === top) out.push(x); } return { q: top, out }; }
  const REF = /^\d{1,3}[a-z]?$/;
  const refsOf = (s) => plain(s).split(/[;,+\/\s]+/).map((x) => x.replace(/^0+(?=\d)/, '')).filter((x) => REF.test(x));
  const LEAD = /^(?:(?:skiroute|piste|nr\.?)\s+)*(\d{1,3}[a-z]?)(?=\s|$)[\s•–-]*/; // Nummer am Anfang des Namens: „18 Sportabfahrt“, „50 • Blatten“, „34“
  const split = (name, ref) => { const p = plain(name), m = LEAD.exec(p), own = ref && ref !== '0' ? refsOf(ref) : []; return { refs: own.length ? own : m ? refsOf(m[1]) : [], k: key(m ? p.slice(m[0].length) : p) }; };
  const liftKeys = (name) => { // „P1 • Zermatt - Furi (Matterhorn-Express)“ → auch ohne Kürzel und mit dem Namen in Klammern
    const p = String(name || '').replace(/^\S{1,3}\s*•\s*/, ''), m = /^(.*?)\s*\((.+)\)\s*$/.exec(p); return (m ? [p, m[1], m[2]] : [p]).map(key).filter((k) => k.s);
  };
  const DIFF = { novice: 'easy', easy: 'easy', intermediate: 'intermediate', advanced: 'difficult', expert: 'difficult', freeride: 'ski_route', extreme: 'ski_route' };

  const fits = (x, o) => x.map_top_m == null || x.map_bottom_m == null || !o.alts?.length || (Math.max(...o.alts) <= x.map_top_m + 150 && Math.min(...o.alts) >= x.map_bottom_m - 150);
  const gap = (x, o) => (x.map_top_m == null || x.map_bottom_m == null || !o.alts?.length ? 0 : Math.abs(Math.max(...o.alts) - x.map_top_m) + Math.abs(Math.min(...o.alts) - x.map_bottom_m));
  /* resorts: Inhalte der details-Dateien; pistes und lifts im Format der App */
  function match(resorts, pistes, lifts) {
    const R = resorts.map((d) => ({
      lifts: (d.lifts || []).flatMap((x) => liftKeys(x.name).map((k) => ({ ...x, k }))),
      slopes: (d.slopes || []).map((x) => ({ ...x, ...split(x.name, x.ref) })),
    }));
    const lift = new Map(), run = new Map(), home = [];
    for (const l of lifts) {
      const k = key(l.name); let b = null, ri = -1;
      R.forEach((r, i) => { const x = best(k, r.lifts.filter((y) => fits(y, l))); if (x.q && (!b || x.q > b.q || (x.q === b.q && gap(x.out[0], l) + 60 < gap(b.out[0], l)))) { b = x; ri = i; } });
      const big = !/carpet|rope|drag|platter|t-bar|j-bar/.test(l.type || '');
      if (!b) { if (big) for (const p of [l.ll[0], l.ll[l.ll.length - 1]]) home.push([p, -1]); continue; }
      const s = agree(b.out); if (s) lift.set(l.id, s);
      if (b.q >= 2) for (const p of [l.ll[0], l.ll[l.ll.length - 1]]) home.push([p, ri]);
    }
    if (!lift.size || !home.length) return { lift, run, hit: 0 };
    const cos = Math.cos(home[0][0][1] * Math.PI / 180);
    for (const r of pistes) {
      const c = r.ll[r.ll.length >> 1], near = home.map(([p, i]) => [Math.hypot((p[0] - c[0]) * cos, p[1] - c[1]), i]).sort((a, b) => a[0] - b[0]).slice(0, 3);
      if (near[0][0] > 0.04) continue; // weiter als gut 4 km vom nächsten bekannten Lift
      const { refs, k } = split(r.name, r.ref), got = [];
      const n = {}; near.forEach(([, i], j) => (n[i] = (n[i] || 0) + 1 + (j ? 0 : 0.5)));
      const ri = +Object.keys(n).sort((a, b) => n[b] - n[a])[0]; if (ri < 0) continue; // gehört zu einem Gebiet ohne Meldung
      const hits = (i) => (R[i]?.slopes || []).filter((x) => fits(x, r) && (refs.some((f) => x.refs.includes(f)) || same(k, x.k)));
      const by = [...new Set(home.filter(([p, i]) => i >= 0 && Math.hypot((p[0] - c[0]) * cos, p[1] - c[1]) < 0.03).map((h) => h[1]))]; // Nachbargebiete: die Höhe entscheidet
      const g = (i) => Math.min(Infinity, ...hits(i).map((x) => (x.map_top_m == null ? 200 : gap(x, r)))), alt = by.sort((a, b) => g(a) - g(b))[0];
      const S = R[alt >= 0 && g(alt) + 100 < g(ri) ? alt : ri]?.slopes.filter((x) => fits(x, r)); if (!S) continue;
      for (const f of refs) {
        let l = S.filter((x) => x.refs.includes(f)); if (!l.length) { got.push(null); continue; }
        const b = best(k, l); if (b.q >= 2) l = b.out; // gleicher Name geht vor
        const d = l.filter((x) => x.difficulty === DIFF[r.osm]); if (d.length) l = d;
        got.push(agree(l));
      }
      if (!refs.length && k.s) { let l = best(k, S).out; const d = l.filter((x) => x.difficulty === DIFF[r.osm]); if (d.length) l = d; if (l.length) got.push(agree(l)); }
      const nm = k.s && best(k, S); if (nm && nm.q >= 2 && agree(nm.out) === 'closed') got.push('closed');
      // widersprüchliche Teilstücke bleiben „unbekannt“
      if (got.length && got[0] && got.every((x) => x === got[0])) run.set(r.id, got[0]);
    }
    return { lift, run, hit: lift.size, home };
  }

  let index = null; const files = {};
  /* Letzter Stand bleibt auf dem Gerät: Morgens im Tal geladen, am Parkplatz ohne Netz noch da. Wie alt er sein darf, prüfen current und usable. */
  const KEEP = 'sr-status', keep = (f) => (typeof caches === 'undefined' ? Promise.resolve(null) : caches.open(KEEP).then(f).catch(() => null));
  const get = (u) => {
    const c = new AbortController(), tm = setTimeout(() => c.abort(), 9000), url = new URL(u, BASE).href;
    return fetch(url, { signal: c.signal }).then(async (r) => { if (!r.ok) return null; const copy = r.clone(), d = await r.json(); keep((k) => k.put(url, copy)); return d; }).catch(() => null).finally(() => clearTimeout(tm))
      .then((d) => d || keep((k) => k.match(url)).then((r) => (r ? r.json().then((x) => { again.add(u); return x; }) : null)));
  };
  const again = new Set(); // aus dem Speicher: beim nächsten Mal wieder im Netz nachsehen
  const cached = (u) => { const f = files[u]; if (f && Date.now() - f.t < HOUR) return f.p; const p = get(u); files[u] = { t: Date.now(), p }; p.then((d) => { if (!d || again.delete(u)) delete files[u]; }); return p; };
  /* Gilt eine Meldung noch? Ab 10 Uhr (Alpenzeit) muss sie von heute sein, davor zählt auch die letzte von gestern. LiftRadar liest gegen 8:20, 9:40 und 13:40 Uhr. */
  const wall = (ms) => { const p = Object.fromEntries(new Intl.DateTimeFormat('en-GB', { timeZone: 'Europe/Berlin', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', hourCycle: 'h23' }).formatToParts(ms).map((x) => [x.type, x.value])); return { day: `${p.year}-${p.month}-${p.day}`, h: +p.hour }; };
  function current(iso, now = Date.now()) { const ms = Date.parse(iso); if (!Number.isFinite(ms) || now - ms > 24 * HOUR) return false; const n = wall(now); return wall(ms).day === n.day || n.h < 10; }
  /* d ohne updated_at: die Quelle nennt keine Uhrzeit, dann zählt der Abruf */
  const usable = (d) => !!d && current(d.fetched_at) && !(d.updated_at && !(Date.now() - Date.parse(d.updated_at) < MAX_AGE));
  const distKm = (r, c) => Math.hypot((r.location.lon - c[0]) * Math.cos(c[1] * Math.PI / 180), r.location.lat - c[1]) * 111;
  const hasDetails = (r) => { try { return !!r.details && new URL(r.details, BASE).origin === new URL(BASE).origin; } catch { return false; } };
  /* Nächstes Skigebiet: {r: Eintrag mit Summen und Schnee, d: einzelne Lifte und Pisten oder null, ok: Summen sind von heute}; null = kein Gebiet in der Nähe gemeldet */
  async function area(c, main) {
    index = await cached('json/index.json');
    const r = (index?.resorts || []).filter((x) => x.location).map((x) => ({ x, d: distKm(x, c) })).filter((x) => x.d < 12 || x.x.id === main).sort((a, b) => (b.x.id === main) - (a.x.id === main) || a.d - b.d)[0]?.x; if (!r) return null;
    const d = hasDetails(r) ? await cached(r.details) : null;
    return { r, d: usable(d) && (d.lifts?.length || d.slopes?.length) ? d : null, ok: current(r.checked_at) && !(d && !usable(d)) }; // veraltete Einzelmeldungen: auch die Summen sind alt
  }
  /* Liefert {lift, run, at, sites, off} oder null; off = fast alles geschlossen (Saisonpause), wenn es für die Gegend keine brauchbare Meldung gibt */
  async function load(c, pistes, lifts) {
    index = await cached('json/index.json'); if (!index?.resorts) return null;
    const near = index.resorts.filter((r) => r.location && hasDetails(r)).map((r) => ({ r, d: distKm(r, c) })).filter((x) => x.d < 16).sort((a, b) => a.d - b.d).slice(0, 4);
    const got = (await Promise.all(near.map(async ({ r }) => { const d = await cached(r.details); return d?.lifts?.length && usable(d) ? { r, d } : null; }))).filter(Boolean);
    if (!got.length) return null;
    const m = match(got.map((x) => x.d), pistes, lifts); if (m.hit < Math.min(3, got.reduce((n, x) => n + x.d.lifts.length, 0))) return null; // kleine Gebiete haben oft nur ein oder zwei Lifte
    const h = m.home.map(([p, i]) => [Math.hypot((p[0] - c[0]) * Math.cos(c[1] * Math.PI / 180), p[1] - c[1]) * 111, i]).sort((a, b) => a[0] - b[0])[0], main = h && h[1] >= 0 && h[0] < 3 ? got[h[1]].r.id : null;
    const open = [...m.lift.values()].filter((x) => x === 'open').length;
    return { main, lift: m.lift, run: m.run, off: open < m.lift.size * 0.15, at: Math.min(...got.map((x) => Date.parse(x.d.updated_at || x.d.fetched_at))), sites: got.map(({ r }) => ({ name: r.name, url: SITES[r.id] || null })) };
  }
  return { load, match, area, current, wall };
})();
if (typeof module !== 'undefined') module.exports = Status;
