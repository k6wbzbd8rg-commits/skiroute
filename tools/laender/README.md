# Weitere Länder und Verzeichnis der Gebiete

Ergänzt den ersten Datenbestand (`c_*.json`, `places.json`) um Slowakei, Ungarn und Lücken in den übrigen Ländern, zum Beispiel den Jura. Braucht Python mit `numpy`, `pillow`, `pyarrow`, `shapely`. In einem leeren Arbeitsordner `W`:

1. `python3 APP/tools/laender/holen.py` lädt die Rohdaten (Overture, aus OpenStreetMap).
2. `python3 APP/tools/laender/daten.py APP` schreibt neue Kacheln (`c_*`), Ergänzungen zu vorhandenen (`z1_*`), `places-2.json`, `cells-2.json` und fehlende Höhen- und Hangkacheln. Ausgangspunkt ist immer `places.json`, sie bleibt deshalb liegen.
3. Aufstiege neu rechnen, siehe `../touren/README.md`. Das schreibt `t2_*`, aber nur Ziele, die es in `t1_*` noch nicht gibt. Für `strassen.py` gibt es die Streifen 0 bis 5.
4. `python3 APP/tools/laender/gebiete.py APP` schreibt `gebiete-1.json`: alle Skigebiete (zusammenhängende Lifte und Pisten) und Tourenorte nach Land.

Namen kommen aus OpenStreetMap, sonst vom größten Ort. Falsche oder unklare Namen in `namen.json` berichtigen: Name, Mitte, Umkreis in Metern, kleinste Liftlänge in Metern. Die Hütten der Slowakei stehen in `huetten.json`. Nach jeder Änderung an Daten, die schon online waren, die Nummer im Dateinamen erhöhen.

**Slowakei:** Regeln für Skitouren nach der [Besucherordnung des Nationalparks Niedere Tatra](https://www.napant.sk/wp-content/uploads/2018/03/poriadok-NAPANT-EN.pdf) und den [Regeln für Jasná](https://www.jasna.sk/fileadmin/resort_upload/jasna/Hory/Lyzovacka/Bezpecny_skialpinizmus/RULES_OF_THE_COMPANY_TMR_a.s._FOR_ALPINE_SKI_TOURERS_MOVING_ON_SKI_SLOPES_AND_TRAILS.pdf), gelesen am 2. Januar 2027. Einmal im Jahr prüfen.
