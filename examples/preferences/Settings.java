package org.droidless.preferences;

import android.os.Bundle;
import android.preference.ListPreference;
import android.preference.Preference;
import android.preference.PreferenceActivity;
import android.preference.PreferenceManager;

@SuppressWarnings("deprecation")
public final class Settings extends PreferenceActivity implements Preference.OnPreferenceChangeListener {
    @Override protected void onPostCreate(Bundle state) {
        super.onPostCreate(state);
        PreferenceManager.setDefaultValues(this, R.xml.settings, true);
        addPreferencesFromResource(R.xml.settings);
        findPreference("step").setOnPreferenceChangeListener(this);
        findPreference("letter").setOnPreferenceChangeListener(this);
    }

    @Override public boolean onPreferenceChange(Preference pref, Object value) {
        if ("step".equals(pref.getKey())) {
            if ("0".equals(value)) return false;
            pref.setSummary((String) value);
            return true;
        }
        ListPreference options = (ListPreference) pref;
        int n = options.findIndexOfValue((String) value);
        if (n == 1) return false;
        options.setSummary(options.getEntries()[n]);
        return true;
    }
}
