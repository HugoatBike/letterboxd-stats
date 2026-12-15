package fr.letterboxdstats.app;

import android.content.Context;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;

// Reçoit les données du widget depuis l'appli (JSON) et redessine les widgets de l'écran d'accueil.
@CapacitorPlugin(name = "WidgetBridge")
public class WidgetBridge extends Plugin {
    @PluginMethod
    public void update(PluginCall call) {
        String data = call.getString("data", "{}");
        Context c = getContext();
        c.getSharedPreferences(StatsWidget.PREFS, Context.MODE_PRIVATE).edit().putString("data", data).apply();
        StatsWidget.refreshAll(c);
        try { // série validée : le rappel affiché n'a plus lieu d'être
            if (StatsWidget.state(new org.json.JSONObject(data).optJSONObject("streak"), java.util.Calendar.getInstance()).lit) ReminderReceiver.cancel(c);
        } catch (Exception e) { /* données illisibles : on laisse */ }
        call.resolve();
    }
}
