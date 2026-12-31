package com.kinetic.app.widgets;

import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;

/**
 * Non-exported internal receiver for home screen widget task toggles.
 * Keeps toggle intents unreachable from third-party apps while allowing
 * RemoteViews PendingIntents created by Kinetic to update local state.
 */
public class KineticWidgetToggleReceiver extends BroadcastReceiver {
    @Override
    public void onReceive(Context context, Intent intent) {
        if (context == null || intent == null) return;
        if (WidgetStorage.ACTION_TOGGLE_TASK.equals(intent.getAction())) {
            String taskId = intent.getStringExtra(WidgetStorage.EXTRA_TASK_ID);
            WidgetStorage.toggleTaskCompletion(context, taskId);
        }
    }
}
