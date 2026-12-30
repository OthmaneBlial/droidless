package org.droidless.scheduling;

import android.app.IntentService;
import android.content.Context;
import android.content.Intent;
import android.os.Looper;

/** The second start must wait for the first handler to finish sleeping. */
public final class SerialService extends IntentService {
    private static String log = "";
    private Thread worker;
    public SerialService() { super("serial"); }

    public static void send(Context host) {
        log = "";
        Intent i = new Intent(host, SerialService.class);
        host.startService(i.putExtra("key", "A"));
        host.startService(i.putExtra("key", "B"));
        i.putExtra("key", "changed");
    }
    public static String report() { return log; }
    private static boolean main() { return Thread.currentThread() == Looper.getMainLooper().getThread(); }
    @Override public void onCreate() {
        super.onCreate();
        if (!main()) throw new AssertionError("creation thread");
        log += "+";
    }
    @Override protected void onHandleIntent(Intent intent) {
        if (worker == null) worker = Thread.currentThread();
        if (main() || worker != Thread.currentThread()) throw new AssertionError("queue thread");
        log += intent.getStringExtra("key");
        try { Thread.sleep(5); } catch (InterruptedException e) { throw new AssertionError(e); }
        log += ".";
    }
    @Override public void onDestroy() {
        if (!main()) throw new AssertionError("destruction thread");
        log += "-";
        super.onDestroy();
    }
}
