package fr.letterboxdstats.app;

import android.os.Bundle;
import com.getcapacitor.BridgeActivity;

// Activité principale de Capacitor, avec le petit plugin qui alimente le widget.
public class MainActivity extends BridgeActivity {
    @Override
    public void onCreate(Bundle savedInstanceState) {
        registerPlugin(WidgetBridge.class);
        super.onCreate(savedInstanceState);
    }
}
