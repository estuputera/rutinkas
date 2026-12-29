package com.sakuharian.app;

import android.app.Notification;
import android.content.Context;
import android.content.SharedPreferences;
import android.content.pm.ApplicationInfo;
import android.content.pm.PackageManager;
import android.os.Bundle;
import android.service.notification.NotificationListenerService;
import android.service.notification.StatusBarNotification;
import android.util.Log;

import org.json.JSONArray;
import org.json.JSONObject;

import java.text.SimpleDateFormat;
import java.util.Arrays;
import java.util.Date;
import java.util.HashMap;
import java.util.HashSet;
import java.util.Locale;
import java.util.Map;
import java.util.Set;
import java.util.TimeZone;
import java.util.UUID;
import java.util.regex.Pattern;

public class SakuHarianNotifService extends NotificationListenerService {
    private static final String TAG = "SakuHarianNotif";
    public static final String PREFS_NAME = "sakuharian_notif_queue";
    public static final String KEY_PENDING = "pending_notifications";
    private static final int MAX_PENDING = 30;
    private static final long DEDUPE_WINDOW_MS = 15_000L;

    private static final Set<String> BANK_PACKAGES = new HashSet<>(Arrays.asList(
            "com.bca",
            "com.bca.mybca.omni.android",
            "src.com.bni",
            "id.bni.wondr",
            "id.bmri.livin",
            "id.co.bri.brimo",
            "com.gojek.app",
            "com.gojek.gopay",
            "ovo.id",
            "id.dana",
            "com.shopee.id",
            "com.shopeepay.id",
            "id.co.bankbkemobile.digitalbank",
            "com.jago.digitalBanking",
            "com.bcadigital.blu",
            "com.btpn.dc",
            "id.co.cimbniaga.mobile.android"
    ));

    private static final Pattern AMOUNT_PATTERN = Pattern.compile(
            "(?i)(rp\\.?\\s*\\d|idr\\s*\\d|\\b\\d{1,3}(?:\\.\\d{3})+\\b)"
    );

    private static final Pattern TX_KEYWORD_PATTERN = Pattern.compile(
            "(?i)(pembayaran|transfer|berhasil|sukses|qris|keluar|masuk|debit|kredit|diterima|top\\s?up|bayar|saldo)"
    );

    private final Map<String, Long> recentFingerprints = new HashMap<>();

    @Override
    public void onNotificationPosted(StatusBarNotification sbn) {
        if (sbn == null || sbn.isOngoing()) return;

        String pkg = sbn.getPackageName();
        if (pkg == null || pkg.equals(getPackageName())) return;

        Notification notif = sbn.getNotification();
        if (notif == null || notif.extras == null) return;

        Bundle extras = notif.extras;
        CharSequence titleCs = extras.getCharSequence(Notification.EXTRA_TITLE);
        CharSequence bigTextCs = extras.getCharSequence(Notification.EXTRA_BIG_TEXT);
        CharSequence textCs = extras.getCharSequence(Notification.EXTRA_TEXT);

        String title = titleCs != null ? titleCs.toString().trim() : "";
        String body = bigTextCs != null && bigTextCs.length() > 0
                ? bigTextCs.toString().trim()
                : (textCs != null ? textCs.toString().trim() : "");

        String combined = (title.isEmpty() ? body : (body.isEmpty() ? title : title + " - " + body)).trim();
        if (combined.isEmpty()) return;

        boolean isKnownBankApp = BANK_PACKAGES.contains(pkg) || isLikelyFinancialPackage(pkg);
        boolean hasAmount = AMOUNT_PATTERN.matcher(combined).find();
        boolean hasTxWord = TX_KEYWORD_PATTERN.matcher(combined).find();

        // Hanya teruskan notifikasi transaksi nyata (hindari promo/chat biasa)
        if (!hasAmount) return;
        if (!isKnownBankApp && !hasTxWord) return;

        // Deduplikasi notifikasi berulang dalam jendela 15 detik
        long now = System.currentTimeMillis();
        String fingerprint = pkg + "|" + combined;
        synchronized (recentFingerprints) {
            Long lastSeen = recentFingerprints.get(fingerprint);
            if (lastSeen != null && (now - lastSeen) < DEDUPE_WINDOW_MS) {
                return;
            }
            recentFingerprints.put(fingerprint, now);
            if (recentFingerprints.size() > 80) {
                recentFingerprints.entrySet().removeIf(e -> (now - e.getValue()) > DEDUPE_WINDOW_MS * 2);
            }
        }

        try {
            JSONObject payload = new JSONObject();
            payload.put("id", "nat_" + UUID.randomUUID().toString().replace("-", "").substring(0, 12));
            payload.put("packageName", pkg);
            payload.put("appLabel", resolveAppLabel(pkg));
            payload.put("title", title);
            payload.put("text", body.isEmpty() ? title : body);
            payload.put("postedAt", formatIsoUtc(sbn.getPostTime() > 0 ? sbn.getPostTime() : now));

            boolean delivered = NotifListenerPlugin.dispatchNotification(payload);
            if (!delivered) {
                enqueuePendingNotification(this, payload);
            }
        } catch (Exception e) {
            Log.w(TAG, "Failed to process bank notification", e);
        }
    }

    private boolean isLikelyFinancialPackage(String pkg) {
        String p = pkg.toLowerCase(Locale.ROOT);
        return p.contains("bca")
                || p.contains("bni")
                || p.contains("mandiri")
                || p.contains("livin")
                || p.contains("bri")
                || p.contains("gopay")
                || p.contains("gojek")
                || p.contains("ovo")
                || p.contains("dana")
                || p.contains("shopee")
                || p.contains("qris")
                || p.contains("bank");
    }

    private String resolveAppLabel(String pkg) {
        try {
            PackageManager pm = getPackageManager();
            ApplicationInfo info = pm.getApplicationInfo(pkg, 0);
            CharSequence label = pm.getApplicationLabel(info);
            return label != null ? label.toString() : pkg;
        } catch (Exception ignored) {
            return pkg;
        }
    }

    private String formatIsoUtc(long epochMs) {
        SimpleDateFormat sdf = new SimpleDateFormat("yyyy-MM-dd'T'HH:mm:ss.SSS'Z'", Locale.US);
        sdf.setTimeZone(TimeZone.getTimeZone("UTC"));
        return sdf.format(new Date(epochMs));
    }

    public static synchronized void enqueuePendingNotification(Context ctx, JSONObject item) {
        try {
            SharedPreferences prefs = ctx.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE);
            String raw = prefs.getString(KEY_PENDING, "[]");
            JSONArray arr = new JSONArray(raw);
            arr.put(item);
            JSONArray trimmed = new JSONArray();
            int start = Math.max(0, arr.length() - MAX_PENDING);
            for (int i = start; i < arr.length(); i++) {
                trimmed.put(arr.get(i));
            }
            prefs.edit().putString(KEY_PENDING, trimmed.toString()).apply();
        } catch (Exception e) {
            Log.w(TAG, "Failed to enqueue pending notification", e);
        }
    }

    public static synchronized JSONArray drainPendingNotifications(Context ctx) {
        SharedPreferences prefs = ctx.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE);
        String raw = prefs.getString(KEY_PENDING, "[]");
        prefs.edit().remove(KEY_PENDING).apply();
        try {
            return new JSONArray(raw);
        } catch (Exception e) {
            return new JSONArray();
        }
    }
}
