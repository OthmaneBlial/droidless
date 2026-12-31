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
        findPreference("letter").setOnPreferenceChangeListener(this);
    }

    @Override public boolean onPreferenceChange(Preference pref, Object value) {
        ListPreference options = (ListPreference) pref;
        int n = options.findIndexOfValue((String) value);
        if (n == 1) return false;
        options.setSummary(options.getEntries()[n]);
        return true;
    }
}
