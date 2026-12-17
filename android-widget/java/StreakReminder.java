package fr.letterboxdstats.app;

import android.Manifest;
import android.content.Context;
import android.content.SharedPreferences;
import android.os.Build;
import androidx.core.app.NotificationManagerCompat;
import com.getcapacitor.JSObject;
import com.getcapacitor.PermissionState;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import com.getcapacitor.annotation.Permission;
import com.getcapacitor.annotation.PermissionCallback;

// Réglage du rappel du soir (activé ou non, heure). Le rappel lui-même est dans ReminderReceiver.
@CapacitorPlugin(name = "StreakReminder", permissions = @Permission(alias = "notif", strings = { Manifest.permission.POST_NOTIFICATIONS }))
public class StreakReminder extends Plugin {
    @PluginMethod
    public void get(PluginCall call) {
        Context c = getContext();
        SharedPreferences p = ReminderReceiver.prefs(c);
        call.resolve(new JSObject()
            .put("on", p.getBoolean("on", false) && NotificationManagerCompat.from(c).areNotificationsEnabled())
            .put("hour", p.getInt("hour", 20)).put("minute", p.getInt("minute", 0)));
    }

    @PluginMethod
    public void set(PluginCall call) {
        boolean ask = call.getBoolean("on", false) && Build.VERSION.SDK_INT >= 33 && getPermissionState("notif") != PermissionState.GRANTED;
        if (ask) requestPermissionForAlias("notif", call, "asked");
        else save(call);
    }

    @PermissionCallback
    private void asked(PluginCall call) { save(call); }

    private void save(PluginCall call) {
        Context c = getContext();
        boolean on = call.getBoolean("on", false);
        if (on && !NotificationManagerCompat.from(c).areNotificationsEnabled()) {
            call.reject(StatsWidget.en(c) ? "Notifications are blocked for this app. Allow them in Android settings, then try again." : "Les notifications sont bloquées pour cette appli. Autorise-les dans les réglages d’Android, puis réessaie.");
            return;
        }
        int hour = Math.max(0, Math.min(23, call.getInt("hour", 20))), minute = Math.max(0, Math.min(59, call.getInt("minute", 0)));
        ReminderReceiver.prefs(c).edit().putBoolean("on", on).putInt("hour", hour).putInt("minute", minute).apply();
        ReminderReceiver.schedule(c);
        get(call);
    }
}
