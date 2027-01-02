# Skitouren-Aufstiege neu bauen

Braucht Node und Python mit `numpy`, `pillow`, `pyarrow`, `shapely`. `W` ist ein leerer Arbeitsordner, die Python-Skripte dort starten:

1. `python3 APP/tools/touren/dem.py` legt das Höhenmodell der App als eine Datei ab.
2. `python3 APP/tools/touren/orte.py` und `strassen.py 0` bis `5` (höchstens zwei gleichzeitig) holen Orte und Straßen von Overture. Die Version (`release/…`) vorher aktualisieren.
3. `node APP/tools/touren/bauen.mjs W 0 4` bis `3 4` rechnet die Aufstiege, vier Teile gleichzeitig, etwa 20 Sekunden.
4. `node APP/tools/touren/verpacken.mjs W` wirft Doppeltes weg und schreibt `data/t2_*.json` (Ziele aus `t1_*` bleiben, wie sie sind, damit geteilte Links gelten).

Wie gesucht wird: Pisten und Skitouren werden zu einem Netz verbunden. Startpunkte sind die tiefsten Stellen, bei Pisten nur nahe einer Straße. Ziele sind Gipfel, Bergstationen und Enden von Skitouren. Je Start und Ziel gibt es den direkten Weg, einen möglichst blauen, einen möglichst roten und bis zu zwei weitere. Wege mit viel Gegenabstieg oder großen Umwegen fallen weg.

**Schweiz** (jedes Jahr im November neu): `ski_routes_2056.gpkg` von data.geo.admin.ch laden, im Arbeitsordner `hoehe12.py`, dann `schweiz.py ski_routes_2056.gpkg` starten. Das schreibt `data/s1_*.json` und blendet dieselben Touren aus OpenStreetMap aus. Bei neuen Daten den Namen auf `s2_` erhöhen (auch `TOUR_SETS` in `tours.js`).
