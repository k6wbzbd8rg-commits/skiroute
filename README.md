# SkiRoute

Zwei Apps für die Alpen aus einer Codebasis:

- **SkiRoute** (`/`): Ski & Snowboard
- **GipfelRoute** (`/touren/`, Arbeitsname): Skitour, Wandern, Trailrunning, Schneeschuh, später Klettern & Hochtour

Beide laufen als Web-App im Handy-Browser, mit echtem Standort, Karte, Luftbild und 3D-Gelände.

Daten: © OpenStreetMap-Mitwirkende (ODbL). Karte: OpenFreeMap. Gelände: Mapzen/AWS Terrain Tiles. Luftbilder: swisstopo, Autonome Provinz Bozen (CC BY 4.0), basemap.at (CC BY 4.0).

## Zwei Apps

Alle Skripte und Daten sind gemeinsam. `touren/` enthält nur `index.html`, Manifest, Icons und Vorschaubild; `<base href="../">` holt den Rest aus dem Hauptordner.

- **Sportart verschieben:** Feld `app` in `AREAS` (`app.js`) ändern.
- **Name, Adresse, Voreinstellungen:** `apps.js`, dazu Titel und Beschreibung in der jeweiligen `index.html` und `manifest.webmanifest`. Farben stehen in `style.css` unter `:root[data-app=tour]`. In `i18n.js` stehen `{app}` und `{other}` für die Namen.
- **Neues Skript:** in beide `index.html` und in `CORE` in `sw.js` eintragen. `tests/apps.cjs` prüft das.
- **App-Dateien geändert:** `V` in `sw.js` erhöhen. Bei schwachem Empfang startet die App nach 3 Sekunden mit der gespeicherten Fassung, und die wird nur mit neuem `V` erneuert. `tests/start.cjs` prüft den Start.
- **Links:** Gehört die Sportart eines geteilten Links zur anderen App, leitet `openLink` dorthin weiter. Links von vor der Teilung und Wander-Links aus SkiRoute funktionieren so weiter.
- **Wandern** gehörte bis Dezember 2026 zu SkiRoute. Wer es dort benutzt hat, bekommt einmal einen Hinweis (`walkNotice`). Das Logbuch zeigt Touren der anderen App zum Aufklappen.
- **Speicher:** Touren, Profil, Freunde und Meldungen sind gemeinsam. Laufende Aufnahme, letzte Route und Kartenebenen hat jede App für sich (`appKey`). Vom iPhone-Home-Bildschirm gestartete Web-Apps haben jeweils einen eigenen Speicher.

- **Neue Tourendaten:** `data/cells-2.json` ist ein kleiner Auszug aus `data/places-2.json` (`cell`, `chunks`), damit Karte und Liste vor den Ortsnamen da sind. Kommen Kacheln dazu, beide unter neuem Namen anlegen.

## Skigebiete und Tourenorte nach Land

`gebiete.js` nutzt `data/gebiete-1.json` für Suche, „in der Nähe“, Planer und die Auswahl nach Land (AT, CH, FR, IT, DE, SI, SK, HU, LI). Gebaut und erweitert wird mit `tools/laender` (Anleitung dort). `node tests/laender.cjs` prüft das.

## Ortssuche

Orte kommen aus `data/orte-1.json` (Overture Maps, OpenStreetMap, ODbL; gebaut mit `tools/orte/bauen.py`), Hütten, Gipfel und Touren aus `data/places.json`. Beim Tippen geht nichts ins Internet. Nur der Knopf „Im Internet suchen“ fragt Nominatim, weil dessen [Regeln](https://operations.osmfoundation.org/policies/nominatim/) Vorschläge beim Tippen verbieten. Sie verlangen auch, dass sich die Abfrage ohne App-Update abschalten lässt: `"ortssuche": false` in `dienste.json`.

## Luftbilder

`luft.js` legt amtliche Luftbilder übereinander: Schweiz und Umgebung (swisstopo), Südtirol, Österreich. Für die südlichen französischen Alpen, das übrige Italien östlich von etwa 11,6° und Slowenien gibt es keine, dort bleibt die Karte sichtbar und die App sagt es. Die frühere Quelle (Esri World Imagery ohne Schlüssel) war für eine veröffentlichte App nicht klar erlaubt.

## Impressum und Datenschutz

`recht.html` gilt für beide Apps. Stellen mit `class="fehlt"` müssen vor der Veröffentlichung ausgefüllt sein (`node tests/recht.cjs --fertig`). Jeder fremde Dienst muss in beiden Tabellen stehen, auch das prüft `tests/recht.cjs`.

## Handy-App

`handy/` verpackt die Web-App mit Capacitor für iPhone und Android, siehe [handy/README.md](handy/README.md). `native.js` ersetzt dort, was dem eingebauten Browser fehlt, zum Beispiel die Aufnahme bei gesperrtem Bildschirm. Im Browser macht die Datei nichts.

## Tag- und Nachtmodus

`theme.js` setzt `data-theme` auf `light` oder `dark`: Voreinstellung ist die des Geräts, umschalten lässt es sich im Profil (`sr.theme`, für beide Apps). Die Grundfarben in `style.css` sind der Nachtmodus, der Tagmodus steht gesammelt darunter. Neue Bausteine nehmen am besten die Variablen (`--panel2`, `--ink`, `--mut` …), dann passen sie in beiden Modi. `tests/theme.cjs` prüft das Umschalten und den Kontrast.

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

**Zu wenig passende Pisten:** Der Planer sucht erst nur im gewählten Können, dann mit Fußwegen bis 450 m zwischen Pisten und Liften (Schritt `walk`). Schwereres kommt nur dazu, wenn sonst weniger als eineinhalb Stunden zusammenkämen, und steht dann als Warnung oben. Eine Hüttenpause plant er ab 2 Stunden.

## Teilen, Freunde und Rangliste

`share.js` kommt ohne Server aus. Alles steckt im Link hinter `#s=`:

- **Geplante Route:** die fertige Route, nicht nur die Angaben aus dem Fragebogen. Skirunden stehen als Folge von Lift- und Pistenabschnitten darin (`encodeSki` und `restoreSki` in `planner.js`), Wanderungen als Linie. Fällt eine Piste aus den Daten heraus, sagt die App, dass die Route nicht geladen werden kann.
- **Vorhandene Tour:** Bereich, OpenStreetMap-Id und Startpunkt.
- **Einladung:** Name und Saison-Summen, keine Orte. Der Stand von Freunden ändert sich nur mit einem neuen Link, außer beide haben ein Konto (nächster Abschnitt).

Tempo zählt in der Rangliste absichtlich nicht, simulierte Touren auch nicht.

## Freunde mit Konto und Wettbewerbe je Skigebiet

`social.js` braucht ein eingeschaltetes Konto (`config.js`). Ohne Konto zeigt das Logbuch nur die eigenen Höhenmeter je Skigebiet.

- **Freiwillig:** Erst mit „Teilen einschalten“ entsteht online eine Zeile. Hinaus gehen nur Summen. Die Tabellen sind gesperrt, gelesen wird nur über die Funktionen in `konto/datenbank.sql`.
- **Freunde:** über den Einladungslink oder eine Anfrage aus einer Wettbewerbsliste. Der Stand aktualisiert sich bei jedem Abgleich.
- **Wettbewerb:** Höhenmeter bergab je Skigebiet und Saison (ab September), nur für Leute ab 16, die beitreten, mit selbst gewähltem Namen. Höchstens 15.000 Höhenmeter am Tag zählen. Die Zahlen kommen vom Handy, wer unbedingt schummeln will, kann das also.
- **Kein freier Chat:** Zwischen Leuten gibt es nur feste Grüße, damit niemand Nachrichten prüfen muss.
- **Live-Standort** (`live.js`): anfangs aus. Freunde sehen sich auf der Karte nur gegenseitig: beide haben einander ausgewählt, beide teilen gerade, höchstens 15 km Abstand. Alle 15 Sekunden geht der letzte Punkt an den Server, gespeichert wird kein Weg. Es endet nach der gewählten Zeit (höchstens 8 Stunden). Läuft nur bei offener App, ein Browser ortet im Hintergrund nicht.
- **Meldungen prüfen:** im Supabase-Dashboard in der Tabelle `reports`. `nick` ist der gemeldete Name, `whom` das Konto. Ab drei Meldungen wegen des Namens ist er für andere verborgen. Zeilen löschen zeigt ihn wieder, die Zeile des Kontos in `people` löschen nimmt die Person aus allen Listen.
- **Skigebiete:** `data/skigebiete-1.json`, gebaut mit `tools/gebiete/bauen.py` aus den Pisten und Liften in `data/c_*.json` und den Namen von LiftRadar (CC BY 4.0). Kleine Lifte ohne Eintrag zählen für keinen Wettbewerb. Die Kennungen stehen in der Datenbank, beim Neubauen also nicht ändern.

## Aufnahme

Eine laufende Aufnahme wird alle 15 Sekunden auf dem Gerät gesichert. Beendet das Handy die Seite, bietet die App beim nächsten Öffnen an, weiterzumachen oder zu speichern. Routen und eigene Touren lassen sich als GPX-Datei speichern, zum Beispiel für die Uhr.

`gpx.js` lädt eigene Routen aus einer GPX-Datei („Eigene Route laden“ auf der Karte). Die Datei bleibt auf dem Gerät (`sr.gpx`, `sr.tour.gpx`, höchstens 10 Routen). Lawinenlage, Hangneigung und Wegsperren gelten dafür wie für jede andere Tour. Bei großen Lücken zwischen den Punkten nennt die App keine Schwierigkeit. `node tests/gpx.cjs` prüft das.

`offline.js` speichert auf Wunsch 15 km rund um einen Ort für unterwegs („Karte ohne Netz speichern“, höchstens 5 Gebiete, `sr.offline`): Hintergrundkarte im Speicher `sr-karte-1`, eigene Daten in `sr-v1-data`. OpenFreeMap erlaubt das bis 3000 Kacheln und 50 MB je Download mit höchstens 4 Anfragen zugleich, darunter bleiben. Lawinenlage, Wetter, Pistenmeldungen und Luftbild brauchen weiter Netz. `node tests/offline.cjs` prüft das.

`track.js` rechnet aus den Punkten Abfahrten, Lifte und Pausen (ohne Oberfläche, auch in Node ladbar):

- **Pause:** mindestens 5 Minuten am selben Ort, auch wenn das GPS dort ausfällt. Sie zählt weder zur Abfahrtszeit noch zum Durchschnittstempo. Steht der Lift unterwegs, bleibt das Liftzeit. Kürzeres Stehen am Anfang oder Ende einer Abfahrt zählt nicht zur Fahrzeit.
- **Tempo:** vom Handy gemessen, sonst aus den Abständen. Einzelne GPS-Sprünge ergeben kein Höchsttempo.

`voice.js` spricht unterwegs mit der Stimme des Handys (`sr.voice`, für beide Apps, anfangs aus): nächster Lift oder nächste Piste, jeder Kilometer, Ziel, Abweichung und Warnungen. Alles, was über `say()` oder `alarm()` läuft, wird mitgesprochen. `node tests/voice.cjs` prüft das mit einer nachgestellten Stimme.

`replay.js` zeigt das Tempo an jedem Punkt einer gespeicherten Aufnahme, als Farbe auf der Karte und als Kurve. Beim Skifahren steht dabei, auf welcher Piste der Punkt liegt (`Track.onPiste`, aus den OpenStreetMap-Linien im Umkreis von 80 m), dazu je Piste Länge, Zeit, Durchschnitt und Höchsttempo. Die Namen werden beim Öffnen berechnet und nicht gespeichert. Ohne Kartendaten der Gegend fehlen sie, das Tempo bleibt. Liegen zwei Pisten sehr dicht nebeneinander, kann die falsche dastehen. Dort lässt sich eine Aufnahme auch kürzen, wenn das Stoppen vergessen wurde. Endet die Aufnahme mit einer Fahrt in Auto, Bus oder Zug (`Track.drive`), erscheint unterwegs ein stiller Hinweis, und nach dem Speichern lässt sich die Fahrt abschneiden.

**Lifte:** Fahrten an bekannten Liften erkennt `track.js` von Station zu Station (`rides`), mit gleichmäßiger Höhe dazwischen. So zählen auch Talfahrten und Übungslifte richtig. Bleibt das GPS 25 Sekunden aus, meldet die App das groß und mit Ton.

`sichern.js` speichert Touren, Freunde und Einstellungen beider Apps als Datei und lädt sie wieder (im Profil, oder mit `#laden` an der Adresse). Gespeichertes hängt an der Adresse: Weicht `PUBLIC_ROOT` von einer `github.io`-Adresse ab, zeigt die App dort den Umzugshinweis. `node tests/sichern.cjs` prüft das.

## Lawinenlage und Meldungen

`safety.js` holt die Gefahrenstufen aller europäischen Warndienste von `static.avalanche.report` (dieselbe Datei nutzt lawinen.report für seine Karte) und ordnet sie über `data/lawine-regionen-2.json` dem Ort zu. Die Regionen stammen aus [eaws-regions](https://gitlab.com/eaws/eaws-regions) (CC0), gebaut mit `tools/lawine-regionen.mjs`; sie ändern sich meist einmal im Jahr. Lawinenprobleme mit Höhe und Hangrichtung kommen je Warndienst aus `<Tag>-<Dienst>.json` am selben Ort, erst wenn eine Lawinenkarte zu sehen ist (meist 2 bis 4 KB, Schweiz 130 KB). Frankreich liefert dort keine Probleme. Sie erklären nur und ändern keine Warnung.

- **Stufe 1 und 2:** Hinweis, nie „sicher“.
- **Stufe 3:** deutliche Warnung und Nachfrage vor der Aufnahme. Abraten, wenn schon die Spur 30° oder steiler ist.
- **Stufe 4 und 5:** Abraten.
- **Kein Bericht von heute oder keine Angabe für die Region:** Warnung „Lawinenlage unbekannt“. Berichte von gestern zählen nicht.
- **Teils unbekannt:** Fehlt für ein Stück der Strecke die Angabe, steht dort „Mindestens Stufe n“ mit derselben Nachfrage, nie „gering“.
- **Trailrunning und Wandern:** Hinweise erst ab Stufe 3, im Winter aber auch, wenn der Bericht fehlt.
- **Aufstieg praktisch ganz auf der Piste** (höchstens 5 % daneben): bei Stufe 3 und 4 warnen statt abraten, mit der Bedingung, dass die Piste geöffnet und der Aufstieg erlaubt ist. Ab Stufe 5 abraten.
- **Steilheit:** `terrainOf` liest die Hangneigungskarte (z11, etwa 50 m) entlang der Strecke. Es zählt die höhere aus Spur und Gelände.

„Route für mich“ schlägt keine Skitour oder Schneeschuhtour vor, von der die App gerade abrät. Eine Warnung unterwegs (`alarm`) bleibt stehen, bis man sie bestätigt, mit Ton, weil iPhones aus dem Browser nicht vibrieren.

Es zählt die höchste Stufe des Tages in allen Regionen der Tour, ab 17 Uhr auch der Bericht für morgen. Warnungen kommen nur, solange die App läuft; bei geschlossener App bräuchte es einen Server. Meldungen liegen auf dem Gerät und lassen sich als Link (`#m=`) teilen.

## Skitour nach Datum planen

`outlook.js` zeigt für Skitour und Schneeschuh acht Tage (heute bis in sieben Tagen), in der Liste, bei jeder Tour und in „Route für mich“.

- **Amtlicher Bericht:** gilt nur bis 17 Uhr des nächsten Tages. Liegt er für den Wunschtag vor, zählt nur er.
- **Spätere Tage:** Einschätzung der App aus Neuschnee der vier Tage bis dahin, Wind, Erwärmung und Regen (Open-Meteo, am höchsten Punkt der Tour), dem letzten Bericht und der Tendenz des Warndienstes. Sie nennt nie eine Stufe, nie „sicher“, und ohne vollständige Daten heißt sie „unbekannt“.
- **Abraten:** ab 30 cm Neuschnee, bei starkem Wind oder Kälte ab 20 cm. Die Schwellen folgen der kritischen Neuschneemenge aus dem [SLF-Merkblatt](https://wsl.ch/fileadmin/user_upload/SLF/Lawinen/Lawinenkunde_und_Praevention/KAT/20221006_Lawinenfolder_d_web.pdf). Außerdem bis drei Tage nach Stufe 4 und bis zwei Tage nach einem Bericht, bei dem die App von der Tour abrät. Aufstiege auf der Piste: warnen statt abraten.
- **Alternativen:** bis zu drei Touren im Umkreis von 120 km aus anderen Warnregionen, passend zum Können. Bedingung ist amtlich Stufe 1 oder 2 oder eine Vorhersage ohne Warnzeichen, geprüft an der ganzen Strecke. Gibt es keine, rät die App zum Verschieben.
- **Vorgemerkte Touren** (`sr.marks`) prüft die App beim Öffnen neu. Eine Nachricht bei geschlossener App bräuchte einen Server.
- **Vor dem ersten Verkauf klären:** Die freie Nutzung von [Open-Meteo](https://open-meteo.com/en/terms) gilt nur für nicht kommerzielle Apps.

## Wanderwege und Sperren

**Bestand** (OpenStreetMap, Stand 24.12.2026): Die Routen in `data/c_*.json` und `data/long.json` bleiben unverändert. `data/w1_*.json` ergänzt je Kachel fehlende markierte Wege und benannte Wege als Routen (`r`), unbenannte Wanderwege und Verbindungen als Netz für Karte und Planer (`w`), Schwierigkeit bestehender Routen (`g`), schwere Abschnitte (`s`) und eingetragene Sperren (`c`). Wege, die nicht in OpenStreetMap stehen, fehlen. Pfade ohne Namen und ohne Wanderangabe sind absichtlich nicht dabei.

**Sperren** (`closures.js`) kommen aus drei Quellen:

- `gorges.js`: 18 Klammen und Wege mit Öffnungszeiten, von Hand aus den dort verlinkten Seiten übernommen. Vor jeder Saison prüfen, besonders Einträge mit festem Datum (`d`).
- OpenStreetMap: dauerhaft gesperrt, privat, Jahreszeit, Uhrzeit.
- Schweiz: amtliche Sperren und Umleitungen des Wanderwegnetzes (ASTRA und SchweizMobil über api3.geo.admin.ch), live beim Öffnen einer Route.

Für Deutschland, Österreich, Italien, Frankreich und Slowenien gibt es keine gemeinsame offene Quelle für aktuelle Sperren. Die App nennt einen Weg deshalb nie offen, sondern sagt, dass sie keine Sperre kennt.

**Zeit:** Aus der Startzeit und dem Tempo wird berechnet, wann man an der Sperre ist, auch auf dem Rückweg. Der Planer meidet gesperrte Wege, „Umweg suchen“ ersetzt nur das gesperrte Stück.

**Schnee:** Schneehöhe und Neuschnee entlang der Route von Open-Meteo. Das ist ein Modellwert, und die freie Nutzung gilt nur für nicht kommerzielle Apps. Ohne Daten warnt die App im Winter trotzdem.

**Neu bauen:** `tools/wege/README.md`. Der Service Worker behält Dateien unter `/data/` dauerhaft, neue Daten brauchen deshalb einen neuen Namen (`w2_`).

## Skitouren vom Tal zum Gipfel

Die Liste lässt sich nach Zeit eingrenzen („Wie viel Zeit hast du?“, ganze Dauer im eigenen Tempo, auch für Schneeschuh und Wege zu Fuß).

`tours.js` zeigt ganze Aufstiege, auch entlang von Pisten. Sie stehen fertig in `data/t1_*.json` und werden mit `tools/touren` aus Skitouren und Pisten in OpenStreetMap zusammengesetzt. Mehrere Wege vom selben Ort auf denselben Gipfel bilden eine Gruppe und stehen in der Liste als ein Eintrag.

- **Nicht vor Ort geprüft:** Die Wege sind berechnet. Was in OpenStreetMap fehlt, fehlt auch hier.
- **Pistenregeln** (`rule_AT` usw. in `i18n.js`) gelten je Land, nicht je Skigebiet. Quelle: [DAV, Pistentouren in den Alpenländern](https://www.alpenverein.de/artikel/skitouren-auf-pisten-international_541eb00a-b52d-4894-ab1d-19100ce51223), Frankreich: [Leitfaden der Skigebiete](https://www.anmsm.fr/sites/default/files/inline-files/Guide_FNSSDS_ParcoursSkiRandonn%C3%A9e_Automne2022.pdf). Eine freie Quelle dafür, welches Gebiet wann was erlaubt, gibt es nicht.
- **Schweiz:** `data/s1_*.json` enthält über 5.000 amtliche Skitouren von [swisstopo und SAC](https://data.geo.admin.ch/collections/ch.swisstopo-karto.skitouren), mit SAC-Schwierigkeit und Link zur Beschreibung. Nutzung auch kommerziell erlaubt, die Quelle muss dabeistehen ([Bedingungen](https://www.swisstopo.admin.ch/ogd-conditions)). Rund 1.400 Routen aus fremden Quellen (Petzl-Stiftung, Alpenvereine, Topo-Verlag) sind ausgelassen, weil deren Rechte nicht geklärt sind. Höhen kommen aus dem Geländemodell.
- **Italien:** Pistenaufstiege stehen in der Liste mit Verbotshinweis und werden im Planer nicht vorgeschlagen.
- **Von Hand:** `tools/touren/von-hand.json`, bisher nur der Aufstieg unter der Gondel auf die Hohe Salve.
- **Neu bauen:** `tools/touren/README.md`. Neue Daten brauchen einen neuen Namen (`t2_`), weil `/data/` auf dem Gerät gespeichert bleibt.

## Konten

`account.js` bietet Anmeldung per E-Mail-Code und sichert Touren, Profil und Meldungen online (Supabase). Ohne Anmeldung bleibt alles auf dem Gerät. Solange `config.js` nicht ausgefüllt ist, erscheint keine Anmeldung. Einrichtung: [konto/EINRICHTEN.md](konto/EINRICHTEN.md).

## Abo und Gratis-Plätze

`abo.js` zeigt die Gratis-Plätze und später das Abo, `konto/abo.sql` zählt. Preise, Freimenge und Schalter stehen in `config.js` unter `abo`.

- **Die ersten 1.000:** Einen Platz bekommt, wer ein Konto und darin eine echte aufgenommene Tour hat. Die Nummer vergibt die Datenbank, sie gilt für beide Apps und dauerhaft. Ein gelöschtes Konto macht keinen Platz frei.
- **Wann etwas gesperrt ist:** Nur wenn alle Plätze vergeben sind, `verkauf` an ist und es `aboBuy(app)` gibt. Bei unbekanntem Stand bleibt alles offen.
- **Mit Abo:** mehr als zwei persönliche Routen im Monat, Runden für zwei Gruppen, PDF. Sicherheit (Lawinenlage, Warnungen, Notruf, Karte ohne Netz) wird nie gesperrt.
- **Fehlt noch:** das Bezahlen. `aboBuy` muss den Kauf bei Apple oder Google starten, und ein Server muss ihn prüfen und in `subs` eintragen. Die App selbst darf dort nicht schreiben.
- **Preise im Jahr:** eine App 19,99 €, beide Apps 29,99 € (150 %), Familie 59,99 € für beide Apps und 5 Personen.
- **Familienabo:** In `subs` steht beim Käufer `family`. Er lädt bis zu 4 Personen per Link ein, jede nutzt ihr eigenes Konto. Entfernt er jemanden, gilt der alte Link nicht mehr. In den App Stores als normales Abo anlegen, ohne die Familienfreigabe von Apple, denn die Plätze zählt unsere Datenbank.
- **Nur Jahresabos:** Ein Jahresabo verlängert sich wieder zu Beginn der nächsten Saison, ein Halbjahresabo mitten im Sommer.
- Die Freimenge zählt das Gerät, sie lässt sich also umgehen.

## Online stellen

Cloudflare Workers liefert beide Apps im Gratis-Tarif aus, eingestellt in `wrangler.jsonc`. Jede Änderung auf `main` baut Cloudflare selbst (`npx wrangler deploy`). `tools/bauen.mjs` legt dabei in `dist/` nur ab, was öffentlich sein darf. `tests`, `tools`, `handy`, `konto` und Markdown-Dateien bleiben draußen.

Grenzen im Gratis-Tarif: 20.000 Dateien, 25 MiB je Datei, 3.000 Bauminuten im Monat. Das Skript bricht bei zu vielen oder zu großen Dateien ab.

## Test

`node tests/cloudflare.cjs` prüft beide Apps so, wie Cloudflare sie ausliefert.

`node tests/apps.cjs` prüft die Aufteilung in zwei Apps, Weiterleitung von Links und Übernahme bisheriger Daten.

`node tests/track.cjs` prüft Pausen und Tempo mit nachgestellten Skitagen.

`node tests/lawine.cjs` prüft Lawinenstufen, Ausfälle des Berichts und Meldungen.

`node tests/planung.cjs` prüft die Planung nach Datum: Abraten, Alternativen, Ausfälle der Vorhersage, vorgemerkte Touren.

`node tests/offen.cjs` prüft offene, geschlossene und unbekannte Pisten, alte Meldungen und den Neuschnee-Hinweis.

`node tests/sperren.cjs` prüft Klammen, Öffnungszeiten, Schweizer Sperren, Schnee und Umwege.

`node tests/touren.cjs` prüft Daten und Anzeige der Skitouren-Aufstiege.

`node tests/pruefung.cjs` prüft Fälle aus der großen Prüfrunde: jedes Skigebiet für jedes Können, geteilte Links, Datenschutz, Ausfall des GPS.

`node tests/zurueck.cjs` prüft die Zurück-Taste, den Hinweis bei fehlender Hangneigung, beschädigte Daten und den Fragebogen.

`node tests/vergleich.cjs` prüft Funde aus dem Vergleichstest: Höhenmeter, Kürzen, Notruf-Position, Gefahrenwarnung, Steilheit nicht geladen, Karte nach einem Funkloch.

`node tests/smoke.cjs` prüft die wichtigsten Abläufe in Handygröße (braucht Playwright mit Chromium).

`node tests/konto.cjs` prüft Anmeldung, Abgleich, Freunde und Wettbewerbe gegen eine echte Postgres-Datenbank, die Anmeldung von Supabase ist dabei nachgebaut.
