/* Name und Kennung der Handy-App setzen: node name.mjs "Neuer Name" de.beispiel.app
   Die Kennung lässt sich nach dem ersten Hochladen in einen Store nie mehr ändern. */
import fs from 'node:fs'; import path from 'node:path'; import { fileURLToPath } from 'node:url';
const here = path.dirname(fileURLToPath(import.meta.url)), [name, id] = process.argv.slice(2), cfg = path.join(here, 'capacitor.config.json'), c = JSON.parse(fs.readFileSync(cfg, 'utf8'));
if (!name || !/^[a-z][a-z0-9]*(\.[a-z][a-z0-9]*)+$/.test(id || '')) throw new Error('Aufruf: node name.mjs "Name" de.beispiel.app');
const swap = (f, ...p) => { f = path.join(here, f); let s = fs.readFileSync(f, 'utf8'); for (const [a, b] of p) { if (!s.includes(a)) throw new Error(`${f}: ${a} fehlt`); s = s.replaceAll(a, () => b); } fs.writeFileSync(f, s); };
const x = (s) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;'), src = (i) => path.join('android/app/src/main/java', ...i.split('.'), 'MainActivity.java');
swap('android/app/build.gradle', [c.appId, id]); swap('android/app/src/main/res/values/strings.xml', [c.appId, id], [`>${x(c.appName)}<`, `>${x(name)}<`]);
swap('ios/App/App/Info.plist', [`<string>${x(c.appName)}</string>`, `<string>${x(name)}</string>`]); swap('ios/App/App.xcodeproj/project.pbxproj', [c.appId, id]);
swap(src(c.appId), [`package ${c.appId};`, `package ${id};`]);
if (id !== c.appId) { fs.mkdirSync(path.dirname(path.join(here, src(id))), { recursive: true }); fs.renameSync(path.join(here, src(c.appId)), path.join(here, src(id))); }
fs.writeFileSync(cfg, JSON.stringify({ ...c, appId: id, appName: name }, null, 2) + '\n');
console.log(name, id);
