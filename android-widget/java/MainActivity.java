package fr.letterboxdstats.app;

import android.os.Bundle;
import com.getcapacitor.BridgeActivity;

// Activité principale de Capacitor, avec les plugins de l'appli : widget et mise à jour.
public class MainActivity extends BridgeActivity {
    @Override
    public void onCreate(Bundle savedInstanceState) {
        registerPlugin(WidgetBridge.class);
        registerPlugin(AppUpdater.class);
        super.onCreate(savedInstanceState);
    }
}
