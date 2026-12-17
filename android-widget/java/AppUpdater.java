package fr.letterboxdstats.app;

import android.content.Context;
import android.content.Intent;
import android.content.pm.PackageInfo;
import android.content.pm.PackageManager;
import android.net.Uri;
import android.os.Build;
import android.provider.Settings;
import androidx.activity.result.ActivityResult;
import androidx.core.content.FileProvider;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.ActivityCallback;
import com.getcapacitor.annotation.CapacitorPlugin;
import java.io.File;
import java.io.FileOutputStream;
import java.io.InputStream;
import java.io.OutputStream;
import java.net.HttpURLConnection;
import java.net.URL;

// Mise à jour de l'appli : télécharge l'APK publié sur GitHub, le vérifie, puis ouvre l'installation d'Android.
// L'adresse est fixée ici : la page ne peut pas faire installer autre chose. Android vérifie en plus la signature.
@CapacitorPlugin(name = "AppUpdater")
public class AppUpdater extends Plugin {
    private static final String APK = "https://github.com/HugoatBike/letterboxd-stats/releases/download/android/Letterboxd-Stats.apk";
    private volatile boolean busy = false;

    private boolean en() { return StatsWidget.en(getContext()); }
    private File file() { return new File(getContext().getCacheDir(), "mise-a-jour.apk"); }

    @Override
    public void load() { file().delete(); } // reste d'une mise à jour précédente

    @PluginMethod
    public void install(PluginCall call) {
        if (busy) { call.reject(en() ? "Update already in progress." : "Mise à jour déjà en cours."); return; }
        if (allowed()) { download(call); return; }
        // Android demande une autorisation, une seule fois, pour installer depuis cette appli
        Intent i = new Intent(Settings.ACTION_MANAGE_UNKNOWN_APP_SOURCES, Uri.parse("package:" + getContext().getPackageName()));
        startActivityForResult(call, i, "afterSettings");
    }

    @ActivityCallback
    private void afterSettings(PluginCall call, ActivityResult result) {
        if (call == null) return;
        if (allowed()) download(call);
        else call.reject(en() ? "Permission denied: without it, Android won't let the app install its update." : "Autorisation refusée : sans elle, Android ne laisse pas l’appli installer sa mise à jour.");
    }

    private boolean allowed() {
        return Build.VERSION.SDK_INT < Build.VERSION_CODES.O || getContext().getPackageManager().canRequestPackageInstalls();
    }

    private void download(PluginCall call) {
        busy = true;
        new Thread(() -> {
            File f = file();
            try {
                HttpURLConnection c = (HttpURLConnection) new URL(APK).openConnection();
                c.setConnectTimeout(15000);
                c.setReadTimeout(30000);
                try {
                    if (c.getResponseCode() != 200) throw new Exception((en() ? "download failed (HTTP " : "téléchargement impossible (HTTP ") + c.getResponseCode() + ")");
                    long total = c.getContentLength(), done = 0;
                    int last = -1;
                    try (InputStream in = c.getInputStream(); OutputStream out = new FileOutputStream(f)) {
                        byte[] buf = new byte[65536];
                        for (int n; (n = in.read(buf)) > 0; ) {
                            out.write(buf, 0, n);
                            done += n;
                            int pct = total > 0 ? (int) (done * 100 / total) : 0;
                            if (pct != last) { last = pct; notifyListeners("progress", new JSObject().put("percent", pct)); }
                        }
                    }
                    if (total > 0 && done != total) throw new Exception(en() ? "incomplete download" : "téléchargement incomplet");
                } finally { c.disconnect(); }
                check(f);
                Uri uri = FileProvider.getUriForFile(getContext(), getContext().getPackageName() + ".fileprovider", f);
                Intent i = new Intent(Intent.ACTION_VIEW);
                i.setDataAndType(uri, "application/vnd.android.package-archive");
                i.addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION | Intent.FLAG_ACTIVITY_NEW_TASK);
                getContext().startActivity(i);
                call.resolve();
            } catch (Exception e) {
                f.delete();
                call.reject((en() ? "Update failed: " : "Mise à jour impossible : ") + (e.getMessage() == null ? e.toString() : e.getMessage()));
            } finally { busy = false; }
        }).start();
    }

    // bien notre appli, et plus récente que celle installée
    private void check(File f) throws Exception {
        Context c = getContext();
        PackageManager pm = c.getPackageManager();
        PackageInfo apk = pm.getPackageArchiveInfo(f.getPath(), 0), mine = pm.getPackageInfo(c.getPackageName(), 0);
        if (apk == null || !c.getPackageName().equals(apk.packageName)) throw new Exception(en() ? "invalid downloaded file" : "fichier téléchargé invalide");
        if (apk.versionCode <= mine.versionCode) throw new Exception(en() ? "the published version is not newer" : "la version publiée n’est pas plus récente");
    }
}
