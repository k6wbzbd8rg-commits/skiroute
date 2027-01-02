'use strict';
/* Zwei Apps aus einer Codebasis. Name, Adresse und Aussehen jeder App stehen nur hier (und in ihrer index.html und manifest.webmanifest).
   Welche Sportart zu welcher App gehört, steht im Feld „app“ in AREAS (app.js).
   Beide Apps liegen auf derselben Adresse und teilen sich deshalb Touren, Profil und Freunde. */
const APPS = {
  ski: { id: 'ski', name: 'SkiRoute', path: '', em: '🎿', icon: 'icon-192.png', ranks: ['days', 'down'], layers: {} },
  tour: { id: 'tour', name: 'GipfelRoute', path: 'touren/', em: '🏔️', icon: 'touren/icon-192.png', ranks: ['up', 'days'], layers: { slope: true } }, // Hangneigung ist auf Tour von Anfang an sichtbar
};
const APP = APPS[document.documentElement.dataset.app] || APPS.ski;
const OTHER = APP === APPS.ski ? APPS.tour : APPS.ski;

const APP_ROOT = new URL('./', document.baseURI).href; // touren/index.html zeigt mit <base> auf denselben Ordner
const appUrl = (a) => new URL(a.path, APP_ROOT).href;
/* Adresse für Links zum Verschicken, beim Testen am Computer und an der alten github.io-Adresse die öffentliche */
const PUBLIC_ROOT = 'https://skiroute.skiroute.workers.dev/';
const shareBase = () => (location.protocol === 'https:' && !NATIVE && !location.hostname.endsWith('.github.io') ? appUrl(APP) : PUBLIC_ROOT + APP.path);
/* Was jede App für sich speichert (laufende Aufnahme, letzte Route, Kartenebenen). SkiRoute behält die bisherigen Namen. */
const appKey = (k) => (APP === APPS.ski ? 'sr.' : 'sr.' + APP.id + '.') + k;
