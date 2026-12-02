package com.kinetic.app.widgets;

import android.appwidget.AppWidgetManager;
import android.appwidget.AppWidgetProvider;
import android.content.Context;
import android.content.Intent;
import android.graphics.Paint;
import android.view.View;
import android.widget.RemoteViews;

import com.kinetic.app.R;

import org.json.JSONArray;
import org.json.JSONObject;

/**
 * Interactive 4x3 Android Checklist Widget for Kinetic's 1 Focus + Supporting Routines.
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
        if (WidgetStorage.ACTION_TOGGLE_TASK.equals(intent.getAction())) {
            String taskId = intent.getStringExtra(WidgetStorage.EXTRA_TASK_ID);
            WidgetStorage.toggleTaskCompletion(context, taskId);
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

        JSONObject snapshot = WidgetStorage.getSnapshot(context);
        JSONArray items = snapshot != null ? snapshot.optJSONArray("items") : null;

        if (items == null || items.length() == 0) {
            views.setViewVisibility(R.id.widget_checklist_empty, View.VISIBLE);
            views.setTextViewText(R.id.widget_checklist_progress, "0/0 DONE");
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
                        "focus".equals(role) ? "PRIMARY FOCUS" : "ROUTINE"
                );
            }

            views.setTextViewText(TITLE_IDS[i], title);
            int flags = Paint.ANTI_ALIAS_FLAG;
            if (completed) {
                flags |= Paint.STRIKE_THRU_TEXT_FLAG;
            }
            views.setInt(TITLE_IDS[i], "setPaintFlags", flags);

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
                            4000 + i
                    )
            );
        }

        mgr.updateAppWidget(appWidgetId, views);
    }
}
