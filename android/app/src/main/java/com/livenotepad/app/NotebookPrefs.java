package com.livenotepad.app;

import android.content.Context;
import android.content.SharedPreferences;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import java.util.Map;

@CapacitorPlugin(name = "NotebookPrefs")
public class NotebookPrefs extends Plugin {
    private static final String PREFIX = "livenotepad.";

    private SharedPreferences prefs() {
        return getContext().getSharedPreferences("NotebookPrefs", Context.MODE_PRIVATE);
    }

    @PluginMethod
    public void load(PluginCall call) {
        try {
            JSObject result = new JSObject();
            for (Map.Entry<String, ?> entry : prefs().getAll().entrySet()) {
                if (entry.getKey().startsWith(PREFIX) && entry.getValue() instanceof String) {
                    result.put(entry.getKey(), (String) entry.getValue());
                }
            }
            call.resolve(result);
        } catch (RuntimeException e) {
            call.reject("Не удалось прочитать настройки");
        }
    }

    private interface Change {
        void apply(SharedPreferences.Editor editor);
    }

    private void commit(PluginCall call, Change change) {
        try {
            SharedPreferences.Editor editor = prefs().edit();
            change.apply(editor);
            if (editor.commit()) call.resolve();
            else call.reject("Не удалось записать настройки");
        } catch (RuntimeException e) {
            call.reject("Ошибка хранилища настроек");
        }
    }

    @PluginMethod
    public void set(PluginCall call) {
        String key = call.getString("key");
        String value = call.getString("value");
        if (key == null || !key.startsWith(PREFIX) || value == null) {
            call.reject("Некорректный ключ или значение");
            return;
        }
        commit(call, editor -> editor.putString(key, value));
    }

    @PluginMethod
    public void remove(PluginCall call) {
        String key = call.getString("key");
        if (key == null || !key.startsWith(PREFIX)) {
            call.reject("Некорректный ключ");
            return;
        }
        commit(call, editor -> editor.remove(key));
    }

    @PluginMethod
    public void clear(PluginCall call) {
        commit(call, editor -> {
            for (String key : prefs().getAll().keySet()) {
                if (key.startsWith(PREFIX)) editor.remove(key);
            }
        });
    }
}
