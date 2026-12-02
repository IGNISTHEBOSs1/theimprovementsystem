package com.kinetic.app.widgets;

import android.appwidget.AppWidgetManager;
import android.appwidget.AppWidgetProvider;
import android.content.Context;
import android.content.Intent;
import android.graphics.Paint;
import android.view.View;
import android.widget.RemoteViews;

import androidx.core.content.ContextCompat;

import com.kinetic.app.R;

import org.json.JSONArray;
import org.json.JSONObject;

/**
 * Interactive 4x3 Android Checklist Widget for Kinetic's 1 Locked Focus + up to 5 Routines.
 */
public class KineticChecklistWidgetProvider extends AppWidgetProvider {

    private static final int[] ROW_IDS = {
            R.id.widget_row_0,
            R.id.widget_row_1,
            R.id.widget_row_2,
            R.id.widget_row_3,
            R.id.widget_row_4,
            R.id.widget_row_5,
    };

    private static final int[] TOGGLE_IDS = {
            R.id.widget_row_toggle_0,
            R.id.widget_row_toggle_1,
            R.id.widget_row_toggle_2,
            R.id.widget_row_toggle_3,
            R.id.widget_row_toggle_4,
            R.id.widget_row_toggle_5,
    };

    private static final int[] CONTENT_IDS = {
            R.id.widget_row_content_0,
            R.id.widget_row_content_1,
            R.id.widget_row_content_2,
            R.id.widget_row_content_3,
            R.id.widget_row_content_4,
            R.id.widget_row_content_5,
    };

    private static final int[] TITLE_IDS = {
            R.id.widget_row_title_0,
            R.id.widget_row_title_1,
            R.id.widget_row_title_2,
            R.id.widget_row_title_3,
            R.id.widget_row_title_4,
            R.id.widget_row_title_5,
    };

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
    public void onReceive(Context context, Intent intent) {
        super.onReceive(context, intent);
        String action = intent != null ? intent.getAction() : null;
        if (WidgetStorage.ACTION_TOGGLE_TASK.equals(action)) {
            String taskId = intent.getStringExtra(WidgetStorage.EXTRA_TASK_ID);
            WidgetStorage.toggleTaskCompletion(context, taskId);
        } else if (Intent.ACTION_DATE_CHANGED.equals(action)
                || Intent.ACTION_TIME_CHANGED.equals(action)
                || Intent.ACTION_TIMEZONE_CHANGED.equals(action)) {
            WidgetStorage.broadcastRefreshAll(context);
        }
    }

    private static void updateWidget(Context context, AppWidgetManager mgr, int appWidgetId) {
        RemoteViews views = new RemoteViews(context.getPackageName(), R.layout.widget_kinetic_checklist);
        views.setOnClickPendingIntent(
                android.R.id.background,
                WidgetStorage.buildLaunchAppPendingIntent(context, 3001)
        );
        views.setOnClickPendingIntent(
                R.id.widget_checklist_header,
                WidgetStorage.buildLaunchAppPendingIntent(context, 3002)
        );
        views.setOnClickPendingIntent(
                R.id.widget_checklist_empty,
                WidgetStorage.buildLaunchAppPendingIntent(context, 3003)
        );

        JSONObject snapshot = WidgetStorage.getSnapshot(context);
        boolean staleDay = WidgetStorage.isSnapshotStaleForToday(snapshot);
        JSONArray items = snapshot != null ? snapshot.optJSONArray("items") : null;

        int elapsedDays = snapshot != null ? Math.max(1, snapshot.optInt("elapsedDays", 1)) : 1;
        int horizonDays = snapshot != null ? Math.max(1, snapshot.optInt("horizonDays", 90)) : 90;
        int flexLeft = snapshot != null ? Math.max(0, snapshot.optInt("bufferDaysRemaining", 9)) : 9;

        views.setTextViewText(
                R.id.widget_checklist_footer,
                staleDay
                        ? "Previous day cached · Tap to sync today"
                        : "DAY " + elapsedDays + " / " + horizonDays + " · " + flexLeft + " flex left"
        );

        if (staleDay || items == null || items.length() == 0) {
            views.setViewVisibility(R.id.widget_checklist_empty, View.VISIBLE);
            views.setTextViewText(
                    R.id.widget_checklist_empty,
                    staleDay
                            ? "New day started. Tap to sync today's focus and routines."
                            : "Tap to open Kinetic and load your active focus & routines."
            );
            views.setTextViewText(
                    R.id.widget_checklist_progress,
                    staleDay ? "SYNC NEEDED" : "0/0 DONE"
            );
            for (int rowId : ROW_IDS) {
                views.setViewVisibility(rowId, View.GONE);
            }
            mgr.updateAppWidget(appWidgetId, views);
            return;
        }

        views.setViewVisibility(R.id.widget_checklist_empty, View.GONE);

        int totalCount = items.length();
        int doneCount = 0;
        for (int i = 0; i < totalCount; i++) {
            JSONObject it = items.optJSONObject(i);
            if (it != null && it.optBoolean("completed", false)) doneCount++;
        }
        views.setTextViewText(R.id.widget_checklist_progress, doneCount + "/" + totalCount + " DONE");

        for (int i = 0; i < ROW_IDS.length; i++) {
            if (i >= totalCount) {
                views.setViewVisibility(ROW_IDS[i], View.GONE);
                continue;
            }
            JSONObject item = items.optJSONObject(i);
            if (item == null) {
                views.setViewVisibility(ROW_IDS[i], View.GONE);
                continue;
            }

            views.setViewVisibility(ROW_IDS[i], View.VISIBLE);
            String id = item.optString("id", "");
            String title = item.optString("title", "Task");
            String role = item.optString("role", "routine");
            boolean completed = item.optBoolean("completed", false);

            if (i == 0) {
                views.setTextViewText(
                        R.id.widget_row_tag_0,
                        "focus".equals(role) ? "PRIMARY FOCUS · LOCKED" : "ROUTINE"
                );
            }

            views.setTextViewText(TITLE_IDS[i], title);
            views.setTextColor(
                    TITLE_IDS[i],
                    ContextCompat.getColor(
                            context,
                            completed ? R.color.widget_text_secondary : R.color.widget_text_primary
                    )
            );

            int flags = Paint.ANTI_ALIAS_FLAG;
            if (completed) {
                flags |= Paint.STRIKE_THRU_TEXT_FLAG;
            }
            views.setInt(TITLE_IDS[i], "setPaintFlags", flags);

            views.setOnClickPendingIntent(
                    CONTENT_IDS[i],
                    WidgetStorage.buildLaunchAppPendingIntent(context, 3500 + i)
            );

            views.setImageViewResource(
                    TOGGLE_IDS[i],
                    completed ? R.drawable.ic_widget_check_done : R.drawable.ic_widget_check_open
            );
            views.setOnClickPendingIntent(
                    TOGGLE_IDS[i],
                    WidgetStorage.buildTogglePendingIntent(
                            context,
                            KineticChecklistWidgetProvider.class,
                            id,
                            4000 + Math.abs(id.hashCode() % 10000)
                    )
            );
        }

        mgr.updateAppWidget(appWidgetId, views);
    }
}
