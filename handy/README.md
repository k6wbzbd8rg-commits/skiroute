# Handy-App für iPhone und Android

Verpackt SkiRoute mit Capacitor. Oberfläche und Daten liegen in der App, sie startet deshalb auch ohne Netz. GipfelRoute lässt sich genauso bauen (`node www.mjs tour`), braucht für den Store aber eine eigene Kennung.

## Bauen

Node 24 oder neuer, für Android dazu JDK 21 und Android SDK, für iPhone ein Mac mit Xcode.

1. `npm ci`
2. `npm run bauen` baut `www/` und übernimmt es in `android/` und `ios/`. Nach jeder Änderung an der Web-App wiederholen.
3. Android zum Testen: `cd android && ./gradlew assembleDebug`. iPhone: `npx cap open ios`, dann in Xcode starten.

`node icons.cjs` erzeugt Symbole und Startbilder aus `icon.svg`.

## Feld auf dem Startbildschirm

`feld.js` (Hauptordner) legt einen kleinen Stand ab, gezeichnet wird er vom Handy: Android in `Feld.java`, `FeldWidget.java` und `res/layout/feld_*.xml`, iPhone in `ios/App/Feld`. Beide holen offene Pisten und Lawinenstufe auch bei geschlossener App nach und rechnen nach denselben Regeln. Wer eine Regel ändert, ändert sie in `feld.js`, `Feld.java` und `FeldStand.swift`.

- **Android prüfen:** `cd android && ./gradlew :app:testDebugUnitTest`, die Bilder liegen danach in `app/build/feld/`.
- **iPhone prüfen:** läuft bei jeder Änderung an `ios/` auf einem Mac von GitHub (`.github/workflows/iphone.yml`), samt Bildern und Probebau.
- **App-Gruppe:** Das Feld bekommt seinen Stand über `group.<Kennung>`. Sie steht in beiden `.entitlements`, `name.mjs` passt sie an. Im Apple-Entwicklerkonto muss sie für App und Feld eingeschaltet sein, mit automatischer Signierung macht Xcode das selbst.

## Vor dem ersten Hochladen

- **Name und Kennung:** `node name.mjs "Name" app.kennung`. Die Kennung lässt sich nach dem ersten Hochladen nicht mehr ändern. Bis dahin steht `app.vorlaeufig.skiroute` als Platzhalter drin.
- **Impressum:** `node ../tests/recht.cjs --fertig` muss durchlaufen.
- **Android:** Schlüssel zum Signieren anlegen und außerhalb des Repos sichern. In der Play Console den Vordergrunddienst „Standort“ begründen (Aufnahme der Tour bei gesperrtem Bildschirm, vom Nutzer gestartet).
- **iPhone:** Entwicklerkonto in Xcode auswählen. Privacy Manifest prüfen: Die App selbst sammelt keine Daten.
- **LiftRadar und Open-Meteo:** Vor Werbung, Abo oder Verkauf die Erlaubnis klären, siehe README im Hauptordner.

## Auf dem echten Handy prüfen

`node tests/handy.cjs` prüft die Anbindung mit nachgebauten Handy-Funktionen, mit `WWW=handy/www` davor die gebaute App. Auf einem echten Gerät bleibt zu testen: Aufnahme über eine Stunde mit gesperrtem Bildschirm, Akkuverbrauch, Ansagen mit Kopfhörern, GPX teilen, Start im Flugmodus.
