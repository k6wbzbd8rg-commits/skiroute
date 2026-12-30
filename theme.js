'use strict';
/* Tag- und Nachtmodus. Wird im <head> geladen, damit beim Start nichts aufblitzt.
   'auto' folgt der Einstellung des Geräts, 'light' und 'dark' gelten fest. Die Farben stehen in style.css. */
const THEMES = ['auto', 'light', 'dark'];
const themeMedia = matchMedia('(prefers-color-scheme: dark)');
function themeChoice() { try { const v = JSON.parse(localStorage.getItem('sr.theme')); return THEMES.includes(v) ? v : 'auto'; } catch { return 'auto'; } }
let themePick = themeChoice(); // gilt auch dann, wenn der Speicher voll ist
function applyTheme() {
  const root = document.documentElement, dark = themePick === 'auto' ? themeMedia.matches : themePick === 'dark';
  root.dataset.theme = dark ? 'dark' : 'light';
  document.querySelector('meta[name=theme-color]').content = dark ? (root.dataset.app === 'tour' ? '#08171a' : '#0b1220') : '#ffffff';
  dispatchEvent(new Event('themechange')); // für alles, was auf Canvas gezeichnet ist
}
function setTheme(v) { themePick = v; try { localStorage.setItem('sr.theme', JSON.stringify(v)); } catch {} applyTheme(); }
themeMedia.addEventListener('change', applyTheme);
/* In der anderen App oder einem anderen Tab umgestellt */
addEventListener('storage', (e) => { if (e.key === 'sr.theme' || e.key === null) { themePick = themeChoice(); applyTheme(); } });
addEventListener('pageshow', (e) => { if (e.persisted) { themePick = themeChoice(); applyTheme(); } });
applyTheme();
