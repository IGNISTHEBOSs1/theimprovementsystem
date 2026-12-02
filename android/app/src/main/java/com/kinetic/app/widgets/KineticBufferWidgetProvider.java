package com.kinetic.app.widgets;

import android.appwidget.AppWidgetManager;
import android.appwidget.AppWidgetProvider;
import android.content.Context;
import android.content.Intent;
import android.graphics.Bitmap;
import android.graphics.Paint;
import android.os.Bundle;
import android.view.View;
import android.widget.RemoteViews;

import androidx.core.content.ContextCompat;

import com.kinetic.app.R;

import org.json.JSONArray;
import org.json.JSONObject;

/**
 * Hero 4x2+ Android Home Screen Widget displaying Kinetic's signature ±10% Buffer Cone,
 * pace status, flex days remaining, and a 1-tap Primary Focus toggle.
 */
public class KineticBufferWidgetProvider extends AppWidgetProvider {

    @Override
    public void onUpdate(Context context, AppWidgetManager appWidgetManager, int[] appWidgetIds) {
        updateAll(context, appWidgetManager, appWidgetIds);
    }

    public static void updateAll(Context context, AppWidgetManager appWidgetManager, int[] appWidgetIds) {
        if (appWidgetIds == null) return;
        for (int appWidgetId : appWidgetIds) {
            updateWidget(context, appWidgetManager, appWidgetId);
        }
    }

    @Override
    public void onAppWidgetOptionsChanged(
            Context context,
            AppWidgetManager appWidgetManager,
            int appWidgetId,
            Bundle newOptions
    ) {
        super.onAppWidgetOptionsChanged(context, appWidgetManager, appWidgetId, newOptions);
        updateWidget(context, appWidgetManager, appWidgetId);
    }

    @Override
    public void onReceive(Context context, Intent intent) {
        super.onReceive(context, intent);
        if (WidgetStorage.ACTION_TOGGLE_TASK.equals(intent.getAction())) {
            String taskId = intent.getStringExtra(WidgetStorage.EXTRA_TASK_ID);
            WidgetStorage.toggleTaskCompletion(context, taskId);
        }
    }

    private static void updateWidget(Context context, AppWidgetManager mgr, int appWidgetId) {
        RemoteViews views = new RemoteViews(context.getPackageName(), R.layout.widget_kinetic_buffer);
        views.setOnClickPendingIntent(
                android.R.id.background,
                WidgetStorage.buildLaunchAppPendingIntent(context, 1001)
        );

        JSONObject snapshot = WidgetStorage.getSnapshot(context);
        int elapsedDays = 1;
        int horizonDays = 90;
        int flexDaysLeft = 9;
        double paceRatio = 1.0;
        String paceLabel = "±10% BUFFER · READY";
        boolean isBufferWarning = false;

        String focusId = null;
        String focusTitle = "Open Kinetic to set today's focus";
        boolean focusCompleted = false;
        int routineTotal = 0;
        int routineDone = 0;

        if (snapshot != null) {
            elapsedDays = Math.max(1, snapshot.optInt("elapsedDays", 1));
            horizonDays = Math.max(1, snapshot.optInt("horizonDays", 90));
            flexDaysLeft = Math.max(0, snapshot.optInt("bufferDaysRemaining", 9));
            paceRatio = snapshot.optDouble("paceRatio", 1.0);
            String rawStatus = snapshot.optString("paceStatus", "establishing");

            if ("on-track".equals(rawStatus)) {
                paceLabel = "±10% BUFFER · ON TRACK";
            } else if ("buffer-active".equals(rawStatus)) {
                paceLabel = "±10% BUFFER · ACTIVE";
                isBufferWarning = true;
            } else if ("needs-adjustment".equals(rawStatus)) {
                paceLabel = "±10% BUFFER · REBALANCE";
                isBufferWarning = true;
            } else if ("completed".equals(rawStatus)) {
                paceLabel = "GOAL ACHIEVED";
            } else {
                paceLabel = "±10% BUFFER · BASELINE";
            }

            JSONArray items = snapshot.optJSONArray("items");
            if (items != null) {
                for (int i = 0; i < items.length(); i++) {
                    JSONObject item = items.optJSONObject(i);
                    if (item == null) continue;
                    String role = item.optString("role", "routine");
                    boolean done = item.optBoolean("completed", false);
                    if ("focus".equals(role) && focusId == null) {
                        focusId = item.optString("id", null);
                        focusTitle = item.optString("title", focusTitle);
                        focusCompleted = done;
                    } else {
                        routineTotal++;
                        if (done) routineDone++;
                    }
                }
            }
            if (focusId == null) {
                String goalTitle = snapshot.optString("primaryGoal", "");
                if (!goalTitle.isEmpty()) {
                    focusTitle = goalTitle;
                }
            }
        }

        views.setTextViewText(R.id.widget_status_badge, paceLabel);
        views.setInt(
                R.id.widget_status_badge,
                "setBackgroundResource",
                isBufferWarning ? R.drawable.widget_status_pill_amber : R.drawable.widget_status_pill_emerald
        );
        views.setTextColor(
                R.id.widget_status_badge,
                ContextCompat.getColor(context, isBufferWarning ? R.color.widget_amber : R.color.widget_emerald)
        );

        views.setTextViewText(R.id.widget_day_badge, "DAY " + elapsedDays + " / " + horizonDays);
        views.setTextViewText(R.id.widget_focus_title, focusTitle);
        views.setTextViewText(
                R.id.widget_focus_eyebrow,
                focusCompleted ? "FOCUS COMPLETE" : "PRIMARY FOCUS"
        );

        int flags = Paint.ANTI_ALIAS_FLAG;
        if (focusCompleted) {
            flags |= Paint.STRIKE_THRU_TEXT_FLAG;
        }
        views.setInt(R.id.widget_focus_title, "setPaintFlags", flags);

        if (focusId != null) {
            views.setViewVisibility(R.id.widget_focus_toggle, View.VISIBLE);
            views.setImageViewResource(
                    R.id.widget_focus_toggle,
                    focusCompleted ? R.drawable.ic_widget_check_done : R.drawable.ic_widget_check_open
            );
            views.setOnClickPendingIntent(
                    R.id.widget_focus_toggle,
                    WidgetStorage.buildTogglePendingIntent(
                            context,
                            KineticBufferWidgetProvider.class,
                            focusId,
                            2000 + Math.abs(focusId.hashCode() % 10000)
                    )
            );
        } else {
            views.setViewVisibility(R.id.widget_focus_toggle, View.GONE);
        }

        views.setTextViewText(
                R.id.widget_routines_summary,
                routineDone + "/" + routineTotal + " routines complete"
        );
        views.setTextViewText(R.id.widget_flex_summary, flexDaysLeft + " flex left");

        // Scale bitmap proportionally from launcher cell options
        Bundle options = mgr.getAppWidgetOptions(appWidgetId);
        float density = context.getResources().getDisplayMetrics().density;
        int minWidthDp = options != null ? options.getInt(AppWidgetManager.OPTION_APPWIDGET_MIN_WIDTH, 280) : 280;
        int bitmapW = Math.max(480, Math.round((minWidthDp - 28) * density));
        int bitmapH = Math.max(150, Math.round(bitmapW * 0.28f));

        Bitmap coneBitmap = WidgetConeRenderer.render(
                context,
                bitmapW,
                bitmapH,
                elapsedDays,
                horizonDays,
                paceRatio,
                isBufferWarning
        );
        views.setImageViewBitmap(R.id.widget_cone_chart, coneBitmap);

        mgr.updateAppWidget(appWidgetId, views);
    }
}
