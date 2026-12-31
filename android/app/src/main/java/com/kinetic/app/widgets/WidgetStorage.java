package com.kinetic.app.widgets;

import android.app.PendingIntent;
import android.appwidget.AppWidgetManager;
import android.content.ComponentName;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.content.res.Configuration;

import com.kinetic.app.MainActivity;

import org.json.JSONArray;
import org.json.JSONException;
import org.json.JSONObject;

import java.text.SimpleDateFormat;
import java.util.ArrayList;
import java.util.Date;
import java.util.List;
import java.util.Locale;
import java.util.TimeZone;

/**
 * Thread-safe shared state helper between Capacitor JS (KineticWidgetPlugin) and Android Home Screen Widgets.
 */
public final class WidgetStorage {
    private static final String PREFS_NAME = "kinetic_widget_prefs";
    private static final String KEY_SNAPSHOT = "snapshot_json";
    private static final String KEY_PENDING_IDS = "pending_completed_ids";
    private static final String KEY_PENDING_EVENTS = "pending_completed_events";
    public static final String ACTION_TOGGLE_TASK = "com.kinetic.app.WIDGET_ACTION_TOGGLE_TASK";
    public static final String EXTRA_TASK_ID = "task_id";
    private static final Object LOCK = new Object();

    private WidgetStorage() {}

    public static boolean isDarkMode(Context context) {
        int nightModeFlags = context.getResources().getConfiguration().uiMode & Configuration.UI_MODE_NIGHT_MASK;
        return nightModeFlags == Configuration.UI_MODE_NIGHT_YES;
    }

    public static String deviceTodayStr() {
        return new SimpleDateFormat("yyyy-MM-dd", Locale.US).format(new Date());
    }

    private static String utcNowIso() {
        SimpleDateFormat fmt = new SimpleDateFormat("yyyy-MM-dd'T'HH:mm:ss.SSS'Z'", Locale.US);
        fmt.setTimeZone(TimeZone.getTimeZone("UTC"));
        return fmt.format(new Date());
    }

    public static boolean isSnapshotStaleForToday(JSONObject snapshot) {
        if (snapshot == null) return false;
        String snapDate = snapshot.optString("snapshotDate", "");
        if (snapDate == null || snapDate.isEmpty()) return false;
        return !snapDate.equals(deviceTodayStr());
    }

    /**
     * Saves the snapshot while preserving any unacknowledged widget-side completions
     * so rapid background sync races never revert a checkmark tapped on the home screen.
     */
    public static void saveSnapshot(Context context, String jsonStr) {
        synchronized (LOCK) {
            SharedPreferences prefs = context.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE);
            String finalJson = jsonStr;
            List<String> pending = readPendingIdsList(prefs);
            if (!pending.isEmpty()) {
                try {
                    JSONObject incoming = new JSONObject(jsonStr);
                    JSONArray items = incoming.optJSONArray("items");
                    if (items != null) {
                        int addedDone = 0;
                        for (int i = 0; i < items.length(); i++) {
                            JSONObject item = items.optJSONObject(i);
                            if (item == null) continue;
                            String id = item.optString("id", "");
                            if (pending.contains(id) && !item.optBoolean("completed", false)) {
                                item.put("completed", true);
                                addedDone++;
                            }
                        }
                        if (addedDone > 0) {
                            int prevAnchors = incoming.optInt("completedAnchors", 0);
                            incoming.put("completedAnchors", prevAnchors + addedDone);
                        }
                        finalJson = incoming.toString();
                    }
                } catch (JSONException ignored) {
                }
            }
            prefs.edit().putString(KEY_SNAPSHOT, finalJson).apply();
        }
        broadcastRefreshAll(context);
    }

    public static void clearSnapshot(Context context) {
        synchronized (LOCK) {
            SharedPreferences prefs = context.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE);
            prefs.edit().remove(KEY_SNAPSHOT).remove(KEY_PENDING_IDS).remove(KEY_PENDING_EVENTS).apply();
        }
        broadcastRefreshAll(context);
    }

    public static JSONObject getSnapshot(Context context) {
        synchronized (LOCK) {
            SharedPreferences prefs = context.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE);
            String raw = prefs.getString(KEY_SNAPSHOT, null);
            if (raw == null || raw.isEmpty()) return null;
            try {
                return new JSONObject(raw);
            } catch (JSONException e) {
                return null;
            }
        }
    }

    /**
     * Toggles a task's completed state locally in the cached widget snapshot and queues
     * newly completed task IDs so the React layer syncs them to Supabase on next open/resume.
     */
    public static void toggleTaskCompletion(Context context, String taskId) {
        if (taskId == null || taskId.isEmpty()) return;
        synchronized (LOCK) {
            SharedPreferences prefs = context.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE);
            JSONObject snapshot = getSnapshot(context);
            if (snapshot == null) return;

            try {
                JSONArray items = snapshot.optJSONArray("items");
                if (items == null) return;

                List<String> pending = readPendingIdsList(prefs);
                JSONObject pendingEvents = readPendingEventsObject(prefs);
                boolean nowCompleted = false;
                boolean found = false;
                for (int i = 0; i < items.length(); i++) {
                    JSONObject item = items.optJSONObject(i);
                    if (item != null && taskId.equals(item.optString("id"))) {
                        boolean prev = item.optBoolean("completed", false);
                        if (prev && !pending.contains(taskId)) {
                            return;
                        }
                        nowCompleted = !prev;
                        item.put("completed", nowCompleted);
                        found = true;
                        break;
                    }
                }
                if (!found) return;

                int delta = nowCompleted ? 1 : -1;
                int prevAnchors = snapshot.optInt("completedAnchors", 0);
                snapshot.put("completedAnchors", Math.max(0, prevAnchors + delta));

                if (nowCompleted) {
                    if (!pending.contains(taskId)) pending.add(taskId);
                    String tapDayKey = snapshot.optString("snapshotDate", "");
                    if (tapDayKey == null || tapDayKey.isEmpty()) {
                        tapDayKey = deviceTodayStr();
                    }
                    JSONObject evt = new JSONObject();
                    evt.put("id", taskId);
                    evt.put("completedAt", utcNowIso());
                    evt.put("dayKey", tapDayKey);
                    pendingEvents.put(taskId, evt);
                } else {
                    pending.remove(taskId);
                    pendingEvents.remove(taskId);
                }

                prefs.edit()
                        .putString(KEY_SNAPSHOT, snapshot.toString())
                        .putString(KEY_PENDING_IDS, new JSONArray(pending).toString())
                        .putString(KEY_PENDING_EVENTS, pendingEvents.toString())
                        .apply();
            } catch (JSONException ignored) {
                return;
            }
        }
        broadcastRefreshAll(context);
    }

    public static JSONArray getPendingCompletions(Context context) {
        synchronized (LOCK) {
            SharedPreferences prefs = context.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE);
            return new JSONArray(readPendingIdsList(prefs));
        }
    }

    public static JSONArray getPendingCompletionEvents(Context context) {
        synchronized (LOCK) {
            SharedPreferences prefs = context.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE);
            return buildPendingEventsArray(readPendingIdsList(prefs), readPendingEventsObject(prefs));
        }
    }

    public static void ackPendingCompletions(Context context, List<String> ackIds) {
        if (ackIds == null || ackIds.isEmpty()) return;
        synchronized (LOCK) {
            SharedPreferences prefs = context.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE);
            List<String> pending = readPendingIdsList(prefs);
            JSONObject pendingEvents = readPendingEventsObject(prefs);
            if (pending.isEmpty() && pendingEvents.length() == 0) return;
            pending.removeAll(ackIds);
            for (String id : ackIds) {
                pendingEvents.remove(id);
            }
            SharedPreferences.Editor editor = prefs.edit();
            if (pending.isEmpty()) {
                editor.remove(KEY_PENDING_IDS);
            } else {
                editor.putString(KEY_PENDING_IDS, new JSONArray(pending).toString());
            }
            if (pendingEvents.length() == 0) {
                editor.remove(KEY_PENDING_EVENTS);
            } else {
                editor.putString(KEY_PENDING_EVENTS, pendingEvents.toString());
            }
            editor.apply();
        }
    }

    public static JSONArray consumePendingCompletions(Context context) {
        synchronized (LOCK) {
            SharedPreferences prefs = context.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE);
            List<String> pending = readPendingIdsList(prefs);
            prefs.edit().remove(KEY_PENDING_IDS).remove(KEY_PENDING_EVENTS).apply();
            return new JSONArray(pending);
        }
    }

    public static JSONArray consumePendingCompletionEvents(Context context) {
        synchronized (LOCK) {
            SharedPreferences prefs = context.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE);
            List<String> pending = readPendingIdsList(prefs);
            JSONObject pendingEvents = readPendingEventsObject(prefs);
            prefs.edit().remove(KEY_PENDING_IDS).remove(KEY_PENDING_EVENTS).apply();
            return buildPendingEventsArray(pending, pendingEvents);
        }
    }

    private static JSONObject readPendingEventsObject(SharedPreferences prefs) {
        String raw = prefs.getString(KEY_PENDING_EVENTS, null);
        if (raw == null || raw.isEmpty()) return new JSONObject();
        try {
            return new JSONObject(raw);
        } catch (JSONException ignored) {
            return new JSONObject();
        }
    }

    private static JSONArray buildPendingEventsArray(List<String> pendingIds, JSONObject eventsObj) {
        JSONArray result = new JSONArray();
        for (String id : pendingIds) {
            JSONObject evt = eventsObj.optJSONObject(id);
            if (evt != null) {
                result.put(evt);
            } else {
                try {
                    JSONObject fallback = new JSONObject();
                    fallback.put("id", id);
                    result.put(fallback);
                } catch (JSONException ignored) {
                }
            }
        }
        return result;
    }

    private static List<String> readPendingIdsList(SharedPreferences prefs) {
        List<String> list = new ArrayList<>();
        String raw = prefs.getString(KEY_PENDING_IDS, null);
        if (raw == null || raw.isEmpty()) return list;
        try {
            JSONArray arr = new JSONArray(raw);
            for (int i = 0; i < arr.length(); i++) {
                String id = arr.optString(i, null);
                if (id != null && !id.isEmpty()) list.add(id);
            }
        } catch (JSONException ignored) {
        }
        return list;
    }

    public static void broadcastRefreshAll(Context context) {
        AppWidgetManager mgr = AppWidgetManager.getInstance(context);
        if (mgr == null) return;

        int[] bufferIds = mgr.getAppWidgetIds(new ComponentName(context, KineticBufferWidgetProvider.class));
        if (bufferIds != null && bufferIds.length > 0) {
            KineticBufferWidgetProvider.updateAll(context, mgr, bufferIds);
        }

        int[] checklistIds = mgr.getAppWidgetIds(new ComponentName(context, KineticChecklistWidgetProvider.class));
        if (checklistIds != null && checklistIds.length > 0) {
            KineticChecklistWidgetProvider.updateAll(context, mgr, checklistIds);
        }
    }

    public static PendingIntent buildLaunchAppPendingIntent(Context context, int requestCode) {
        Intent launchIntent = new Intent(context, MainActivity.class);
        launchIntent.setFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_CLEAR_TOP);
        return PendingIntent.getActivity(
                context,
                requestCode,
                launchIntent,
                PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE
        );
    }

    public static PendingIntent buildTogglePendingIntent(
            Context context,
            Class<?> receiverClass,
            String taskId,
            int requestCode
    ) {
        Intent intent = new Intent(context, receiverClass);
        intent.setPackage(context.getPackageName());
        intent.setAction(ACTION_TOGGLE_TASK);
        intent.putExtra(EXTRA_TASK_ID, taskId);
        return PendingIntent.getBroadcast(
                context,
                requestCode,
                intent,
                PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE
        );
    }
}
