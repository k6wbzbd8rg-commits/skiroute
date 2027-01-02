package app.vorlaeufig.skiroute;

import android.app.PendingIntent;
import android.appwidget.AppWidgetManager;
import android.appwidget.AppWidgetProvider;
import android.content.ComponentName;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.content.res.Configuration;
import android.graphics.Bitmap;
import android.graphics.Canvas;
import android.graphics.Color;
import android.graphics.DashPathEffect;
import android.graphics.Paint;
import android.graphics.Path;
import android.os.Build;
import android.os.Bundle;
import android.util.SizeF;
import android.view.View;
import android.widget.RemoteViews;
import java.io.ByteArrayOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.net.HttpURLConnection;
import java.net.URL;
import java.util.LinkedHashMap;
import java.util.Map;
import org.json.JSONArray;
import org.json.JSONException;
import org.json.JSONObject;

/** Feld auf dem Startbildschirm, klein (2x2) und breit (4x2). Den Stand liefert feld.js, alle 30 Minuten holt es Pisten und Lawinenlage selbst nach. */
public class FeldWidget extends AppWidgetProvider {

    private static final Object SPERRE = new Object();

    static SharedPreferences speicher(Context c) { return c.getSharedPreferences("feld", Context.MODE_PRIVATE); }

    static int[] ids(Context c) { return AppWidgetManager.getInstance(c).getAppWidgetIds(new ComponentName(c, FeldWidget.class)); }

    static void ablegen(Context c, String json) {
        synchronized (SPERRE) { speicher(c).edit().putString("stand", json).commit(); }
        zeichnen(c, ids(c));
    }

    @Override
    public void onUpdate(Context c, AppWidgetManager m, int[] ids) {
        zeichnen(c, ids);
        PendingResult fertig = goAsync();
        new Thread(() -> {
            try { if (nachholen(c)) zeichnen(c, ids(c)); } catch (Exception ignored) { } finally { if (fertig != null) fertig.finish(); }
        }).start();
    }

    @Override
    public void onAppWidgetOptionsChanged(Context c, AppWidgetManager m, int id, Bundle o) { zeichnen(c, new int[] { id }); }

    /* ---------- Nachholen ---------- */

    private static boolean nachholen(Context c) throws JSONException {
        String vorher = speicher(c).getString("stand", null);
        JSONObject s = Feld.lesen(vorher), area = s.optJSONObject("area"), law = s.optJSONObject("law");
        if (!s.optBoolean("on")) return false;
        long now = System.currentTimeMillis();
        boolean neu = false;
        if (s.optString("app").equals("tour") && law != null) {
            String tag = Feld.lawTag(now).toString();
            int lv = Feld.stufe(holen(Feld.LAWINEN + tag + "/" + tag + ".ratings.json"), law);
            if (lv > 0) { law.put("lv", lv).put("day", tag); neu = true; }
        } else if (area != null) {
            JSONObject index = holen(Feld.LIFTRADAR + "json/index.json"), r = null;
            JSONArray l = index == null ? null : index.optJSONArray("resorts");
            for (int i = 0; l != null && i < l.length(); i++) if (area.optString("id").equals(l.getJSONObject(i).optString("id"))) r = l.getJSONObject(i);
            String det = r == null || r.isNull("details") ? "" : r.optString("details");
            if (r != null) neu = Feld.gebiet(area, r, det.matches("[\\w./-]+") ? holen(Feld.LIFTRADAR + det) : null, now);
        }
        if (!neu) return false;
        synchronized (SPERRE) { // hat die App inzwischen selbst einen Stand abgelegt, gilt der
            if (!vorher.equals(speicher(c).getString("stand", null))) return false;
            speicher(c).edit().putString("stand", s.toString()).commit();
        }
        return true;
    }

    private static JSONObject holen(String u) {
        HttpURLConnection h = null;
        try {
            h = (HttpURLConnection) new URL(u).openConnection();
            h.setConnectTimeout(4000);
            h.setReadTimeout(4000);
            if (h.getResponseCode() != 200) return null;
            ByteArrayOutputStream o = new ByteArrayOutputStream();
            try (InputStream in = h.getInputStream()) { byte[] b = new byte[16384]; for (int n; (n = in.read(b)) > 0; ) o.write(b, 0, n); }
            return new JSONObject(o.toString("UTF-8"));
        } catch (IOException | JSONException e) {
            return null;
        } finally {
            if (h != null) h.disconnect();
        }
    }

    /* ---------- Zeichnen ---------- */

    static void zeichnen(Context c, int[] ids) {
        if (ids == null || ids.length == 0) return;
        AppWidgetManager m = AppWidgetManager.getInstance(c);
        JSONObject s = Feld.lesen(speicher(c).getString("stand", null));
        long now = System.currentTimeMillis();
        for (int id : ids) {
            if (Build.VERSION.SDK_INT >= 31) {
                Map<SizeF, RemoteViews> v = new LinkedHashMap<>();
                v.put(new SizeF(110, 100), ansicht(c, s, now, false));
                v.put(new SizeF(250, 100), ansicht(c, s, now, true));
                m.updateAppWidget(id, new RemoteViews(v));
            } else {
                m.updateAppWidget(id, ansicht(c, s, now, m.getAppWidgetOptions(id).getInt(AppWidgetManager.OPTION_APPWIDGET_MIN_WIDTH, 250) >= 240));
            }
        }
    }

    static RemoteViews ansicht(Context c, JSONObject s, long now, boolean breit) {
        Feld.Art art = Feld.art(s, now);
        JSONObject tx = s.optJSONObject("tx") == null ? new JSONObject() : s.optJSONObject("tx");
        boolean tour = s.optString("app").equals("tour");
        int layout = art == Feld.Art.GEBIET ? (breit ? R.layout.feld_gebiet : R.layout.feld_gebiet_klein)
            : art == Feld.Art.UNTERWEGS ? (breit ? R.layout.feld_unterwegs : R.layout.feld_unterwegs_klein)
            : art == Feld.Art.LAWINE ? R.layout.feld_lawine : R.layout.feld_leer;
        Farben f = new Farben(c, new RemoteViews(c.getPackageName(), layout), s.optString("theme", "auto"), tour);
        RemoteViews v = f.v;
        f.grund(android.R.id.background);
        f.tinte(R.id.feld_kopf);
        v.setOnClickPendingIntent(android.R.id.background, oeffnen(c, null));
        if (art == Feld.Art.GEBIET) {
            JSONObject a = s.optJSONObject("area");
            boolean gilt = Feld.aktuell(a.optLong("chk"), now);
            JSONArray runs = gilt ? a.optJSONArray("runs") : null, lifts = gilt ? a.optJSONArray("lifts") : null;
            JSONArray zahl = runs;
            v.setTextViewText(R.id.feld_kopf, a.optString("name"));
            v.setTextViewText(R.id.feld_stand, gilt ? uhr(c, tx, a.optLong("at"), now) : "");
            f.grau(R.id.feld_stand);
            f.tinte(R.id.feld_zahl);
            f.grau(R.id.feld_text);
            v.setTextViewText(R.id.feld_zahl, zahl == null ? "–" : String.valueOf(zahl.optInt(0)));
            v.setTextViewText(R.id.feld_text, zahl == null ? tx.optString("none") : tx.optString("open").replace("{b}", String.valueOf(zahl.optInt(1))));
            v.setProgressBar(R.id.feld_balken, zahl == null ? 1 : Math.max(1, zahl.optInt(1)), zahl == null ? 0 : zahl.optInt(0), false);
            if (breit) {
                paar(f, R.id.feld_lifte_box, R.id.feld_lifte, R.id.feld_lifte_l, lifts == null ? null : String.valueOf(lifts.optInt(0)), tx.optString("lifts"));
                paar(f, R.id.feld_schnee_box, R.id.feld_schnee, R.id.feld_schnee_l, !gilt || a.isNull("snow") ? null : a.optInt("snow") + " " + tx.optString("cm", "cm"), tx.optString("snow"));
                v.setTextViewText(R.id.feld_plan, tx.optString("plan"));
                v.setOnClickPendingIntent(R.id.feld_plan, oeffnen(c, "plan"));
            }
        } else if (art == Feld.Art.UNTERWEGS) {
            JSONObject r = s.optJSONObject("rec");
            String ref = r.optString("ref"), dist = r.optString("dist"), hm = r.optString("hm");
            v.setTextViewText(R.id.feld_kopf, tx.optString("rec") + (breit ? " · " + zeit(c, r.optLong("at")) : ""));
            v.setTextViewText(R.id.feld_naechstes, tx.optString("next"));
            f.grau(R.id.feld_naechstes);
            v.setViewVisibility(R.id.feld_naechstes, r.has("ref") ? View.VISIBLE : View.GONE);
            v.setTextViewText(R.id.feld_name, r.optString("name"));
            f.tinte(R.id.feld_name);
            v.setViewVisibility(R.id.feld_nr_box, r.has("ref") ? View.VISIBLE : View.GONE);
            v.setTextViewText(R.id.feld_nr, ref);
            if (r.has("ref")) v.setInt(R.id.feld_nr_grund, "setColorFilter", farbe(r.optString("col"), 0xFF2563EB));
            if (breit) {
                paar(f, R.id.feld_dist_box, R.id.feld_dist, R.id.feld_dist_l, dist, tx.optString("dist"));
                paar(f, R.id.feld_hm_box, R.id.feld_hm, R.id.feld_hm_l, hm, r.optString("hmL"));
                JSONObject karte = r.optJSONObject("map");
                v.setViewVisibility(R.id.feld_karte, karte == null ? View.GONE : View.VISIBLE);
                f.flaeche(R.id.feld_karte);
                if (karte != null) v.setImageViewBitmap(R.id.feld_karte, karte(c, karte));
            } else {
                v.setTextViewText(R.id.feld_text, zeit(c, r.optLong("at")) + " · " + dist);
                f.grau(R.id.feld_text);
            }
        } else if (art == Feld.Art.LAWINE) {
            JSONObject l = s.optJSONObject("law");
            int lv = Feld.lawStufe(l, now);
            String bis = tx.optString(Feld.abends(now) ? "tomorrow" : "today");
            JSONArray namen = tx.optJSONArray("lv");
            v.setTextViewText(R.id.feld_kopf, tx.optString("law"));
            v.setTextViewText(R.id.feld_stufe, lv == 0 ? "?" : String.valueOf(lv));
            v.setTextColor(R.id.feld_stufe, lv == 0 || lv >= 4 ? Color.WHITE : 0xFF1C1300);
            v.setInt(R.id.feld_stufe_grund, "setColorFilter", new int[] { 0xFF64748B, 0xFFCCFF66, 0xFFFFFF00, 0xFFFF9900, 0xFFD90000, 0xFF7F1D1D }[lv]);
            v.setTextViewText(R.id.feld_name, lv == 0 ? tx.optString("unknown") : namen == null ? "" : namen.optString(lv - 1));
            v.setTextViewTextSize(R.id.feld_name, android.util.TypedValue.COMPLEX_UNIT_SP, breit ? 19 : 15);
            f.tinte(R.id.feld_name);
            v.setTextViewText(R.id.feld_text, l.optString("name") + "\n" + (lv == 0 ? tx.optString("lawNone") : bis));
            f.grau(R.id.feld_text);
        } else {
            String app = c.getString(R.string.app_name);
            v.setTextViewText(R.id.feld_kopf, app);
            String text = tx.optString(art == Feld.Art.AUS ? "off" : "pick");
            v.setTextViewText(R.id.feld_text, text.isEmpty() ? c.getString(R.string.feld_start) : text);
            f.tinte(R.id.feld_text);
        }
        return v;
    }

    private static void paar(Farben f, int box, int wert, int label, String w, String l) {
        f.v.setViewVisibility(box, w == null ? View.GONE : View.VISIBLE);
        if (w == null) return;
        f.v.setTextViewText(wert, w);
        f.v.setTextViewText(label, l);
        f.tinte(wert);
        f.grau(label);
    }

    private static String zeit(Context c, long ms) { return android.text.format.DateFormat.getTimeFormat(c).format(new java.util.Date(ms)); }

    private static String uhr(Context c, JSONObject tx, long ms, long now) {
        boolean heute = java.time.Instant.ofEpochMilli(ms).atZone(Feld.ALPEN).toLocalDate().equals(java.time.Instant.ofEpochMilli(now).atZone(Feld.ALPEN).toLocalDate());
        String t = heute ? zeit(c, ms) : android.text.format.DateUtils.formatDateTime(c, ms, android.text.format.DateUtils.FORMAT_SHOW_DATE | android.text.format.DateUtils.FORMAT_NUMERIC_DATE | android.text.format.DateUtils.FORMAT_NO_YEAR);
        return tx.optString("at", "{t}").replace("{t}", t);
    }

    private static int farbe(String s, int sonst) { try { return Color.parseColor(s); } catch (RuntimeException e) { return sonst; } }

    private static PendingIntent oeffnen(Context c, String ziel) {
        Intent i = new Intent(c, MainActivity.class).setAction(Intent.ACTION_MAIN).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_SINGLE_TOP);
        if (ziel != null) i.setAction("feld." + ziel).putExtra("feld", ziel); // eigene Aktion, sonst hielte Android beide für denselben Auftrag
        return PendingIntent.getActivity(c, 0, i, PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);
    }

    private static Bitmap karte(Context c, JSONObject k) {
        float d = Math.min(3, c.getResources().getDisplayMetrics().density), b = 112 * d, h = 126 * d, rand = 14 * d, g = b - 2 * rand, oy = (h - g) / 2;
        Bitmap bild = Bitmap.createBitmap((int) b, (int) h, Bitmap.Config.ARGB_8888);
        Canvas cv = new Canvas(bild);
        Paint p = new Paint(Paint.ANTI_ALIAS_FLAG);
        p.setStrokeCap(Paint.Cap.ROUND);
        p.setStrokeJoin(Paint.Join.ROUND);
        JSONArray lines = k.optJSONArray("lines");
        for (int pass = 0; pass < 2; pass++) for (int i = 0; lines != null && i < lines.length(); i++) { // Gefahrenes und Lifte zuerst, darüber die Pisten
            JSONObject l = lines.optJSONObject(i);
            String col = l.optString("c");
            if (col.isEmpty() != (pass == 0)) continue;
            JSONArray q = l.optJSONArray("p");
            Path w = new Path();
            for (int j = 0; j + 1 < q.length(); j += 2) { float x = rand + q.optInt(j) * g / 1000, y = oy + q.optInt(j + 1) * g / 1000; if (j == 0) w.moveTo(x, y); else w.lineTo(x, y); }
            p.setStyle(Paint.Style.STROKE);
            p.setColor(col.isEmpty() ? 0xFF8294AE : farbe(col, 0xFF3B74F0));
            p.setStrokeWidth((col.isEmpty() ? 2.5f : 4.5f) * d);
            p.setPathEffect(col.isEmpty() ? new DashPathEffect(new float[] { d, 5 * d }, 0) : null);
            cv.drawPath(w, p);
        }
        JSONArray pos = k.optJSONArray("pos");
        if (pos != null) {
            float x = rand + pos.optInt(0) * g / 1000, y = oy + pos.optInt(1) * g / 1000;
            p.setPathEffect(null);
            p.setStyle(Paint.Style.FILL);
            p.setColor(0x4DFF5A1F); cv.drawCircle(x, y, 12 * d, p);
            p.setColor(Color.WHITE); cv.drawCircle(x, y, 8 * d, p);
            p.setColor(0xFFFF5A1F); cv.drawCircle(x, y, 5.8f * d, p);
        }
        return bild;
    }

    /** Tag, Nacht oder wie das Handy. Bei „wie das Handy“ ab Android 12 als Verweis auf die Farbe, dann schaltet das Feld von selbst um. */
    private static final class Farben {

        final RemoteViews v;
        final boolean auto, nacht, tour;

        Farben(Context c, RemoteViews v, String theme, boolean tour) {
            this.v = v;
            this.tour = tour;
            auto = !theme.equals("light") && !theme.equals("dark");
            nacht = theme.equals("dark") || (auto && (c.getResources().getConfiguration().uiMode & Configuration.UI_MODE_NIGHT_MASK) == Configuration.UI_MODE_NIGHT_YES);
        }

        void tinte(int id) { text(id, R.color.feld_tinte, nacht ? 0xFFF1F5FB : 0xFF0F1A2E); }

        void grau(int id) { text(id, R.color.feld_grau, nacht ? 0xFFA3B1C9 : 0xFF52607A); }

        private void text(int id, int res, int fest) {
            if (auto && Build.VERSION.SDK_INT >= 31) v.setColor(id, "setTextColor", res); else v.setTextColor(id, fest);
        }

        void grund(int id) {
            v.setInt(id, "setBackgroundResource", tour ? (auto ? R.drawable.feld_grund_tour : nacht ? R.drawable.feld_grund_tour_nacht : R.drawable.feld_grund_tag) : auto ? R.drawable.feld_grund : nacht ? R.drawable.feld_grund_nacht : R.drawable.feld_grund_tag);
        }

        void flaeche(int id) { v.setInt(id, "setBackgroundResource", auto ? R.drawable.feld_flaeche : nacht ? R.drawable.feld_flaeche_nacht : R.drawable.feld_flaeche_tag); }
    }
}
