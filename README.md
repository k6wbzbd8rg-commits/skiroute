# SkiRoute

Touren-App für die Alpen: Skitouren, Ski, Wandern, Schneeschuh und Trailrunning.
Läuft als Web-App im Handy-Browser, mit echtem Standort, Karte, Satellit und 3D-Gelände.

Daten: © OpenStreetMap-Mitwirkende (ODbL). Karte: OpenFreeMap. Gelände: Mapzen/AWS Terrain Tiles. Satellit: Esri.

## Route für mich

`plan-ui.js` fragt Ort, Können, Dauer und Vorlieben ab, `planner.js` rechnet daraus eine Route (ohne Oberfläche, auch in Node ladbar):

- **Ski:** Lifte und Pisten werden zu einem Netz verbunden, daraus entsteht eine Rundtour mit Rückkehr zur Talstation.
- **Wandern, Trailrunning:** Rundwege auf markierten Wegen.
- **Skitour, Schneeschuh:** passende vorhandene Touren, keine eigenen Kombinationen (Lawinengefahr).

Ob Lifte und Pisten offen sind, ist nicht bekannt.

## Aufnahme

Eine laufende Aufnahme wird alle 15 Sekunden auf dem Gerät gesichert. Beendet das Handy die Seite, bietet die App beim nächsten Öffnen an, weiterzumachen oder zu speichern. Routen und eigene Touren lassen sich als GPX-Datei speichern, zum Beispiel für die Uhr.

`track.js` rechnet aus den Punkten Abfahrten, Lifte und Pausen (ohne Oberfläche, auch in Node ladbar):

- **Pause:** mindestens 5 Minuten am selben Ort, auch wenn das GPS dort ausfällt. Sie zählt weder zur Abfahrtszeit noch zum Durchschnittstempo. Steht der Lift unterwegs, bleibt das Liftzeit. Kürzeres Stehen am Anfang oder Ende einer Abfahrt zählt nicht zur Fahrzeit.
- **Tempo:** vom Handy gemessen, sonst aus den Abständen. Einzelne GPS-Sprünge ergeben kein Höchsttempo.

`replay.js` zeigt das Tempo an jedem Punkt einer gespeicherten Aufnahme, als Farbe auf der Karte und als Kurve.

## Konten

`account.js` bietet Anmeldung per E-Mail-Code und sichert Touren, Profil und Meldungen online (Supabase). Ohne Anmeldung bleibt alles auf dem Gerät. Solange `config.js` nicht ausgefüllt ist, erscheint keine Anmeldung. Einrichtung: [konto/EINRICHTEN.md](konto/EINRICHTEN.md).

## Test

`node tests/track.cjs` prüft Pausen und Tempo mit nachgestellten Skitagen.

`node tests/smoke.cjs` prüft die wichtigsten Abläufe in Handygröße (braucht Playwright mit Chromium).

`node tests/konto.cjs` prüft Anmeldung und Abgleich gegen eine echte Postgres-Datenbank, die Anmeldung von Supabase ist dabei nachgebaut.
