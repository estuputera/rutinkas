package com.sakuharian.app;

import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;

import androidx.core.app.NotificationManagerCompat;

import org.json.JSONObject;

public class NotifActionReceiver extends BroadcastReceiver {
    public static final String EXTRA_ACTION = "sakuharian_action"; // save | ignore | undo
    public static final String EXTRA_LOG_ID = "sakuharian_log_id";
    public static final String EXTRA_TX_ID = "sakuharian_tx_id";
    public static final String EXTRA_NOTIF_ID = "sakuharian_notif_id";

    @Override
    public void onReceive(Context context, Intent intent) {
        if (intent == null) return;
        String action = intent.getStringExtra(EXTRA_ACTION);
        if (action == null || action.isEmpty()) return;

        int notifId = intent.getIntExtra(EXTRA_NOTIF_ID, -1);
        if (notifId >= 0) {
            NotificationManagerCompat.from(context).cancel(notifId);
        }

        try {
            JSONObject payload = new JSONObject();
            payload.put("action", action);
            payload.put("logId", intent.getStringExtra(EXTRA_LOG_ID));
            payload.put("transactionId", intent.getStringExtra(EXTRA_TX_ID));
            payload.put("timestamp", System.currentTimeMillis());

            boolean delivered = NotifListenerPlugin.dispatchAction(payload);
            if (!delivered) {
                SakuHarianNotifService.enqueuePendingAction(context, payload);
            }
        } catch (Exception ignored) {
            // abaikan kegagalan parsing action
        }
    }
}
