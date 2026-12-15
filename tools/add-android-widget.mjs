// Ajoute le widget d'écran d'accueil la mise à jour intégrée et le rappel du soir au projet Android généré par Capacitor (lancé après « npx cap add android »).
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const SRC = path.join(ROOT, 'android-widget');
const APP = path.join(ROOT, 'android', 'app', 'src', 'main');
const PKG = path.join(APP, 'java', 'fr', 'letterboxdstats', 'app');
if (!fs.existsSync(path.join(PKG, 'MainActivity.java'))) throw new Error('Projet Android introuvable (lance d’abord npx cap add android).');

for (const f of fs.readdirSync(path.join(SRC, 'java'))) fs.copyFileSync(path.join(SRC, 'java', f), path.join(PKG, f));
fs.cpSync(path.join(SRC, 'res'), path.join(APP, 'res'), { recursive: true });

const manifest = path.join(APP, 'AndroidManifest.xml');
let xml = fs.readFileSync(manifest, 'utf8');
if (!xml.includes('.StatsWidget')) {
  const receiver = `
        <receiver android:name=".StatsWidget" android:exported="false" android:label="Letterboxd Stats">
            <intent-filter>
                <action android:name="android.appwidget.action.APPWIDGET_UPDATE" />
            </intent-filter>
            <meta-data android:name="android.appwidget.provider" android:resource="@xml/widget_stats_info" />
        </receiver>
    </application>`;
  xml = xml.replace(/\s*<\/application>/, receiver);
}
// autorisation de proposer l'installation de la nouvelle version (AppUpdater)
if (!xml.includes('REQUEST_INSTALL_PACKAGES')) xml = xml.replace(/\s*<\/manifest>/, '\n    <uses-permission android:name="android.permission.REQUEST_INSTALL_PACKAGES" />\n</manifest>');
// rappel du soir (ReminderReceiver) : notifications, et reprise après un redémarrage
if (!xml.includes('.ReminderReceiver')) {
  xml = xml.replace(/\s*<\/application>/, `
        <receiver android:name=".ReminderReceiver" android:exported="false">
            <intent-filter>
                <action android:name="android.intent.action.BOOT_COMPLETED" />
                <action android:name="android.intent.action.MY_PACKAGE_REPLACED" />
                <action android:name="android.intent.action.TIMEZONE_CHANGED" />
                <action android:name="android.intent.action.TIME_SET" />
            </intent-filter>
        </receiver>
    </application>`);
  xml = xml.replace(/\s*<\/manifest>/, '\n    <uses-permission android:name="android.permission.POST_NOTIFICATIONS" />\n    <uses-permission android:name="android.permission.RECEIVE_BOOT_COMPLETED" />\n</manifest>');
}
fs.writeFileSync(manifest, xml);
console.log('Widget Android ajouté (StatsWidget, WidgetBridge, AppUpdater, StreakReminder, MainActivity, ressources, manifeste).');
