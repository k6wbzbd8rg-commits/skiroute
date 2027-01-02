# Konten einschalten

Dauer: etwa 30 bis 45 Minuten, einmalig. Am besten am Computer.
Bis alles fertig ist, zeigt die App keine Anmeldung, und niemand merkt etwas.

**Was es kostet:** Beides ist zum Start kostenlos. Supabase erlaubt gratis bis 500 MB Daten und 50.000 aktive Nutzer im Monat. Wird die Datenbank eine Woche gar nicht benutzt, pausiert Supabase sie, und du musst sie im Dashboard wieder starten. Ohne Pause kostet es ab 25 $ im Monat.

## 1. Datenspeicher anlegen (Supabase)

1. Geh auf https://supabase.com und lege ein Konto an.
2. Klick auf **New project**. Name: `skiroute`. Region: **Frankfurt (EU)**. Das Datenbank-Passwort notierst du dir an einem sicheren Ort. Gib es niemandem, auch nicht mir.
3. Warte, bis das Projekt fertig ist, und öffne links den **SQL Editor**.
4. Füge den ganzen Inhalt von [datenbank.sql](datenbank.sql) ein und klick auf **Run**. Es soll „Success“ erscheinen.
5. Mach dasselbe danach mit [abo.sql](abo.sql). Damit zählt die App die ersten 1.000 Nutzer, die alles dauerhaft kostenlos bekommen.

## 2. E-Mail-Versand anlegen (Brevo)

Supabase selbst schickt E-Mails nur an dich, nicht an andere Nutzer. Deshalb braucht es Brevo.

1. Geh auf https://www.brevo.com und lege ein kostenloses Konto an.
2. Trag unter **Senders** die Absender-Adresse ein und bestätige sie. Nutzer können sie sehen, nimm also nicht unbedingt deine private Adresse.
3. Öffne **Settings**, dann **SMTP & API**, dann den Reiter **SMTP**, und klick auf **Generate SMTP key**. Lass das Fenster offen.

Mit einer Gmail- oder GMX-Adresse ersetzt Brevo den Absender durch eine eigene Adresse. Das funktioniert, aber der Code landet leichter im Spam. Besser wird es später mit einer eigenen Domain.

## 3. Beides verbinden (in Supabase)

1. Öffne **Authentication**, dann **Emails**, dann **SMTP Settings**, und schalte **Enable custom SMTP** ein.
2. Trag ein:
   - Sender email: deine Adresse aus Schritt 2, Sender name: `SkiRoute`
   - Host: `smtp-relay.brevo.com`, Port: `587`
   - Username: der Benutzername, den Brevo neben dem SMTP-Schlüssel anzeigt
   - Password: der SMTP-Schlüssel von Brevo
3. Speichern. Danach unter **Emails** bei den Vorlagen **Confirm sign up** und **Magic link** jeweils den Betreff und den Text ersetzen:

   Betreff: `Dein SkiRoute-Code`

   ```html
   <h2>Dein Code für SkiRoute</h2>
   <p style="font-size:28px;letter-spacing:4px"><b>{{ .Token }}</b></p>
   <p>Gib ihn in der App ein. Er gilt eine Stunde. Wenn du keinen Code wolltest, ignoriere diese E-Mail.</p>
   ```

Am Anfang gehen höchstens 30 E-Mails pro Stunde hinaus. Das lässt sich unter **Rate Limits** erhöhen.

## 4. Diese fünf Angaben brauche ich

- die Projekt-Adresse (sieht aus wie `https://abcdefgh.supabase.co`)
- den **Publishable key** (beginnt mit `sb_publishable_`), beides unter **Settings**, **API Keys**
- für Impressum und Datenschutz: Name, Postanschrift und E-Mail-Adresse. **Diese drei sind danach öffentlich im Internet zu sehen.**

Die ersten zwei sind nicht geheim. **Niemals weitergeben:** den Secret key (`sb_secret_…`), das Datenbank-Passwort und den SMTP-Schlüssel.

Die Angaben kommen in `config.js`. Danach testen wir mit einer echten E-Mail, bevor die Anmeldung für alle sichtbar wird.

## 5. Vor dem Start prüfen

- Lies `recht.html` durch. Der Text ist ein Entwurf und keine Rechtsberatung. Lass ihn am besten prüfen.
- Schließe bei Supabase und Brevo den Vertrag zur Auftragsverarbeitung (DPA) ab, beide bieten ihn an.
