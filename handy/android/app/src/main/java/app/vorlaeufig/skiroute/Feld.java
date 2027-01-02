package app.vorlaeufig.skiroute;

import java.time.Instant;
import java.time.LocalDate;
import java.time.OffsetDateTime;
import java.time.ZoneId;
import java.time.ZonedDateTime;
import java.util.Iterator;
import org.json.JSONArray;
import org.json.JSONException;
import org.json.JSONObject;

/**
 * Was im Feld auf dem Startbildschirm steht. Ohne Oberfläche und ohne Netz, damit es sich prüfen lässt (FeldTest).
 * Gleiche Regeln wie status.js und safety.js und wie FeldStand.swift auf dem iPhone: Veraltetes wird nie als aktuell gezeigt.
 */
final class Feld {

    static final ZoneId ALPEN = ZoneId.of("Europe/Vienna");
    static final long STUNDE = 3600000L;
    static final String LIFTRADAR = "https://liftradar.eu/", LAWINEN = "https://static.avalanche.report/eaws_bulletins/";

    enum Art { AUS, LEER, GEBIET, UNTERWEGS, LAWINE }

    private Feld() {}

    static JSONObject lesen(String json) {
        try { return json == null ? new JSONObject() : new JSONObject(json); } catch (JSONException e) { return new JSONObject(); }
    }

    static Art art(JSONObject s, long now) {
        if (!s.optBoolean("on")) return Art.AUS;
        String mode = s.optString("mode", "auto");
        if (!mode.equals("area") && s.optJSONObject("rec") != null && now - s.optJSONObject("rec").optLong("at") < 3 * STUNDE) return Art.UNTERWEGS;
        if (s.optString("app").equals("tour")) return s.optJSONObject("law") != null ? Art.LAWINE : Art.LEER;
        return s.optJSONObject("area") != null ? Art.GEBIET : Art.LEER;
    }

    /** Meldung von LiftRadar: ab 10 Uhr muss sie von heute sein, davor zählt auch die letzte von gestern. */
    static boolean aktuell(long ms, long now) {
        if (ms <= 0 || now - ms > 24 * STUNDE) return false;
        ZonedDateTime n = Instant.ofEpochMilli(now).atZone(ALPEN);
        return Instant.ofEpochMilli(ms).atZone(ALPEN).toLocalDate().equals(n.toLocalDate()) || n.getHour() < 10;
    }

    /** Berichte gelten von 17 Uhr bis 17 Uhr und heißen nach dem Tag, an dem sie enden. */
    static LocalDate lawTag(long now) {
        ZonedDateTime n = Instant.ofEpochMilli(now).atZone(ALPEN);
        return n.getHour() >= 17 ? n.toLocalDate().plusDays(1) : n.toLocalDate();
    }

    static boolean abends(long now) { return Instant.ofEpochMilli(now).atZone(ALPEN).getHour() >= 17; }

    /** 0 heißt: unbekannt. */
    static int lawStufe(JSONObject law, long now) {
        int lv = law.optInt("lv");
        return lawTag(now).toString().equals(law.optString("day")) && lv >= 1 && lv <= 5 ? lv : 0;
    }

    static long zeit(String iso) {
        try { return OffsetDateTime.parse(iso).toInstant().toEpochMilli(); } catch (RuntimeException e) { return 0; }
    }

    /** Neue Meldung von LiftRadar übernehmen. r: Eintrag aus der Übersicht, d: Einzelmeldungen oder null. Gezählt wird wie in feldAreaOf (feld.js). */
    static boolean gebiet(JSONObject area, JSONObject r, JSONObject d, long now) throws JSONException {
        long upd = d == null ? 0 : zeit(d.optString("updated_at")), got = d == null ? 0 : zeit(d.optString("fetched_at"));
        boolean nutzbar = d != null && aktuell(got, now) && !(upd > 0 && now - upd >= 30 * STUNDE);
        boolean summen = aktuell(zeit(r.optString("checked_at")), now) && (d == null || nutzbar);
        boolean einzeln = nutzbar && (laenge(d, "slopes") > 0 || laenge(d, "lifts") > 0);
        if (!summen && !einzeln) return false;
        area.put("runs", zahl(einzeln ? d.optJSONArray("slopes") : null, summen ? r.optJSONObject("slopes") : null));
        area.put("lifts", zahl(einzeln ? d.optJSONArray("lifts") : null, summen ? r.optJSONObject("lifts") : null));
        JSONObject snow = r.optJSONObject("snow");
        double cm = summen && snow != null ? snow.optDouble("fresh_cm", 0) : 0;
        area.put("snow", cm > 0 ? (Object) Math.round(cm) : JSONObject.NULL);
        long chk = einzeln ? got : zeit(r.optString("checked_at"));
        area.put("chk", chk).put("at", einzeln && upd > 0 ? upd : chk);
        return true;
    }

    private static int laenge(JSONObject d, String k) { JSONArray a = d.optJSONArray(k); return a == null ? 0 : a.length(); }

    private static Object zahl(JSONArray list, JSONObject sum) {
        int open = 0, known = 0;
        for (int i = 0; list != null && i < list.length(); i++) {
            JSONObject x = list.optJSONObject(i);
            String st = x == null ? "unknown" : x.optString("status");
            if (st.equals("unknown")) continue;
            known++;
            if (st.equals("open")) open++;
        }
        if (known > 0) return new JSONArray().put(open).put(known);
        if (sum != null && sum.optInt("total") > 0 && !sum.isNull("open")) return new JSONArray().put(sum.optInt("open")).put(sum.optInt("total"));
        return JSONObject.NULL;
    }

    /** Höchste Stufe in allen Regionen, die am Ort zählen. Fehlt die eigene Region, gibt es keine Angabe (0). */
    static int stufe(JSONObject ratings, JSONObject law) {
        JSONObject m = ratings == null ? null : ratings.optJSONObject("maxDangerRatings");
        if (m == null) return 0;
        int top = 0;
        boolean eigene = false;
        for (Iterator<String> it = m.keys(); it.hasNext(); ) {
            String k = it.next(), id = k.split(":")[0];
            int v = m.optInt(k);
            if (v < 1 || v > 5 || !hat(law.optJSONArray("ids"), id)) continue;
            top = Math.max(top, v);
            if (id.equals(law.optString("home"))) eigene = true;
        }
        return eigene ? top : 0;
    }

    private static boolean hat(JSONArray a, String id) {
        for (int i = 0; a != null && i < a.length(); i++) if (id.equals(a.optString(i))) return true;
        return false;
    }
}
