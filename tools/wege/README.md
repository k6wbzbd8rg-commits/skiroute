# Wanderwege neu bauen

Braucht Python mit `osmium`, `pyarrow`, `shapely`, `numpy`, `pillow` und etwa 3 GB Platz. In einem leeren Arbeitsordner ausführen, `W` ist dieser Ordner, `APP` das Repo:

1. `python3 $W/pbf.py` liest den Kopf der Planet-Datei und zeigt, wo Wege und Relationen beginnen. Vorher `SIZE` und `ET` (ETag) in `pbf.py` auf die aktuelle Datei setzen, danach `A` und `B` in `ways.py` und `A` in `rels.py`.
2. `python3 $W/rels.py` und `python3 $W/ways.py` holen Wanderrouten und Wegangaben.
3. `python3 $W/overture.py 0` bis `3` holt die Geometrie (Overture, aus OpenStreetMap). Höchstens zwei gleichzeitig, sonst reicht der Speicher nicht.
4. `python3 $W/auswahl.py APP` stellt fest, was in der App fehlt.
5. `python3 $W/bauen.py . APP` schreibt `data/w1_*.json`.
6. `python3 $W/klammen.py` gibt die Linien der Klammen für `gorges.js` aus.
