package org.droidless.results;

import android.app.Activity;
import android.app.TabActivity;
import android.content.Intent;
import android.content.SharedPreferences;
import android.os.Bundle;
import android.widget.FrameLayout;
import android.widget.LinearLayout;
import android.widget.TabHost;
import android.widget.TabWidget;
import android.widget.TextView;

/** Embedded activities retain state without sharing the foreground Back stack. */
public final class Tabs extends TabActivity implements SharedPreferences.OnSharedPreferenceChangeListener {
    int changed;
    public void onSharedPreferenceChanged(SharedPreferences prefs, String key) {
        if (!"mode".equals(key) || !Boolean.parseBoolean(prefs.getString(key, "false"))) throw new AssertionError();
        changed++;
    }

    static String events = "";
    public static String report() { return events; }

    @Override public void onCreate(Bundle state) {
        super.onCreate(state);
        SharedPreferences p = getSharedPreferences("tabs", MODE_PRIVATE);
        p.registerOnSharedPreferenceChangeListener(this);
        p.registerOnSharedPreferenceChangeListener(this);
        p.edit().putString("mode", "TrUe").apply();
        p.edit().putString("mode", "TrUe").commit();
        p.unregisterOnSharedPreferenceChangeListener(this);
        p.edit().remove("mode").apply();
        if (changed != 1 || Boolean.parseBoolean(null)) throw new AssertionError();
        TabHost host = new TabHost(this);
        host.setId(android.R.id.tabhost);
        LinearLayout root = new LinearLayout(this);
        root.setOrientation(LinearLayout.VERTICAL);
        TabWidget strip = new TabWidget(this);
        strip.setId(android.R.id.tabs);
        root.addView(strip);
        FrameLayout frame = new FrameLayout(this);
        frame.setId(android.R.id.tabcontent);
        root.addView(frame);
        host.addView(root);
        setContentView(host);
        if (getTabHost() != host) throw new AssertionError();
        for (String title : new String[]{"One", "Two"}) {
            Intent intent = new Intent(this, Panel.class);
            intent.putExtra("title", title);
            host.addTab(host.newTabSpec(title).setIndicator(title).setContent(intent));
        }
    }

    public static final class Panel extends Activity {
        String tag;
        int visits;
        TextView label;

        @Override public void onCreate(Bundle state) {
            super.onCreate(state);
            if (!isChild() || !(getParent() instanceof Tabs)) throw new AssertionError();
            tag = getIntent().getStringExtra("title");
            label = new TextView(this);
            setContentView(label);
            events += "C" + tag;
        }
        @Override public void onResume() {
            super.onResume();
            label.setText(tag + " " + ++visits);
            events += "R" + tag;
        }
        @Override public void onPause() { events += "P" + tag; super.onPause(); }
        @Override public void onDestroy() { events += "D" + tag; super.onDestroy(); }
    }
}
