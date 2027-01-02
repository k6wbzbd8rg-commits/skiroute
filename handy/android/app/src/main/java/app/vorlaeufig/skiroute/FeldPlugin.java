package app.vorlaeufig.skiroute;

import android.appwidget.AppWidgetManager;
import android.content.ComponentName;
import android.content.Context;
import android.content.Intent;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;

/** Verbindet feld.js mit dem Feld auf dem Startbildschirm. */
@CapacitorPlugin(name = "Feld")
public class FeldPlugin extends Plugin {

    private String offen;

    @Override
    public void load() { offen = nimm(getActivity().getIntent()); }

    @PluginMethod
    public void update(PluginCall call) {
        FeldWidget.ablegen(getContext(), call.getString("json", "{}"));
        call.resolve();
    }

    /** Android fragt selbst nach, bevor das Feld auf den Startbildschirm kommt. */
    @PluginMethod
    public void add(PluginCall call) {
        Context c = getContext();
        AppWidgetManager m = AppWidgetManager.getInstance(c);
        call.resolve(new JSObject().put("ok", m.isRequestPinAppWidgetSupported() && m.requestPinAppWidget(new ComponentName(c, FeldWidget.class), null, null)));
    }

    /** Wurde die App über einen Knopf im Feld geöffnet? */
    @PluginMethod
    public void opened(PluginCall call) {
        call.resolve(new JSObject().put("open", offen));
        offen = null;
    }

    @Override
    protected void handleOnNewIntent(Intent i) {
        String z = nimm(i);
        if (z != null) notifyListeners("open", new JSObject().put("open", z));
    }

    private static String nimm(Intent i) {
        String z = i == null ? null : i.getStringExtra("feld");
        if (z != null) i.removeExtra("feld");
        return z;
    }
}
