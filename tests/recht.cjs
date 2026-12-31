/* Prüft Impressum und Datenschutz (recht.html): node tests/recht.cjs [--fertig]
   Jeder fremde Dienst, den die App abruft, muss in beiden Sprachen genannt sein. Mit --fertig sind fehlende Angaben in config.js ein Fehler, sonst nur ein Hinweis. */
const fs = require('fs'), path = require('path');
const ROOT = path.join(__dirname, '..'), read = (f) => fs.readFileSync(path.join(ROOT, f), 'utf8');
let bad = 0;
const check = (name, ok, info = '') => { if (!ok) bad++; console.log(`${ok ? 'ok  ' : 'FAIL'} ${name}${info !== '' ? ' (' + info + ')' : ''}`); };
const page = read('recht.html'), [de, en] = page.split('<section lang="en">');

/* Name im Text je Adresse. Wer einen neuen Dienst einbaut, trägt ihn hier und in beiden Tabellen ein. */
const NAMED = { [new URL(/PUBLIC_ROOT = '([^']+)'/.exec(read('apps.js'))[1]).host]: 'Cloudflare', 'tiles.openfreemap.org': 'tiles.openfreemap.org', 's3.amazonaws.com': 's3.amazonaws.com', 'nominatim.openstreetmap.org': 'Nominatim',
  'liftradar.eu': 'liftradar.eu', 'static.avalanche.report': 'static.avalanche.report', 'api.open-meteo.com': 'open-meteo.com', 'api3.geo.admin.ch': 'geo.admin.ch', 'wmts.geo.admin.ch': 'geo.admin.ch',
  'geoservices.buergernetz.bz.it': 'geoservices.buergernetz.bz.it', 'mapsneu.wien.gv.at': 'mapsneu.wien.gv.at' };
const LINKS = /^(www\.|xn--brenschtzklamm|schweizmobil\.ch$|open-meteo\.com$|geoportal\.buergernetz\.bz\.it$|basemap\.at$)/; // nur Links zum Antippen, die App ruft dort nichts ab
const scripts = [...read('index.html').matchAll(/<script src="([^"]+)"/g)].map((m) => m[1]).filter((f) => !/maplibre/.test(f));
const hosts = new Set(scripts.flatMap((f) => [...read(f).matchAll(/https?:\/\/([a-z0-9.-]+\.[a-z]+)/g)].map((m) => m[1])).filter((h) => !LINKS.test(h)));
check('Dienste im Code gefunden', hosts.size > 5, [...hosts].join());
for (const h of hosts) { const n = /\.supabase\.co$/.test(h) ? 'Supabase' : NAMED[h]; check(`${h} steht in der Datenschutzerklärung`, !!n && de.includes(n) && en.includes(n)); }
const rows = (s) => (s.match(/<tr[^>]*><td>/g) || []).length;
check('Beide Sprachen nennen gleich viele Dienste', rows(de) === rows(en), `${rows(de)}/${rows(en)}`);
const ids = new Set([...page.matchAll(/id="([^"]+)"/g)].map((m) => m[1]));
check('Sprungmarken stimmen', [...page.matchAll(/href="#([^"]+)"/g)].every((m) => ids.has(m[1])));
const cfg = read('config.js'), open = ['name', 'anschrift', 'email'].filter((k) => new RegExp(k + ": ''").test(cfg));
if (process.argv.includes('--fertig')) check('Impressum ausgefüllt', !open.length, open.join(', ')); else if (open.length) console.log(`Hinweis: Vor der Veröffentlichung noch eintragen: ${open.join(', ')}`);
console.log(bad ? `${bad} Fehler` : 'Alles in Ordnung'); process.exit(bad ? 1 : 0);
