/* Baut www/ für die Handy-App: node www.mjs [ski|tour] */
import fs from 'node:fs'; import path from 'node:path'; import { fileURLToPath } from 'node:url';
const here = path.dirname(fileURLToPath(import.meta.url)), root = path.join(here, '..'), app = process.argv[2] || 'ski', out = process.argv[3] || path.join(here, 'www');
if (!['ski', 'tour'].includes(app)) throw new Error('ski oder tour');
fs.rmSync(out, { recursive: true, force: true }); fs.mkdirSync(out, { recursive: true });
const page = fs.readFileSync(path.join(root, app === 'ski' ? 'index.html' : 'touren/index.html'), 'utf8');
const files = [...page.matchAll(/(?:src|href)="([\w./-]+\.(?:js|css|svg|png))"/g)].map((m) => m[1]);
for (const f of new Set([...files, 'icon-192.png', 'touren/icon-192.png', 'recht.html', 'icon.svg'])) { fs.mkdirSync(path.dirname(path.join(out, f)), { recursive: true }); fs.copyFileSync(path.join(root, f), path.join(out, f)); }
/* Alle Daten liegen in der App, sie funktioniert dadurch ohne Netz. Skitouren (t1_, s1_) und zusätzliche Wanderwege (w1_) braucht nur GipfelRoute. */
for (const d of ['data', 'tiles']) fs.cpSync(path.join(root, d), path.join(out, d), { recursive: true, filter: (f) => app === 'tour' || !/^([tsw]1|t2)_/.test(path.basename(f)) });
const list = ['data', 'tiles'].flatMap((d) => fs.readdirSync(path.join(out, d)).map((f) => `${d}/${f}`));
fs.writeFileSync(path.join(out, 'native-files.js'), `window.NATIVE_FILES=${JSON.stringify(list)};`);
fs.copyFileSync(path.join(here, 'node_modules/@capacitor/core/dist/capacitor.js'), path.join(out, 'capacitor.js'));
fs.writeFileSync(path.join(out, 'index.html'), page.replace(/<base [^>]*>\s*/, '').replace(/<link rel="manifest"[^>]*>\s*/, '').replace('<script src="native.js">', '<script src="capacitor.js"></script>\n<script src="native-files.js"></script>\n<script src="native.js">'));
console.log(app, list.length, 'Datendateien');
