# SkiRoute

Zwei Apps für die Alpen aus einer Codebasis:

- **SkiRoute** (`/`): Ski & Snowboard, Wandern
- **GipfelRoute** (`/touren/`, Arbeitsname): Skitour, Trailrunning, Schneeschuh, später Klettern & Hochtour

Beide laufen als Web-App im Handy-Browser, mit echtem Standort, Karte, Satellit und 3D-Gelände.

Daten: © OpenStreetMap-Mitwirkende (ODbL). Karte: OpenFreeMap. Gelände: Mapzen/AWS Terrain Tiles. Satellit: Esri.

## Zwei Apps

Alle Skripte und Daten sind gemeinsam. `touren/` enthält nur `index.html`, Manifest, Icons und Vorschaubild; `<base href="../">` holt den Rest aus dem Hauptordner.

- **Sportart verschieben:** Feld `app` in `AREAS` (`app.js`) ändern.
- **Name, Adresse, Voreinstellungen:** `apps.js`, dazu Titel und Beschreibung in der jeweiligen `index.html` und `manifest.webmanifest`. Farben stehen in `style.css` unter `:root[data-app=tour]`. In `i18n.js` stehen `{app}` und `{other}` für die Namen.
- **Neues Skript:** in beide `index.html` und in `CORE` in `sw.js` eintragen. `tests/apps.cjs` prüft das.
- **App-Dateien geändert:** `V` in `sw.js` erhöhen. Bei schwachem Empfang startet die App nach 3 Sekunden mit der gespeicherten Fassung, und die wird nur mit neuem `V` erneuert. `tests/start.cjs` prüft den Start.
- **Links:** Gehört die Sportart eines geteilten Links zur anderen App, leitet `openLink` dorthin weiter. Links von vor der Teilung funktionieren so weiter.
- **Speicher:** Touren, Profil, Freunde und Meldungen sind gemeinsam. Laufende Aufnahme, letzte Route und Kartenebenen hat jede App für sich (`appKey`). Vom iPhone-Home-Bildschirm gestartete Web-Apps haben jeweils einen eigenen Speicher.

## Route für mich

`plan-ui.js` fragt Ort, Können, Dauer und Vorlieben ab, `planner.js` rechnet daraus eine Route (ohne Oberfläche, auch in Node ladbar):

- **Ski:** Lifte und Pisten werden zu einem Netz verbunden, daraus entsteht eine Rundtour mit Rückkehr zur Talstation.
- **Wandern, Trailrunning:** Rundwege auf markierten Wegen.
- **Skitour, Schneeschuh:** passende vorhandene Touren, keine eigenen Kombinationen (Lawinengefahr).

Mehrere Vorlieben lassen sich kombinieren. Gestartet wird nur an Talstationen: Für die großen Gebiete stehen sie mit Ort in `SKI_AREAS`, sonst gilt jede Talstation, die man nicht mit einem tieferen Lift erreicht.

**Was ist offen?** `status.js` holt die Meldungen von [LiftRadar](https://liftradar.eu/api) (kostenlos, CC BY 4.0, gelesen gegen 8:20, 9:40 und 13:40 Uhr, keine amtliche Auskunft; viele Einträge stammen dort von intermaps) und ordnet sie über Pistennummer, Schwierigkeit und Name den Kartendaten zu. Geschlossenes kommt nicht in die Route. Was keine Meldung hat, wird gemieden und mit „?“ gekennzeichnet, schwarze Pisten und Freeride ohne Meldung sind ausgeschlossen. Ab 10 Uhr zählen nur Meldungen von heute.

`open.js` zeigt denselben Stand auf der Karte (kräftig = offen gemeldet, blass = keine Meldung, grau gestrichelt = geschlossen), in der Liste und bei jeder Piste. Dazu kommt eine Übersicht fürs Skigebiet: Zahl der offenen Pisten und Lifte, was seit dem letzten Besuchstag auf- oder zugegangen ist (`sr.open` auf dem Gerät), und ein Hinweis bei geschlossenen Pisten ab 20 cm Neuschnee oder Lawinenstufe 4. Einen Grund für Sperrungen meldet die Quelle nicht, deshalb steht dort nur „kann“. Geprüft wird beim Öffnen und stündlich, solange die App offen ist. Kleine Gebiete melden oft nur Summen, dann bleibt jede einzelne Piste „unbekannt“. Pisten ohne Nummer und Namen in OpenStreetMap (viele in Mayrhofen, Saalbach und Serfaus) lassen sich nicht zuordnen; die geschlossenen stehen deshalb zusätzlich als Liste in der Übersicht.

**Vor dem ersten Verkauf klären:** LiftRadar bittet bei kommerzieller Nutzung um Kontakt und verweist auf die Rechte der ursprünglichen Quellen. intermaps behält sich alle Rechte vor, und [robots.txt](https://winter.intermaps.com/robots.txt) untersagt Programmen den Zugriff auf die Karten der Gebiete (Stand 25.12.2026). Die Karten von intermaps werden deshalb nicht direkt ausgelesen.

**Tipps** (`TIPS` in `plan-ui.js`) sind einzeln geprüft: [Gipfelalm Hohe Salve](https://www.skiwelt.at/gipfelalm-hohe-salve), [Kummereralm](https://www.skiwelt.at/en/info/kummereralm-scheffau), ice Q, Pardorama, Hochkitzbühel, Schneekarhütte, Rifugio Comici. Saisonzeiten bitte jedes Jahr erneuern.

**PDF:** `plan-pdf.js` zeichnet Karte und Schritte auf A4-Seiten, ohne Netz und ohne fremde Bibliothek.

Fahren zwei Gruppen mit unterschiedlichem Können, sucht `planGroups` für jede eine Runde, die sich zur ähnlichen Zeit an einer Hütte oder Bergstation treffen (höchstens 30 min Wartezeit).

## Teilen, Freunde und Rangliste

`share.js` kommt ohne Server aus. Alles steckt im Link hinter `#s=`:

- **Geplante Route:** die fertige Route, nicht nur die Angaben aus dem Fragebogen. Skirunden stehen als Folge von Lift- und Pistenabschnitten darin (`encodeSki` und `restoreSki` in `planner.js`), Wanderungen als Linie. Fällt eine Piste aus den Daten heraus, sagt die App, dass die Route nicht geladen werden kann.
- **Vorhandene Tour:** Bereich, OpenStreetMap-Id und Startpunkt.
- **Einladung:** Name und Saison-Summen, keine Orte. Der Stand von Freunden ändert sich nur mit einem neuen Link.

Tempo zählt in der Rangliste absichtlich nicht, simulierte Touren auch nicht.

## Aufnahme

Eine laufende Aufnahme wird alle 15 Sekunden auf dem Gerät gesichert. Beendet das Handy die Seite, bietet die App beim nächsten Öffnen an, weiterzumachen oder zu speichern. Routen und eigene Touren lassen sich als GPX-Datei speichern, zum Beispiel für die Uhr.

`track.js` rechnet aus den Punkten Abfahrten, Lifte und Pausen (ohne Oberfläche, auch in Node ladbar):

- **Pause:** mindestens 5 Minuten am selben Ort, auch wenn das GPS dort ausfällt. Sie zählt weder zur Abfahrtszeit noch zum Durchschnittstempo. Steht der Lift unterwegs, bleibt das Liftzeit. Kürzeres Stehen am Anfang oder Ende einer Abfahrt zählt nicht zur Fahrzeit.
- **Tempo:** vom Handy gemessen, sonst aus den Abständen. Einzelne GPS-Sprünge ergeben kein Höchsttempo.

`replay.js` zeigt das Tempo an jedem Punkt einer gespeicherten Aufnahme, als Farbe auf der Karte und als Kurve. Dort lässt sich eine Aufnahme auch kürzen, wenn das Stoppen vergessen wurde.

## Lawinenlage und Meldungen

`safety.js` holt die Gefahrenstufen aller europäischen Warndienste von `static.avalanche.report` (dieselbe Datei nutzt lawinen.report für seine Karte) und ordnet sie über `data/lawine-regionen-1.json` dem Ort zu. Die Regionen stammen aus [eaws-regions](https://gitlab.com/eaws/eaws-regions) (CC0), gebaut mit `tools/lawine-regionen.mjs`; sie ändern sich meist einmal im Jahr.

- **Stufe 1 und 2:** Hinweis, nie „sicher“.
- **Stufe 3:** deutliche Warnung und Nachfrage vor der Aufnahme. Abraten, wenn schon die Spur 30° oder steiler ist.
- **Stufe 4 und 5:** Abraten.
- **Kein Bericht von heute oder keine Angabe für die Region:** Warnung „Lawinenlage unbekannt“. Berichte von gestern zählen nicht.

Es zählt die höchste Stufe des Tages in allen Regionen der Tour, ab 17 Uhr auch der Bericht für morgen. Warnungen kommen nur, solange die App läuft; bei geschlossener App bräuchte es einen Server. Meldungen liegen auf dem Gerät und lassen sich als Link (`#m=`) teilen.

## Test

`node tests/apps.cjs` prüft die Aufteilung in zwei Apps, Weiterleitung von Links und Übernahme bisheriger Daten.

`node tests/track.cjs` prüft Pausen und Tempo mit nachgestellten Skitagen.

`node tests/lawine.cjs` prüft Lawinenstufen, Ausfälle des Berichts und Meldungen.

`node tests/offen.cjs` prüft offene, geschlossene und unbekannte Pisten, alte Meldungen und den Neuschnee-Hinweis.

`node tests/smoke.cjs` prüft die wichtigsten Abläufe in Handygröße (braucht Playwright mit Chromium).
