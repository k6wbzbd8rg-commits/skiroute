'use strict';
/* Einstellungen für Konten und Online-Speicher (Supabase). Anleitung: konto/EINRICHTEN.md
   Solange hier etwas fehlt, zeigt die App keine Anmeldung, und alles bleibt auf dem Gerät.
   Der „Publishable key“ darf öffentlich sein. Den „Secret key“ hier NIE eintragen.
   Nach jeder Änderung hier V in sw.js erhöhen, sonst starten Handys bei schwachem Empfang mit den alten Angaben. */
const CONFIG = {
  supabaseUrl: '', // zum Beispiel https://abcdefgh.supabase.co
  supabaseKey: '', // beginnt mit sb_publishable_
  // Angaben für Impressum und Datenschutzerklärung (recht.html)
  betreiber: { name: '', anschrift: '', email: '' },
  // Abo (abo.js): Preise in Euro, frei = kostenlose persönliche Routen je Monat ohne Abo.
  // verkauf erst auf true, wenn die Käufe über Apple und Google eingebaut und geprüft sind. Bis dahin ist nichts gesperrt.
  abo: { verkauf: false, preise: { jahr: { ski: 29.99, tour: 29.99, both: 39.99 }, monat: { ski: 4.99, tour: 4.99 } }, frei: 2 },
};
/* Erst wenn alles ausgefüllt ist, gibt es Konten */
const CLOUD_ON = /^https?:\/\/./.test(CONFIG.supabaseUrl) && !!CONFIG.supabaseKey && !/^sb_secret_/.test(CONFIG.supabaseKey) && Object.values(CONFIG.betreiber).every((v) => v.trim());
