'use strict';
/* Öffnungsstatus von Liften und Pisten. Quelle: LiftRadar (liftradar.eu, CC BY 4.0), dreimal täglich aus den Meldungen der Skigebiete.
   Die Zuordnung zu den OpenStreetMap-Daten läuft über Pistennummer, Schwierigkeit und Name. Was sich nicht eindeutig zuordnen lässt, bleibt „unbekannt“. */
const Status = (() => {
  const BASE = 'https://liftradar.eu/', MAX_AGE = 30 * 3600000;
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
  const refsOf = (s) => plain(s).split(/[;,\/\s]+/).filter((x) => REF.test(x));
  const DIFF = { novice: 'easy', easy: 'easy', intermediate: 'intermediate', advanced: 'difficult', expert: 'difficult', freeride: 'ski_route', extreme: 'ski_route' };

  /* resorts: Inhalte der details-Dateien; pistes und lifts im Format der App */
  function match(resorts, pistes, lifts) {
    const R = resorts.map((d) => ({
      lifts: (d.lifts || []).map((x) => ({ ...x, k: key(x.name) })),
      slopes: (d.slopes || []).map((x) => { const m = /^(\d{1,3}[a-z]?)(\s+-)?(\s|$)/.exec(plain(x.name)); return { ...x, refs: x.ref && x.ref !== '0' ? refsOf(x.ref) : m ? [m[1]] : [], k: key(plain(x.name).replace(/^\d{1,3}[a-z]?\s+/, '')) }; }),
    }));
    const lift = new Map(), run = new Map(), home = [];
    for (const l of lifts) {
      const k = key(l.name); let b = null, ri = -1;
      R.forEach((r, i) => { const x = best(k, r.lifts); if (x.q && (!b || x.q > b.q)) { b = x; ri = i; } });
      const big = !/carpet|rope|drag|platter|t-bar|j-bar/.test(l.type || '');
      if (!b) { if (big) for (const p of [l.ll[0], l.ll[l.ll.length - 1]]) home.push([p, -1]); continue; }
      const s = agree(b.out); if (s) lift.set(l.id, s);
      if (b.q >= 2) for (const p of [l.ll[0], l.ll[l.ll.length - 1]]) home.push([p, ri]);
    }
    if (!lift.size) return { lift, run, hit: 0 };
    const cos = Math.cos(home[0][0][1] * Math.PI / 180);
    for (const r of pistes) {
      const c = r.ll[r.ll.length >> 1], near = home.map(([p, i]) => [Math.hypot((p[0] - c[0]) * cos, p[1] - c[1]), i]).sort((a, b) => a[0] - b[0]).slice(0, 3);
      if (near[0][0] > 0.04) continue; // weiter als gut 4 km vom nächsten bekannten Lift
      const n = {}; near.forEach(([, i], j) => (n[i] = (n[i] || 0) + 1 + (j ? 0 : 0.5))); const S = R[Object.keys(n).sort((a, b) => n[b] - n[a])[0]]?.slopes; if (!S) continue; // gehört zu einem Gebiet ohne Meldung
      const k = key(plain(r.name).replace(/^(skiroute )?\d{1,3}[a-z]?\s+(- )?/, '')), refs = refsOf(r.ref), got = [];
      for (const f of refs) {
        let l = S.filter((x) => x.refs.includes(f)); if (!l.length) continue;
        const b = best(k, l); if (b.q >= 2) l = b.out; // gleicher Name geht vor
        const d = l.filter((x) => x.difficulty === DIFF[r.osm]); if (d.length) l = d;
        got.push(agree(l));
      }
      if (!refs.length && k.s) { let l = best(k, S).out; const d = l.filter((x) => x.difficulty === DIFF[r.osm]); if (d.length) l = d; if (l.length) got.push(agree(l)); }
      if (got.length) { const s = got.includes('open') ? 'open' : got.every((x) => x === 'closed') ? 'closed' : null; if (s) run.set(r.id, s); }
    }
    return { lift, run, hit: lift.size };
  }

  let index = null; const files = {};
  const get = (u) => { const c = new AbortController(), tm = setTimeout(() => c.abort(), 9000); return fetch(new URL(u, BASE), { signal: c.signal }).then((r) => (r.ok ? r.json() : null)).catch(() => null).finally(() => clearTimeout(tm)); };
  const cached = (u) => { const f = files[u]; if (f && Date.now() - f.t < 1800000) return f.p; const p = get(u); files[u] = { t: Date.now(), p }; p.then((d) => { if (!d) delete files[u]; }); return p; };
  /* Liefert {lift, run, at, sites, off} oder null; off = fast alles geschlossen (Saisonpause), wenn es für die Gegend keine brauchbare Meldung gibt */
  async function load(c, pistes, lifts) {
    index = await cached('json/index.json'); if (!index?.resorts) return null;
    const cos = Math.cos(c[1] * Math.PI / 180);
    const near = index.resorts.filter((r) => r.details && r.location && new URL(r.details, BASE).origin === 'https://liftradar.eu').map((r) => ({ r, d: Math.hypot((r.location.lon - c[0]) * cos, r.location.lat - c[1]) * 111 })).filter((x) => x.d < 16).sort((a, b) => a.d - b.d).slice(0, 4);
    const got = (await Promise.all(near.map(async ({ r }) => { const d = await cached(r.details); return d?.lifts?.length && Date.now() - Date.parse(d.updated_at || d.fetched_at) < MAX_AGE ? { r, d } : null; }))).filter(Boolean);
    if (!got.length) return null;
    const m = match(got.map((x) => x.d), pistes, lifts); if (m.hit < 3) return null;
    const open = [...m.lift.values()].filter((x) => x === 'open').length;
    return { lift: m.lift, run: m.run, off: open < m.lift.size * 0.15, at: Math.min(...got.map((x) => Date.parse(x.d.updated_at || x.d.fetched_at))), sites: got.map(({ r }) => ({ name: r.name, url: SITES[r.id] || null })) };
  }
  return { load, match };
})();
if (typeof module !== 'undefined') module.exports = Status;
