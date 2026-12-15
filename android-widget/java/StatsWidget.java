package fr.letterboxdstats.app;

import android.app.PendingIntent;
import android.appwidget.AppWidgetManager;
import android.appwidget.AppWidgetProvider;
import android.content.ComponentName;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.net.Uri;
import android.view.View;
import android.widget.RemoteViews;
import java.util.Calendar;
import java.util.Locale;
import java.util.Random;
import org.json.JSONArray;
import org.json.JSONObject;

// Widget de l'écran d'accueil : série de jours, films du mois et de l'année, Top 500, dernier film, idée pour ce soir.
// Les données viennent de l'appli (WidgetBridge) ; le mois en cours est choisi ici, au moment de l'affichage.
public class StatsWidget extends AppWidgetProvider {
    static final String PREFS = "lbx_widget";
    static final String REROLL = "fr.letterboxdstats.app.WIDGET_REROLL";
    static final String[] MONTHS = {"janvier", "février", "mars", "avril", "mai", "juin", "juillet", "août", "septembre", "octobre", "novembre", "décembre"};

    @Override
    public void onUpdate(Context c, AppWidgetManager m, int[] ids) {
        for (int id : ids) m.updateAppWidget(id, build(c));
    }

    @Override
    public void onReceive(Context c, Intent i) {
        super.onReceive(c, i);
        if (REROLL.equals(i.getAction())) {
            SharedPreferences p = c.getSharedPreferences(PREFS, Context.MODE_PRIVATE);
            int n = ideasCount(p);
            if (n > 0) {
                int cur = p.getInt("idea", -1), next = new Random().nextInt(n);
                if (n > 1 && next == cur) next = (next + 1) % n;
                p.edit().putInt("idea", next).apply();
            }
            refreshAll(c);
        }
    }

    static int ideasCount(SharedPreferences p) {
        try {
            JSONArray a = new JSONObject(p.getString("data", "{}")).optJSONArray("ideas");
            return a == null ? 0 : a.length();
        } catch (Exception e) {
            return 0;
        }
    }

    static void refreshAll(Context c) {
        AppWidgetManager m = AppWidgetManager.getInstance(c);
        int[] ids = m.getAppWidgetIds(new ComponentName(c, StatsWidget.class));
        for (int id : ids) m.updateAppWidget(id, build(c));
    }

    static String stars(double r) {
        StringBuilder s = new StringBuilder();
        for (int k = 0; k < (int) Math.floor(r); k++) s.append('★');
        if (r % 1 != 0) s.append('½');
        return s.toString();
    }

    // Série de jours d'affilée. L'appli envoie son état du jour (asOf) ; le widget en déduit l'état d'aujourd'hui,
    // même si l'appli n'a pas été rouverte : validée (orange), à prolonger (gris), ou cassée.
    static class Streak { int cur; boolean lit, alive, joker; } // lit : validée aujourd'hui ; joker : encore disponible

    static Streak state(JSONObject s, Calendar now) {
        Streak r = new Streak();
        if (s == null) return r;
        r.cur = s.optInt("cur");
        r.joker = s.optBoolean("jokerReady");
        int gap = daysSince(s.optString("asOf"), now);
        boolean done = s.optBoolean("today"); // dernier jour validé : asOf, sinon la veille
        int missed = gap <= 0 ? 0 : done ? gap - 1 : gap;
        r.lit = gap <= 0 && done;
        r.alive = r.cur > 0 && (missed == 0 || (missed == 1 && r.joker)); // un jour manqué : sauvé par le joker
        if (missed > 0) r.joker = false;
        return r;
    }

    static void streak(RemoteViews v, JSONObject s, Calendar now) {
        if (s == null) { v.setViewVisibility(R.id.w_streak, View.GONE); return; }
        Streak st = state(s, now);
        int cur = st.cur;
        boolean lit = st.lit, alive = st.alive;
        String t;
        if (lit) t = cur + (cur > 1 ? " jours" : " jour");
        else if (alive && cur > 0) t = cur + " · à prolonger";
        else t = "Lance ta série";
        v.setTextViewText(R.id.w_streak, t);
        v.setTextViewCompoundDrawablesRelative(R.id.w_streak, lit ? R.drawable.widget_flame : R.drawable.widget_flame_off, 0, 0, 0);
        v.setTextColor(R.id.w_streak, lit ? 0xFFFF8000 : 0xFF95A3B1);
        v.setViewVisibility(R.id.w_streak, View.VISIBLE);
    }

    static int daysSince(String ymd, Calendar now) {
        try {
            String[] p = ymd.split("-");
            Calendar a = Calendar.getInstance();
            a.clear();
            a.set(Integer.parseInt(p[0]), Integer.parseInt(p[1]) - 1, Integer.parseInt(p[2]), 12, 0);
            Calendar b = Calendar.getInstance();
            b.clear();
            b.set(now.get(Calendar.YEAR), now.get(Calendar.MONTH), now.get(Calendar.DAY_OF_MONTH), 12, 0);
            return (int) Math.round((b.getTimeInMillis() - a.getTimeInMillis()) / 86400000.0);
        } catch (Exception e) {
            return 0;
        }
    }

    static RemoteViews build(Context c) {
        RemoteViews v = new RemoteViews(c.getPackageName(), R.layout.widget_stats);
        SharedPreferences p = c.getSharedPreferences(PREFS, Context.MODE_PRIVATE);
        Calendar now = Calendar.getInstance();
        int month = now.get(Calendar.MONTH), year = now.get(Calendar.YEAR);
        String mk = String.format(Locale.ROOT, "%04d-%02d", year, month + 1);
        String yk = String.valueOf(year);
        try {
            JSONObject d = new JSONObject(p.getString("data", "{}"));
            JSONObject months = d.optJSONObject("months"), years = d.optJSONObject("years");
            int nm = months == null ? 0 : months.optInt(mk, 0);
            int ny = years == null ? 0 : years.optInt(yk, 0);
            v.setTextViewText(R.id.w_month, String.valueOf(nm));
            v.setTextViewText(R.id.w_month_lab, (nm > 1 ? "films" : "film") + " en " + MONTHS[month]);
            v.setTextViewText(R.id.w_year, String.valueOf(ny));
            v.setTextViewText(R.id.w_year_lab, "en " + yk);
            v.setTextViewText(R.id.w_top, d.isNull("top500") ? "–" : String.valueOf(d.optInt("top500")));
            streak(v, d.optJSONObject("streak"), now);

            JSONObject last = d.optJSONObject("last");
            if (last != null) {
                String t = "Dernier : " + last.optString("title");
                if (!last.isNull("rating")) t += "  " + stars(last.optDouble("rating"));
                v.setTextViewText(R.id.w_last, t);
            } else {
                v.setTextViewText(R.id.w_last, d.has("months") ? "Aucun film au journal pour l'instant" : "Ouvre l'appli pour connecter ton compte");
            }

            JSONArray ideas = d.optJSONArray("ideas");
            if (ideas != null && ideas.length() > 0) {
                int idx = p.getInt("idea", -1);
                if (idx < 0 || idx >= ideas.length()) {
                    idx = new Random().nextInt(ideas.length());
                    p.edit().putInt("idea", idx).apply();
                }
                JSONObject f = ideas.getJSONObject(idx);
                String t = f.optString("title");
                if (!f.isNull("year")) t += " (" + f.optInt("year") + ")";
                if (!f.isNull("runtime")) {
                    int rt = f.optInt("runtime");
                    t += String.format(Locale.ROOT, " · %d h %02d", rt / 60, rt % 60);
                }
                v.setTextViewText(R.id.w_idea, t);
                v.setTextViewText(R.id.w_idea_lab, "watchlist".equals(d.optString("ideasFrom")) ? "IDÉE POUR CE SOIR · WATCHLIST" : "IDÉE POUR CE SOIR · TOP 500");
                String slug = f.isNull("slug") ? "" : f.optString("slug");
                if (!slug.isEmpty()) {
                    Intent web = new Intent(Intent.ACTION_VIEW, Uri.parse("https://letterboxd.com/film/" + slug + "/"));
                    v.setOnClickPendingIntent(R.id.w_idea_box, PendingIntent.getActivity(c, 2, web, PendingIntent.FLAG_IMMUTABLE | PendingIntent.FLAG_UPDATE_CURRENT));
                }
                v.setViewVisibility(R.id.w_reroll, View.VISIBLE);
            } else {
                v.setTextViewText(R.id.w_idea, "Ta watchlist est vide");
                v.setViewVisibility(R.id.w_reroll, View.GONE);
            }
        } catch (Exception e) {
            v.setTextViewText(R.id.w_last, "Ouvre l'appli pour charger tes données");
        }
        Intent open = c.getPackageManager().getLaunchIntentForPackage(c.getPackageName());
        if (open != null) {
            v.setOnClickPendingIntent(R.id.w_root, PendingIntent.getActivity(c, 0, open, PendingIntent.FLAG_IMMUTABLE | PendingIntent.FLAG_UPDATE_CURRENT));
        }
        Intent rr = new Intent(c, StatsWidget.class).setAction(REROLL);
        v.setOnClickPendingIntent(R.id.w_reroll, PendingIntent.getBroadcast(c, 1, rr, PendingIntent.FLAG_IMMUTABLE | PendingIntent.FLAG_UPDATE_CURRENT));
        return v;
    }
}
