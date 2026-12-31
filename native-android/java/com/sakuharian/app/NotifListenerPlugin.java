package com.sakuharian.app;

import android.Manifest;
import android.app.AlarmManager;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.content.Context;
import android.content.Intent;
import android.content.pm.PackageManager;
import android.net.Uri;
import android.os.Build;
import android.os.PowerManager;
import android.provider.Settings;

import androidx.core.app.NotificationCompat;
import androidx.core.app.NotificationManagerCompat;
import androidx.core.content.ContextCompat;

import com.getcapacitor.JSArray;
import com.getcapacitor.JSObject;
import com.getcapacitor.PermissionState;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import com.getcapacitor.annotation.Permission;
import com.getcapacitor.annotation.PermissionCallback;

import org.json.JSONArray;
import org.json.JSONObject;

import java.util.Calendar;
import java.util.Set;

@CapacitorPlugin(
        name = "NotifListener",
        permissions = {
                @Permission(
                        alias = "postNotifications",
                        strings = { Manifest.permission.POST_NOTIFICATIONS }
                )
        }
)
public class NotifListenerPlugin extends Plugin {
    public static final String CHANNEL_TX = "sakuharian_tx";
    public static final String CHANNEL_ALERTS = "sakuharian_alerts";

    private static volatile NotifListenerPlugin activeInstance;
    private static int notifSeq = 4000;

    @Override
    public void load() {
        super.load();
        activeInstance = this;
        ensureNotificationChannels(getContext());
    }

    @Override
    protected void handleOnDestroy() {
        if (activeInstance == this) {
            activeInstance = null;
        }
        super.handleOnDestroy();
    }

    public static void ensureNotificationChannels(Context ctx) {
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.O || ctx == null) return;
        NotificationManager nm = (NotificationManager) ctx.getSystemService(Context.NOTIFICATION_SERVICE);
        if (nm == null) return;

        NotificationChannel txChannel = new NotificationChannel(
                CHANNEL_TX,
                "Deteksi Transaksi Otomatis",
                NotificationManager.IMPORTANCE_HIGH
        );
        txChannel.setDescription("Notifikasi real-time saat transaksi bank/e-wallet terdeteksi.");
        nm.createNotificationChannel(txChannel);

        NotificationChannel alertChannel = new NotificationChannel(
                CHANNEL_ALERTS,
                "Pengingat & Batas Anggaran",
                NotificationManager.IMPORTANCE_DEFAULT
        );
        alertChannel.setDescription("Pengingat streak harian, tagihan berulang, cut-off, dan batas anggaran 80%/100%.");
        nm.createNotificationChannel(alertChannel);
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

    public static boolean dispatchAction(JSONObject payload) {
        NotifListenerPlugin instance = activeInstance;
        if (instance == null || !instance.hasListeners("notificationAction")) {
            return false;
        }
        try {
            JSObject data = JSObject.fromJSONObject(payload);
            instance.notifyListeners("notificationAction", data);
            return true;
        } catch (Exception e) {
            return false;
        }
    }

    private static boolean hasPostNotifPermission(Context ctx) {
        if (Build.VERSION.SDK_INT < 33) {
            return true;
        }
        return ContextCompat.checkSelfPermission(ctx, Manifest.permission.POST_NOTIFICATIONS)
                == PackageManager.PERMISSION_GRANTED;
    }

    private static PendingIntent createOpenAppIntent(Context ctx, int requestCode) {
        Intent launch = ctx.getPackageManager().getLaunchIntentForPackage(ctx.getPackageName());
        if (launch == null) {
            launch = new Intent(ctx, MainActivity.class);
        }
        launch.addFlags(Intent.FLAG_ACTIVITY_SINGLE_TOP | Intent.FLAG_ACTIVITY_CLEAR_TOP);
        int flags = PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE;
        return PendingIntent.getActivity(ctx, requestCode, launch, flags);
    }

    private static PendingIntent createActionBroadcastIntent(
            Context ctx,
            int requestCode,
            String action,
            int notifId,
            String logId,
            String txId
    ) {
        Intent intent = new Intent(ctx, NotifActionReceiver.class);
        intent.putExtra(NotifActionReceiver.EXTRA_ACTION, action);
        intent.putExtra(NotifActionReceiver.EXTRA_NOTIF_ID, notifId);
        if (logId != null) intent.putExtra(NotifActionReceiver.EXTRA_LOG_ID, logId);
        if (txId != null) intent.putExtra(NotifActionReceiver.EXTRA_TX_ID, txId);
        int flags = PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE;
        return PendingIntent.getBroadcast(ctx, requestCode, intent, flags);
    }

    public static void postBackgroundDetectedNotification(
            Context ctx,
            String logId,
            String appLabel,
            String body
    ) {
        if (!hasPostNotifPermission(ctx)) return;
        ensureNotificationChannels(ctx);
        int notifId = ++notifSeq;
        NotificationCompat.Builder builder = new NotificationCompat.Builder(ctx, CHANNEL_TX)
                .setSmallIcon(ctx.getApplicationInfo().icon)
                .setContentTitle("Transaksi Terdeteksi · " + appLabel)
                .setContentText(body)
                .setStyle(new NotificationCompat.BigTextStyle().bigText(body))
                .setPriority(NotificationCompat.PRIORITY_HIGH)
                .setAutoCancel(true)
                .setContentIntent(createOpenAppIntent(ctx, notifId))
                .addAction(0, "Simpan", createActionBroadcastIntent(ctx, notifId * 10 + 1, "save", notifId, logId, null))
                .addAction(0, "Abaikan", createActionBroadcastIntent(ctx, notifId * 10 + 2, "ignore", notifId, logId, null));
        try {
            NotificationManagerCompat.from(ctx).notify(notifId, builder.build());
        } catch (SecurityException ignored) {
            // izin dicabut oleh pengguna
        }
    }

    public static void postSimpleAlertNotification(Context ctx, int notifId, String title, String body) {
        if (!hasPostNotifPermission(ctx)) return;
        ensureNotificationChannels(ctx);
        NotificationCompat.Builder builder = new NotificationCompat.Builder(ctx, CHANNEL_ALERTS)
                .setSmallIcon(ctx.getApplicationInfo().icon)
                .setContentTitle(title)
                .setContentText(body)
                .setStyle(new NotificationCompat.BigTextStyle().bigText(body))
                .setPriority(NotificationCompat.PRIORITY_DEFAULT)
                .setAutoCancel(true)
                .setContentIntent(createOpenAppIntent(ctx, notifId));
        try {
            NotificationManagerCompat.from(ctx).notify(notifId, builder.build());
        } catch (SecurityException ignored) {
            // izin dicabut oleh pengguna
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
        boolean postNotifGranted = hasPostNotifPermission(ctx);
        boolean restrictedSettingsLikely = !granted && Build.VERSION.SDK_INT >= 33;

        JSObject res = new JSObject();
        res.put("granted", granted);
        res.put("postNotifGranted", postNotifGranted);
        res.put("restrictedSettingsLikely", restrictedSettingsLikely);
        res.put("batteryUnrestricted", batteryUnrestricted);
        call.resolve(res);
    }

    @PluginMethod
    public void requestPostNotifications(PluginCall call) {
        if (Build.VERSION.SDK_INT < 33 || hasPostNotifPermission(getContext())) {
            JSObject res = new JSObject();
            res.put("granted", true);
            call.resolve(res);
            return;
        }
        requestPermissionForAlias("postNotifications", call, "postNotificationsCallback");
    }

    @PermissionCallback
    private void postNotificationsCallback(PluginCall call) {
        boolean granted = getPermissionState("postNotifications") == PermissionState.GRANTED;
        JSObject res = new JSObject();
        res.put("granted", granted);
        call.resolve(res);
    }

    @PluginMethod
    public void showLocalNotification(PluginCall call) {
        Context ctx = getContext();
        if (!hasPostNotifPermission(ctx)) {
            call.resolve(new JSObject().put("shown", false));
            return;
        }
        ensureNotificationChannels(ctx);

        String title = call.getString("title", "SakuHarian");
        String body = call.getString("body", "");
        String mode = call.getString("mode", "alert"); // auto_saved | ask_confirm | alert
        String logId = call.getString("logId");
        String txId = call.getString("transactionId");
        int notifId = ++notifSeq;

        String channel = "alert".equals(mode) ? CHANNEL_ALERTS : CHANNEL_TX;
        NotificationCompat.Builder builder = new NotificationCompat.Builder(ctx, channel)
                .setSmallIcon(ctx.getApplicationInfo().icon)
                .setContentTitle(title)
                .setContentText(body)
                .setStyle(new NotificationCompat.BigTextStyle().bigText(body))
                .setPriority("alert".equals(mode) ? NotificationCompat.PRIORITY_DEFAULT : NotificationCompat.PRIORITY_HIGH)
                .setAutoCancel(true)
                .setContentIntent(createOpenAppIntent(ctx, notifId));

        if ("auto_saved".equals(mode) && txId != null) {
            builder.addAction(0, "Buka", createOpenAppIntent(ctx, notifId * 10 + 1));
            builder.addAction(0, "Batalkan", createActionBroadcastIntent(ctx, notifId * 10 + 2, "undo", notifId, logId, txId));
        } else if ("ask_confirm".equals(mode) && logId != null) {
            builder.addAction(0, "Simpan", createActionBroadcastIntent(ctx, notifId * 10 + 1, "save", notifId, logId, null));
            builder.addAction(0, "Abaikan", createActionBroadcastIntent(ctx, notifId * 10 + 2, "ignore", notifId, logId, null));
        }

        try {
            NotificationManagerCompat.from(ctx).notify(notifId, builder.build());
            call.resolve(new JSObject().put("shown", true).put("notificationId", notifId));
        } catch (SecurityException e) {
            call.resolve(new JSObject().put("shown", false));
        }
    }

    @PluginMethod
    public void scheduleDailyStreakReminder(PluginCall call) {
        Context ctx = getContext();
        boolean enabled = Boolean.TRUE.equals(call.getBoolean("enabled", true));
        int hour = call.getInt("hour", 20);
        int minute = call.getInt("minute", 0);
        String title = call.getString("title", "Jangan Lupa Catat Hari Ini");
        String body = call.getString("body", "Yuk catat 1 transaksi hari ini agar streak SakuHarian tetap menyala!");

        AlarmManager am = (AlarmManager) ctx.getSystemService(Context.ALARM_SERVICE);
        if (am == null) {
            call.resolve(new JSObject().put("scheduled", false));
            return;
        }

        Intent intent = new Intent(ctx, ReminderReceiver.class);
        intent.putExtra(ReminderReceiver.EXTRA_REMINDER_ID, 9001);
        intent.putExtra(ReminderReceiver.EXTRA_REMINDER_TITLE, title);
        intent.putExtra(ReminderReceiver.EXTRA_REMINDER_BODY, body);
        PendingIntent pi = PendingIntent.getBroadcast(
                ctx,
                9001,
                intent,
                PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE
        );

        am.cancel(pi);
        if (!enabled) {
            call.resolve(new JSObject().put("scheduled", false));
            return;
        }

        Calendar cal = Calendar.getInstance();
        cal.set(Calendar.HOUR_OF_DAY, hour);
        cal.set(Calendar.MINUTE, minute);
        cal.set(Calendar.SECOND, 0);
        cal.set(Calendar.MILLISECOND, 0);
        if (cal.getTimeInMillis() <= System.currentTimeMillis()) {
            cal.add(Calendar.DAY_OF_YEAR, 1);
        }

        am.setInexactRepeating(
                AlarmManager.RTC_WAKEUP,
                cal.getTimeInMillis(),
                AlarmManager.INTERVAL_DAY,
                pi
        );
        call.resolve(new JSObject().put("scheduled", true));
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

    @PluginMethod
    public void getPendingActions(PluginCall call) {
        JSONArray arr = SakuHarianNotifService.drainPendingActions(getContext());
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
        res.put("actions", out);
        call.resolve(res);
    }
}
