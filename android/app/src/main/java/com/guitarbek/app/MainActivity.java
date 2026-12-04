package com.guitarbek.app;

import android.os.Bundle;
import androidx.core.view.ViewCompat;
import androidx.core.view.WindowCompat;
import androidx.core.view.WindowInsetsCompat;
import androidx.core.view.WindowInsetsControllerCompat;
import com.getcapacitor.BridgeActivity;

public class MainActivity extends BridgeActivity {
    private boolean immersive;

    @Override
    public void onCreate(Bundle savedInstanceState) {
        registerPlugin(GuitarbekPlugin.class);
        super.onCreate(savedInstanceState);
        WindowCompat.setDecorFitsSystemWindows(getWindow(), false);
        ViewCompat.requestApplyInsets(getBridge().getWebView());
    }

    void setTrainingFullscreen(boolean enabled) {
        immersive = enabled;
        applyBars(hasWindowFocus() && enabled);
    }

    private void applyBars(boolean hide) {
        WindowInsetsControllerCompat controller = WindowCompat.getInsetsController(getWindow(), getWindow().getDecorView());
        controller.setSystemBarsBehavior(WindowInsetsControllerCompat.BEHAVIOR_SHOW_TRANSIENT_BARS_BY_SWIPE);
        if (hide) controller.hide(WindowInsetsCompat.Type.systemBars());
        else controller.show(WindowInsetsCompat.Type.systemBars());
    }

    @Override
    public void onWindowFocusChanged(boolean focused) {
        super.onWindowFocusChanged(focused);
        applyBars(focused && immersive);
    }

    @Override
    public void onPause() {
        super.onPause();
        applyBars(false);
    }
}
