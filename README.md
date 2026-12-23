# SkiRoute

Touren-App für die Alpen: Skitouren, Ski, Wandern, Schneeschuh und Trailrunning.
Läuft als Web-App im Handy-Browser, mit echtem Standort, Karte, Satellit und 3D-Gelände.

Daten: © OpenStreetMap-Mitwirkende (ODbL). Karte: OpenFreeMap. Gelände: Mapzen/AWS Terrain Tiles. Satellit: Esri.

## Winter und Sommer

Die Sportarten sind in zwei Register geteilt: Winter (Ski & Snowboard, Skitour, Schneeschuh) und Sommer (Wandern, Trailrunning, Klettern). Die Zuordnung steht als `season` in `AREAS` in `app.js`. Beim Wechsel merkt sich die App die zuletzt gewählte Sportart je Register.

## Route für mich

`plan-ui.js` fragt Ort, Können, Dauer und Vorlieben ab, `planner.js` rechnet daraus eine Route (ohne Oberfläche, auch in Node ladbar):

- **Ski:** Lifte und Pisten werden zu einem Netz verbunden, daraus entsteht eine Rundtour mit Rückkehr zur Talstation.
- **Wandern, Trailrunning:** Rundwege auf markierten Wegen.
- **Skitour, Schneeschuh:** passende vorhandene Touren, keine eigenen Kombinationen (Lawinengefahr).

Ob Lifte und Pisten offen sind, ist nicht bekannt.
