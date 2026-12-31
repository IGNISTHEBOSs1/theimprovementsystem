package com.kinetic.app.widgets;

import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;

import org.json.JSONArray;

import java.util.ArrayList;
import java.util.List;

/**
 * Capacitor native bridge syncing live Kinetic dashboard state to Android Home Screen Widgets
 * and returning widget-initiated task completions on resume with ack safety.
 */
@CapacitorPlugin(name = "KineticWidget")
public class KineticWidgetPlugin extends Plugin {

    @PluginMethod
    public void syncSnapshot(PluginCall call) {
        JSObject data = call.getData();
        if (data == null) {
            call.resolve();
            return;
        }
        WidgetStorage.saveSnapshot(getContext(), data.toString());
        call.resolve();
    }

    @PluginMethod
    public void getPendingCompletions(PluginCall call) {
        JSONArray ids = WidgetStorage.getPendingCompletions(getContext());
        JSONArray events = WidgetStorage.getPendingCompletionEvents(getContext());
        JSObject result = new JSObject();
        result.put("ids", ids);
        result.put("events", events);
        call.resolve(result);
    }

    @PluginMethod
    public void ackPendingCompletions(PluginCall call) {
        JSONArray arr = call.getArray("ids");
        List<String> ackIds = new ArrayList<>();
        if (arr != null) {
            for (int i = 0; i < arr.length(); i++) {
                String id = arr.optString(i, null);
                if (id != null && !id.isEmpty()) {
                    ackIds.add(id);
                }
            }
        }
        WidgetStorage.ackPendingCompletions(getContext(), ackIds);
        call.resolve();
    }

    @PluginMethod
    public void consumePendingCompletions(PluginCall call) {
        JSONArray events = WidgetStorage.consumePendingCompletionEvents(getContext());
        JSONArray ids = new JSONArray();
        for (int i = 0; i < events.length(); i++) {
            org.json.JSONObject evt = events.optJSONObject(i);
            if (evt != null) {
                String id = evt.optString("id", "");
                if (!id.isEmpty()) ids.put(id);
            }
        }
        JSObject result = new JSObject();
        result.put("ids", ids);
        result.put("events", events);
        call.resolve(result);
    }

    @PluginMethod
    public void clearSnapshot(PluginCall call) {
        WidgetStorage.clearSnapshot(getContext());
        call.resolve();
    }
}
