package com.sakuharian.app;

import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;

public class ReminderReceiver extends BroadcastReceiver {
    public static final String EXTRA_REMINDER_TITLE = "reminder_title";
    public static final String EXTRA_REMINDER_BODY = "reminder_body";
    public static final String EXTRA_REMINDER_ID = "reminder_id";

    @Override
    public void onReceive(Context context, Intent intent) {
        if (intent == null) return;
        String title = intent.getStringExtra(EXTRA_REMINDER_TITLE);
        String body = intent.getStringExtra(EXTRA_REMINDER_BODY);
        int id = intent.getIntExtra(EXTRA_REMINDER_ID, 9001);
        if (title == null || title.isEmpty()) {
            title = "Pengingat SakuHarian";
        }
        if (body == null || body.isEmpty()) {
            body = "Jangan lupa catat transaksi hari ini agar streak tetap aktif!";
        }
        NotifListenerPlugin.postSimpleAlertNotification(context, id, title, body);
    }
}
