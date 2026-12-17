package fr.letterboxdstats.app;

import android.app.AlarmManager;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.os.Build;
import androidx.core.app.NotificationCompat;
import java.util.Calendar;
import org.json.JSONObject;

// Rappel du soir : à l'heure choisie, prévient si la série n'est pas encore validée aujourd'hui.
// Réveillé par Android même si l'appli est fermée ; reprogrammé après un redémarrage ou une mise à jour.
public class ReminderReceiver extends BroadcastReceiver {
    static final String CHECK = "fr.letterboxdstats.app.STREAK_CHECK", CHANNEL = "serie";
    static final int ID = 1;

    static SharedPreferences prefs(Context c) { return c.getSharedPreferences("reminder", Context.MODE_PRIVATE); }

    @Override
    public void onReceive(Context c, Intent i) {
        if (CHECK.equals(i.getAction()) && prefs(c).getBoolean("on", false)) check(c);
        schedule(c);
    }

    static void schedule(Context c) {
        AlarmManager am = (AlarmManager) c.getSystemService(Context.ALARM_SERVICE);
        PendingIntent soon = alarm(c, 3), idle = alarm(c, 5);
        SharedPreferences p = prefs(c);
        if (!p.getBoolean("on", false)) { am.cancel(soon); am.cancel(idle); cancel(c); return; }
        Calendar t = Calendar.getInstance();
        t.set(Calendar.HOUR_OF_DAY, p.getInt("hour", 20));
        t.set(Calendar.MINUTE, p.getInt("minute", 0));
        t.set(Calendar.SECOND, 0);
        t.set(Calendar.MILLISECOND, 0);
        if (t.getTimeInMillis() <= System.currentTimeMillis()) t.add(Calendar.DAY_OF_MONTH, 1);
        // Sans autorisation spéciale, aucune alarme n'est à la minute. Deux complémentaires : l'une arrive dans les 10 minutes
        // si le téléphone est actif, l'autre passe même s'il est en veille profonde (mais jusqu'à une heure après).
        // La première qui sonne reprogramme les deux pour le lendemain : un seul rappel par jour.
        am.setWindow(AlarmManager.RTC_WAKEUP, t.getTimeInMillis(), 10 * 60 * 1000L, soon);
        am.setAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, t.getTimeInMillis(), idle);
    }

    static PendingIntent alarm(Context c, int code) {
        return PendingIntent.getBroadcast(c, code, new Intent(c, ReminderReceiver.class).setAction(CHECK), PendingIntent.FLAG_IMMUTABLE | PendingIntent.FLAG_UPDATE_CURRENT);
    }

    static void check(Context c) {
        try {
            String data = c.getSharedPreferences(StatsWidget.PREFS, Context.MODE_PRIVATE).getString("data", "{}");
            StatsWidget.Streak s = StatsWidget.state(new JSONObject(data).optJSONObject("streak"), Calendar.getInstance());
            if (s.lit || !s.alive || s.cur < 1) return; // déjà validée, ou rien à sauver
            if (StatsWidget.en(c)) notify(c, "Your " + s.cur + "-day streak is at risk",
                "Watch a film, take a quiz or do 10 duels before midnight" + (s.joker ? ", or this week's joker gets used." : ", or it resets to zero.")
                + " Already logged a film on Letterboxd? Open the app to count it.");
            else notify(c, "Ta série de " + s.cur + (s.cur > 1 ? " jours" : " jour") + " est en danger",
                "Regarde un film, fais un quiz ou 10 duels avant minuit" + (s.joker ? ", sinon ton joker de la semaine y passe." : ", sinon elle repart à zéro.")
                + " Film déjà noté sur Letterboxd ? Ouvre l’appli pour le compter.");
        } catch (Exception e) { /* pas encore de données : rien à rappeler */ }
    }

    static void notify(Context c, String title, String text) {
        NotificationManager nm = (NotificationManager) c.getSystemService(Context.NOTIFICATION_SERVICE);
        if (Build.VERSION.SDK_INT >= 26) nm.createNotificationChannel(new NotificationChannel(CHANNEL, StatsWidget.en(c) ? "Streak reminder" : "Rappel de la série", NotificationManager.IMPORTANCE_DEFAULT));
        Intent open = new Intent(c, MainActivity.class).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_SINGLE_TOP);
        nm.notify(ID, new NotificationCompat.Builder(c, CHANNEL)
            .setSmallIcon(R.drawable.notif_flame).setColor(0xFFFF8000)
            .setContentTitle(title).setContentText(text).setStyle(new NotificationCompat.BigTextStyle().bigText(text))
            .setContentIntent(PendingIntent.getActivity(c, 4, open, PendingIntent.FLAG_IMMUTABLE | PendingIntent.FLAG_UPDATE_CURRENT))
            .setAutoCancel(true).build());
    }

    static void cancel(Context c) { ((NotificationManager) c.getSystemService(Context.NOTIFICATION_SERVICE)).cancel(ID); }
}
