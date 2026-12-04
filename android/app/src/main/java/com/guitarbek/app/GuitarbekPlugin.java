package com.guitarbek.app;

import android.content.ContentValues;
import android.content.Intent;
import android.content.pm.ActivityInfo;
import android.database.Cursor;
import android.database.sqlite.SQLiteDatabase;
import android.database.sqlite.SQLiteOpenHelper;
import androidx.core.content.FileProvider;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import java.io.File;
import java.io.FileOutputStream;
import java.nio.charset.StandardCharsets;

@CapacitorPlugin(name = "Guitarbek")
public class GuitarbekPlugin extends Plugin {
    private SQLiteOpenHelper helper;

    @Override
    public void load() {
        helper = new SQLiteOpenHelper(getContext(), "guitarbek.db", null, 2) {
            @Override
            public void onCreate(SQLiteDatabase db) {
                db.execSQL("CREATE TABLE state (id INTEGER PRIMARY KEY CHECK (id = 1), revision INTEGER NOT NULL, payload TEXT NOT NULL)");
            }

            @Override
            public void onUpgrade(SQLiteDatabase db, int oldVersion, int newVersion) {
                if (oldVersion < 2) db.execSQL("ALTER TABLE state ADD COLUMN revision INTEGER NOT NULL DEFAULT 0");
            }
        };
    }

    @PluginMethod
    public void read(PluginCall call) {
        try (Cursor cursor = helper.getReadableDatabase().rawQuery("SELECT payload, revision FROM state WHERE id = 1", null)) {
            JSObject response = new JSObject();
            if (cursor.moveToFirst()) {
                response.put("payload", cursor.getString(0));
                response.put("revision", cursor.getInt(1));
            }
            call.resolve(response);
        } catch (Exception error) {
            call.reject("Could not open local training data.", error);
        }
    }

    @PluginMethod
    public void write(PluginCall call) {
        try {
            SQLiteDatabase db = helper.getWritableDatabase();
            db.beginTransaction();
            try {
                int previous = call.getInt("previous", -1);
                int revision = call.getInt("revision", -1);
                int stored = 0;
                try (Cursor cursor = db.rawQuery("SELECT revision FROM state WHERE id = 1", null)) {
                    if (cursor.moveToFirst()) stored = cursor.getInt(0);
                }
                if (stored != previous || revision != previous + 1) {
                    throw new IllegalStateException("Local data changed. Reload to continue.");
                }
                ContentValues values = new ContentValues();
                values.put("id", 1);
                values.put("revision", revision);
                values.put("payload", call.getString("payload"));
                db.replaceOrThrow("state", null, values);
                db.setTransactionSuccessful();
            } finally {
                db.endTransaction();
            }
            call.resolve();
        } catch (Exception error) {
            call.reject("Could not save local training data.", error);
        }
    }

    @PluginMethod
    public void immersive(PluginCall call) {
        getActivity().runOnUiThread(() -> {
            ((MainActivity) getActivity()).setTrainingFullscreen(call.getBoolean("enabled", false));
            call.resolve();
        });
    }

    @PluginMethod
    public void trainingOrientation(PluginCall call) {
        String orientation = call.getString("orientation", "system");
        int requested = switch (orientation) {
            case "portrait" -> ActivityInfo.SCREEN_ORIENTATION_PORTRAIT;
            case "landscape" -> ActivityInfo.SCREEN_ORIENTATION_SENSOR_LANDSCAPE;
            default -> ActivityInfo.SCREEN_ORIENTATION_UNSPECIFIED;
        };
        getActivity().runOnUiThread(() -> {
            getActivity().setRequestedOrientation(requested);
            call.resolve();
        });
    }

    @PluginMethod
    public void shareBackup(PluginCall call) {
        try {
            File directory = new File(getContext().getCacheDir(), "backups");
            if (!directory.isDirectory() && !directory.mkdirs()) throw new IllegalStateException("Backup directory unavailable");
            File file = new File(directory, "guitarbek-backup.json");
            try (FileOutputStream stream = new FileOutputStream(file)) {
                stream.write(call.getString("json", "").getBytes(StandardCharsets.UTF_8));
            }
            Intent intent = new Intent(Intent.ACTION_SEND);
            intent.setType("application/json");
            intent.putExtra(Intent.EXTRA_STREAM, FileProvider.getUriForFile(getContext(), getContext().getPackageName() + ".fileprovider", file));
            intent.addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION);
            getActivity().runOnUiThread(() -> {
                try {
                    getActivity().startActivity(Intent.createChooser(intent, "Export Guitarbek backup"));
                    call.resolve();
                } catch (Exception error) {
                    call.reject("Could not open the Android share sheet.", error);
                }
            });
        } catch (Exception error) {
            call.reject("Could not export backup.", error);
        }
    }

    @Override
    protected void handleOnDestroy() {
        if (helper != null) helper.close();
    }
}
