package org.droidless.scheduling;

import android.app.Activity;
import android.app.LoaderManager;
import android.content.AsyncTaskLoader;
import android.content.Loader;
import android.os.Bundle;
import android.os.Looper;

/** The worker must survive yielding, then dispatch its value on the main looper. */
public final class LoadContract implements LoaderManager.LoaderCallbacks<String> {
    private static String events = "";
    private final Activity host;
    private LoadContract(Activity host) { this.host = host; }

    public static void start(Activity host) {
        LoadContract cb = new LoadContract(host);
        LoaderManager m = host.getLoaderManager();
        Loader<String> loader = m.initLoader(9, null, cb);
        if (m.<String>getLoader(9) != loader || m.initLoader(9, null, cb) != loader) throw new AssertionError();
    }

    public Loader<String> onCreateLoader(int id, Bundle args) {
        if (id != 9 || args != null) throw new AssertionError();
        events += "C";
        return new AsyncTaskLoader<String>(host) {
            protected void onStartLoading() { forceLoad(); }
            public String loadInBackground() {
                if (Thread.currentThread() == Looper.getMainLooper().getThread()) throw new AssertionError();
                events += "W";
                try { Thread.sleep(25); } catch (InterruptedException e) { throw new AssertionError(); }
                return "D";
            }
            protected void onReset() { events += "R"; }
        };
    }

    public void onLoadFinished(Loader<String> loader, String value) {
        if (Thread.currentThread() != Looper.getMainLooper().getThread() ||
                loader.getId() != 9 || !loader.isStarted()) throw new AssertionError();
        events += value;
    }

    public void onLoaderReset(Loader<String> loader) { events += "X"; }
    public static String report() { return events; }
}
