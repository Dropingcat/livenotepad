package com.livenotepad.app;

import android.app.Activity;
import android.content.Intent;
import android.net.Uri;
import androidx.activity.result.ActivityResult;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.ActivityCallback;
import com.getcapacitor.annotation.CapacitorPlugin;
import java.io.OutputStream;
import java.io.IOException;
import java.nio.charset.StandardCharsets;

@CapacitorPlugin(name = "NotebookFiles")
public class NotebookFiles extends Plugin {
    @PluginMethod
    public void save(PluginCall call) {
        if (call.getString("json") == null) {
            call.reject("Нет данных для записи");
            return;
        }
        Intent intent = new Intent(Intent.ACTION_CREATE_DOCUMENT)
            .addCategory(Intent.CATEGORY_OPENABLE)
            .setType(call.getString("name", "").endsWith(".jsonl") ? "application/x-ndjson" : "application/json")
            .putExtra(Intent.EXTRA_TITLE, call.getString("name", "notebook.json"));
        startActivityForResult(call, intent, "writeDocument");
    }

    @ActivityCallback
    private void writeDocument(PluginCall call, ActivityResult result) {
        if (call == null) return;
        Uri uri = result.getData() == null ? null : result.getData().getData();
        if (result.getResultCode() != Activity.RESULT_OK || uri == null) {
            call.reject("Сохранение отменено");
            return;
        }
        getBridge().execute(() -> {
            try (OutputStream out = getContext().getContentResolver().openOutputStream(uri, "wt")) {
                if (out == null) throw new IOException();
                out.write(call.getString("json").getBytes(StandardCharsets.UTF_8));
            } catch (IOException | RuntimeException ex) {
                call.reject("Не удалось записать файл");
                return;
            }
            call.resolve();
        });
    }
}
