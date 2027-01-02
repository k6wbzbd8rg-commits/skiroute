package app.vorlaeufig.skiroute;

import static org.junit.Assert.assertEquals;
import static org.junit.Assert.assertFalse;
import static org.junit.Assert.assertTrue;

import android.content.Context;
import android.graphics.Bitmap;
import android.graphics.Canvas;
import android.graphics.Color;
import android.view.View;
import android.view.ViewGroup;
import android.widget.FrameLayout;
import android.widget.TextView;
import java.io.File;
import java.io.FileOutputStream;
import java.time.ZonedDateTime;
import org.json.JSONArray;
import org.json.JSONObject;
import org.junit.Test;
import org.junit.runner.RunWith;
import org.robolectric.RobolectricTestRunner;
import org.robolectric.RuntimeEnvironment;
import org.robolectric.annotation.Config;
import org.robolectric.annotation.GraphicsMode;

/** Prüft, was das Feld zeigt, und zeichnet es nach build/feld/*.png. Aufruf: ./gradlew :app:testDebugUnitTest */
@RunWith(RobolectricTestRunner.class)
@GraphicsMode(GraphicsMode.Mode.NATIVE)
@Config(sdk = 35, qualifiers = "de-rDE-w400dp-h800dp-xhdpi")
public class FeldTest {

    static long um(int tag, int h, int min) { return ZonedDateTime.of(2027, 1, tag, h, min, 0, 0, Feld.ALPEN).toInstant().toEpochMilli(); }

    static final String TX = "{'open':'von {b} Pisten offen','lifts':'Lifte','snow':'Neuschnee','plan':'Route für heute planen','rec':'Unterwegs','next':'Als Nächstes','dist':'Strecke','at':'Stand {t}','none':'Keine aktuelle Meldung','pick':'Öffne SkiRoute und such dein Skigebiet.','off':'Schalte das Feld in SkiRoute unter Profil ein.','cm':'cm','law':'Lawinenlage','lawNone':'Kein aktueller Bericht','unknown':'Unbekannt','today':'bis heute 17 Uhr','tomorrow':'bis morgen 17 Uhr','lv':['Gering','Mäßig','Erheblich','Groß','Sehr groß']}";

    static JSONObject stand(String mehr) throws Exception { return new JSONObject(("{'v':1,'on':true,'mode':'auto','tx':" + TX + "," + mehr + "}").replace('\'', '"')); }

    static String gebiet(long at) { return "'app':'ski','area':{'id':'skiwelt','name':'SkiWelt','runs':[193,224],'lifts':[82,83],'snow':12,'at':" + at + ",'chk':" + at + "}"; }

    static String fahrt(long at) { return "'rec':{'at':" + at + ",'ref':'42a','col':'#dc2626','name':'Brandstadl Talabfahrt','dist':'18 km','hm':'3.210 m','hmL':'bergab','map':{'lines':[{'c':'','p':[150,900,100,500,250,150,500,50]},{'c':'#dc2626','p':[500,50,750,200,900,450]},{'c':'#3b74f0','p':[900,450,600,800,150,900]}],'pos':[500,50]}}"; }

    static String lawine(int lv, String day) { return "'app':'tour','law':{'home':'AT-07-17','ids':['AT-07-17','AT-07-18'],'name':'Kitzbüheler Alpen Ost','lv':" + lv + ",'day':'" + day + "'}"; }

    @Test
    public void meldungenGeltenNurSolangeSieAktuellSind() {
        assertTrue(Feld.aktuell(um(2, 8, 20), um(2, 16, 0)));
        assertTrue("vor 10 Uhr zählt die letzte von gestern", Feld.aktuell(um(1, 13, 40), um(2, 9, 30)));
        assertFalse("ab 10 Uhr nicht mehr", Feld.aktuell(um(1, 13, 40), um(2, 10, 0)));
        assertFalse(Feld.aktuell(0, um(2, 9, 0)));
    }

    @Test
    public void lawinenstufeVerfaelltUm17Uhr() throws Exception {
        JSONObject law = stand(lawine(3, "2027-01-02")).getJSONObject("law");
        assertEquals(3, Feld.lawStufe(law, um(2, 16, 59)));
        assertEquals(0, Feld.lawStufe(law, um(2, 17, 0)));
        JSONObject m = new JSONObject("{\"maxDangerRatings\":{\"AT-07-17\":2,\"AT-07-17:high\":3,\"AT-07-18:low\":1,\"AT-07-1\":5,\"AT-07-170\":5}}");
        assertEquals("höchste Stufe, keine ähnlich heißende Region", 3, Feld.stufe(m, law));
        m.getJSONObject("maxDangerRatings").remove("AT-07-17"); m.getJSONObject("maxDangerRatings").remove("AT-07-17:high");
        assertEquals("eigene Region fehlt: unbekannt", 0, Feld.stufe(m, law));
    }

    @Test
    public void neueMeldungWirdGezaehlt() throws Exception {
        JSONObject a = new JSONObject("{\"id\":\"x\"}"), r = new JSONObject("{\"checked_at\":\"2027-01-02T13:43:26.772453+01:00\",\"slopes\":{\"open\":5,\"total\":9},\"lifts\":{\"open\":null,\"total\":4},\"snow\":{\"fresh_cm\":null}}");
        assertTrue(Feld.gebiet(a, r, null, um(2, 14, 0)));
        assertEquals("[5,9]", a.get("runs").toString());
        assertTrue(a.isNull("lifts") && a.isNull("snow"));
        JSONObject d = new JSONObject("{\"fetched_at\":\"2027-01-02T13:40:00+01:00\",\"slopes\":[{\"status\":\"open\"},{\"status\":\"closed\"},{\"status\":\"unknown\"}]}");
        assertTrue(Feld.gebiet(a, r, d, um(2, 14, 0)));
        assertEquals("[1,2]", a.get("runs").toString());
        assertFalse("alte Meldung ändert nichts", Feld.gebiet(a, r, d, um(3, 14, 0)));
    }

    @Test
    public void richtigeAnsicht() throws Exception {
        long jetzt = um(2, 14, 0);
        JSONObject s = stand(gebiet(um(2, 13, 40)) + "," + fahrt(um(2, 13, 50)));
        assertEquals(Feld.Art.UNTERWEGS, Feld.art(s, jetzt));
        assertEquals("vergessene Aufnahme", Feld.Art.GEBIET, Feld.art(s, um(2, 17, 0)));
        assertEquals(Feld.Art.GEBIET, Feld.art(s.put("mode", "area"), jetzt));
        assertEquals(Feld.Art.AUS, Feld.art(s.put("on", false), jetzt));
        assertEquals(Feld.Art.LEER, Feld.art(stand("'app':'ski'"), jetzt));
        assertEquals(Feld.Art.AUS, Feld.art(Feld.lesen(null), jetzt));
    }

    @Test
    public void zeichnet() throws Exception {
        java.util.TimeZone.setDefault(java.util.TimeZone.getTimeZone("Europe/Vienna"));
        long jetzt = um(2, 14, 0);
        String[][] l = { { "gebiet", gebiet(um(2, 13, 40)) }, { "gebiet-alt", gebiet(um(1, 13, 40)) }, { "unterwegs", "'app':'ski'," + fahrt(um(2, 13, 50)) }, { "lawine", lawine(3, "2027-01-02") }, { "lawine-alt", lawine(3, "2027-01-01") }, { "leer", "'app':'ski'" } };
        for (String thema : new String[] { "light", "dark" }) for (String[] x : l) for (boolean breit : new boolean[] { true, false }) {
            View v = bild(stand(x[1]).put("theme", thema), jetzt, breit, x[0] + (breit ? "-breit-" : "-klein-") + thema);
            String t = texte(v);
            if (x[0].equals("gebiet")) assertTrue(t, t.contains("193") && t.contains("von 224 Pisten offen") && t.contains("SkiWelt"));
            if (x[0].equals("gebiet-alt")) assertTrue(t, t.contains("Keine aktuelle Meldung") && !t.contains("193") && !t.contains("82"));
            if (x[0].equals("unterwegs")) assertTrue(t, t.contains("42a") && t.contains("Brandstadl") && t.contains(breit ? "3.210 m" : "13:50"));
            if (x[0].equals("lawine")) assertTrue(t, t.contains("3") && t.contains("Erheblich") && t.contains("bis heute 17 Uhr"));
            if (x[0].equals("lawine-alt")) assertTrue(t, t.contains("?") && t.contains("Unbekannt") && !t.contains("Erheblich"));
        }
    }

    private static String texte(View v) {
        if (v.getVisibility() != View.VISIBLE) return "";
        if (v instanceof TextView) return ((TextView) v).getText() + "|";
        StringBuilder s = new StringBuilder();
        if (v instanceof ViewGroup) for (int i = 0; i < ((ViewGroup) v).getChildCount(); i++) s.append(texte(((ViewGroup) v).getChildAt(i)));
        return s.toString();
    }

    private static View bild(JSONObject s, long jetzt, boolean breit, String name) throws Exception {
        Context c = RuntimeEnvironment.getApplication();
        float d = c.getResources().getDisplayMetrics().density;
        int b = (int) ((breit ? 338 : 158) * d), h = (int) (158 * d);
        View v = FeldWidget.ansicht(c, s, jetzt, breit).apply(c, new FrameLayout(c));
        v.measure(View.MeasureSpec.makeMeasureSpec(b, View.MeasureSpec.EXACTLY), View.MeasureSpec.makeMeasureSpec(h, View.MeasureSpec.EXACTLY));
        v.layout(0, 0, b, h);
        Bitmap bild = Bitmap.createBitmap(b, h, Bitmap.Config.ARGB_8888);
        Canvas cv = new Canvas(bild);
        cv.drawColor(Color.rgb(160, 176, 196));
        v.draw(cv);
        File f = new File("build/feld", name + ".png");
        f.getParentFile().mkdirs();
        try (FileOutputStream o = new FileOutputStream(f)) { bild.compress(Bitmap.CompressFormat.PNG, 100, o); }
        return v;
    }
}
