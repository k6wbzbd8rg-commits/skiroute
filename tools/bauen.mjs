/* Stellt in dist/ zusammen, was öffentlich ausgeliefert wird: node tools/bauen.mjs
   Neue App-Dateien kommen automatisch mit. Werkzeuge, Tests, Anleitungen und versteckte Dateien bleiben draußen. */
import { cpSync, mkdirSync, readdirSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = fileURLToPath(new URL('..', import.meta.url)), OUT = join(ROOT, 'dist');
const SKIP = new Set(['dist', 'node_modules', 'tests', 'tools', 'handy', 'konto', 'wrangler.jsonc', 'package.json', 'package-lock.json']);
const MAX_FILES = 20000, MAX_SIZE = 25 * 1024 * 1024; // Grenzen im Gratis-Tarif von Cloudflare

const wanted = (n) => !n.startsWith('.') && !SKIP.has(n) && !n.endsWith('.md');
rmSync(OUT, { recursive: true, force: true }); mkdirSync(OUT);
for (const n of readdirSync(ROOT)) if (wanted(n)) cpSync(join(ROOT, n), join(OUT, n), { recursive: true });

const files = readdirSync(OUT, { recursive: true }).map((n) => [n, statSync(join(OUT, n))]).filter(([, s]) => s.isFile());
const big = files.filter(([, s]) => s.size > MAX_SIZE);
if (files.length > MAX_FILES || big.length) { console.error('Zu viel für den Gratis-Tarif:', files.length, 'Dateien, zu groß:', big.map(([n]) => n)); process.exit(1); }

// dienste.json holen auch die Handy-Apps, also von einer fremden Adresse aus
writeFileSync(join(OUT, '_headers'), `/*
  X-Content-Type-Options: nosniff
  Referrer-Policy: strict-origin-when-cross-origin
/dienste.json
  Access-Control-Allow-Origin: *
/data/*
  Cache-Control: public, max-age=604800
/tiles/*
  Cache-Control: public, max-age=604800
`);
console.log(files.length, 'Dateien,', Math.round(files.reduce((a, [, s]) => a + s.size, 0) / 1e6), 'MB');
