package fr.letterboxdstats.app;

import android.os.Bundle;
import com.getcapacitor.BridgeActivity;

// Activité principale de Capacitor, avec les plugins de l'appli : widget, mise à jour et rappel.
public class MainActivity extends BridgeActivity {
    @Override
    public void onCreate(Bundle savedInstanceState) {
        registerPlugin(WidgetBridge.class);
        registerPlugin(AppUpdater.class);
        registerPlugin(StreakReminder.class);
        super.onCreate(savedInstanceState);
    }
}
