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

Fahren zwei Gruppen mit unterschiedlichem Können, sucht `planGroups` für jede eine Runde, die sich zur ähnlichen Zeit an einer Hütte oder Bergstation treffen (höchstens 30 min Wartezeit).

## Teilen, Freunde und Rangliste

`share.js` kommt ohne Server aus. Alles steckt im Link hinter `#s=`:

- **Geplante Route:** nur die Angaben aus dem Fragebogen. Das Handy des Empfängers rechnet dieselbe Route neu aus und meldet, wenn sie abweicht. Änderungen an `planner.js` oder an den Daten können alte Links verändern.
- **Vorhandene Tour:** Bereich, OpenStreetMap-Id und Startpunkt.
- **Einladung:** Name und Saison-Summen, keine Orte. Der Stand von Freunden ändert sich nur mit einem neuen Link.

Tempo zählt in der Rangliste absichtlich nicht, simulierte Touren auch nicht.
