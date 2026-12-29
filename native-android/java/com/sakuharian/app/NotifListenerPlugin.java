package com.sakuharian.app;

import android.content.Context;
import android.content.Intent;
import android.net.Uri;
import android.os.Build;
import android.os.PowerManager;
import android.provider.Settings;

import androidx.core.app.NotificationManagerCompat;

import com.getcapacitor.JSArray;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;

import org.json.JSONArray;
import org.json.JSONObject;

import java.util.Set;

@CapacitorPlugin(name = "NotifListener")
public class NotifListenerPlugin extends Plugin {
    private static volatile NotifListenerPlugin activeInstance;

    @Override
    public void load() {
        super.load();
        activeInstance = this;
    }

    @Override
    protected void handleOnDestroy() {
        if (activeInstance == this) {
            activeInstance = null;
        }
        super.handleOnDestroy();
    }

    public static boolean dispatchNotification(JSONObject payload) {
        NotifListenerPlugin instance = activeInstance;
        if (instance == null || !instance.hasListeners("bankNotification")) {
            return false;
        }
        try {
            JSObject data = JSObject.fromJSONObject(payload);
            instance.notifyListeners("bankNotification", data);
            return true;
        } catch (Exception e) {
            return false;
        }
    }

    private boolean isNotificationAccessGranted(Context ctx) {
        try {
            Set<String> enabled = NotificationManagerCompat.getEnabledListenerPackages(ctx);
            if (enabled != null && enabled.contains(ctx.getPackageName())) {
                return true;
            }
        } catch (Exception ignored) {
            // fallback to Settings.Secure
        }
        try {
            String flat = Settings.Secure.getString(
                    ctx.getContentResolver(),
                    "enabled_notification_listeners"
            );
            return flat != null && flat.contains(ctx.getPackageName());
        } catch (Exception ignored) {
            return false;
        }
    }

    private boolean isBatteryUnrestricted(Context ctx) {
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.M) {
            return true;
        }
        try {
            PowerManager pm = (PowerManager) ctx.getSystemService(Context.POWER_SERVICE);
            return pm != null && pm.isIgnoringBatteryOptimizations(ctx.getPackageName());
        } catch (Exception ignored) {
            return false;
        }
    }

    @PluginMethod
    public void checkPermission(PluginCall call) {
        Context ctx = getContext();
        boolean granted = isNotificationAccessGranted(ctx);
        boolean batteryUnrestricted = isBatteryUnrestricted(ctx);
        boolean restrictedSettingsLikely = !granted && Build.VERSION.SDK_INT >= 33;

        JSObject res = new JSObject();
        res.put("granted", granted);
        res.put("restrictedSettingsLikely", restrictedSettingsLikely);
        res.put("batteryUnrestricted", batteryUnrestricted);
        call.resolve(res);
    }

    @PluginMethod
    public void openPermissionSettings(PluginCall call) {
        try {
            Intent intent = new Intent(Settings.ACTION_NOTIFICATION_LISTENER_SETTINGS);
            intent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
            getContext().startActivity(intent);
            call.resolve();
        } catch (Exception e) {
            call.reject("Gagal membuka halaman Akses Notifikasi: " + e.getMessage());
        }
    }

    @PluginMethod
    public void openAppDetailsSettings(PluginCall call) {
        try {
            Intent intent = new Intent(Settings.ACTION_APPLICATION_DETAILS_SETTINGS);
            intent.setData(Uri.parse("package:" + getContext().getPackageName()));
            intent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
            getContext().startActivity(intent);
            call.resolve();
        } catch (Exception e) {
            call.reject("Gagal membuka Info Aplikasi: " + e.getMessage());
        }
    }

    @PluginMethod
    public void openBatteryOptimizationSettings(PluginCall call) {
        Context ctx = getContext();
        try {
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.M && !isBatteryUnrestricted(ctx)) {
                Intent direct = new Intent(Settings.ACTION_REQUEST_IGNORE_BATTERY_OPTIMIZATIONS);
                direct.setData(Uri.parse("package:" + ctx.getPackageName()));
                direct.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
                ctx.startActivity(direct);
                call.resolve();
                return;
            }
        } catch (Exception ignored) {
            // fallback to general battery optimization settings
        }

        try {
            Intent fallback = new Intent(Settings.ACTION_IGNORE_BATTERY_OPTIMIZATION_SETTINGS);
            fallback.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
            ctx.startActivity(fallback);
            call.resolve();
        } catch (Exception e) {
            openAppDetailsSettings(call);
        }
    }

    @PluginMethod
    public void getPendingNotifications(PluginCall call) {
        JSONArray arr = SakuHarianNotifService.drainPendingNotifications(getContext());
        JSArray out = new JSArray();
        for (int i = 0; i < arr.length(); i++) {
            JSONObject obj = arr.optJSONObject(i);
            if (obj != null) {
                try {
                    out.put(JSObject.fromJSONObject(obj));
                } catch (Exception ignored) {
                    // skip invalid item
                }
            }
        }
        JSObject res = new JSObject();
        res.put("notifications", out);
        call.resolve(res);
    }
}
