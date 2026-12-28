package com.livenotepad.app;

import android.os.Bundle;
import com.getcapacitor.BridgeActivity;

public class MainActivity extends BridgeActivity {
    @Override
    public void onCreate(Bundle state) {
        registerPlugin(NotebookFiles.class);
        registerPlugin(NotebookPrefs.class);
        super.onCreate(state);
    }
}
