package org.droidless.scheduling;

import android.app.AlarmManager;
import android.app.PendingIntent;
import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;
import android.content.IntentFilter;
import android.os.Looper;
import android.os.SystemClock;

/** Check snapshot timing, cancellation, registered and manifest delivery in the same process. */
public final class AlarmReceiver extends BroadcastReceiver {
    static final String ACTION = "org.droidless.scheduling.TICK";
    static AlarmReceiver live;
    static String log = "";
    public static String report() { return log; }

    @Override public void onReceive(Context host, Intent intent) {
        if (host == null || Thread.currentThread() != Looper.getMainLooper().getThread())
            throw new AssertionError("wrong delivery context");
        log += (this == live ? "D" : "M") + intent.getStringExtra("value");
        intent.putExtra("value", "mutated");
    }

    public static void schedule(Context host) {
        log = "";
        live = new AlarmReceiver();
        host.registerReceiver(live, new IntentFilter(ACTION));
        AlarmManager alarms = (AlarmManager)host.getSystemService(Context.ALARM_SERVICE);
        Intent event = new Intent(ACTION).putExtra("value", "A");
        PendingIntent first = PendingIntent.getBroadcast(host, 7, event, 0);
        event.putExtra("value", "B");
        if (first != PendingIntent.getBroadcast(host, 7, event, 0))
            throw new AssertionError("extras must not split PendingIntent identity");
        long now = SystemClock.elapsedRealtime();
        alarms.set(AlarmManager.ELAPSED_REALTIME, now + 3, first);
        alarms.set(AlarmManager.ELAPSED_REALTIME, now + 5, first);
        PendingIntent other = PendingIntent.getBroadcast(host, 8, event, PendingIntent.FLAG_CANCEL_CURRENT);
        alarms.set(AlarmManager.ELAPSED_REALTIME_WAKEUP, now + 7, other);
        alarms.cancel(PendingIntent.getBroadcast(host, 8, event, 0));
        PendingIntent later = PendingIntent.getBroadcast(host, 9, event, 0);
        alarms.set(AlarmManager.RTC_WAKEUP, System.currentTimeMillis() + 10, later);
        event.putExtra("value", "C");
        PendingIntent.getBroadcast(host, 9, event, PendingIntent.FLAG_UPDATE_CURRENT);
        event.putExtra("value", "D");
    }

    public static void finish(Context host) {
        host.unregisterReceiver(live);
        Intent event = new Intent(ACTION).putExtra("value", "E");
        host.sendBroadcast(event);
        event.putExtra("value", "F");
    }
}
