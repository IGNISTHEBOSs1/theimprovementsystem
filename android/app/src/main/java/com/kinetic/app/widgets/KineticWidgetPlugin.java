package com.kinetic.app.widgets;

import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;

import org.json.JSONArray;

/**
 * Capacitor native bridge syncing live Kinetic dashboard state to Android Home Screen Widgets
 * and returning widget-initiated task completions on resume.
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
    public void consumePendingCompletions(PluginCall call) {
        JSONArray ids = WidgetStorage.consumePendingCompletions(getContext());
        JSObject result = new JSObject();
        result.put("ids", ids);
        call.resolve(result);
    }

    @PluginMethod
    public void clearSnapshot(PluginCall call) {
        WidgetStorage.clearSnapshot(getContext());
        call.resolve();
    }
}
