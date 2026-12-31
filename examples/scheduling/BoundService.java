package org.droidless.scheduling;

import android.app.Service;
import android.content.ComponentName;
import android.content.Context;
import android.content.Intent;
import android.content.ServiceConnection;
import android.os.Binder;
import android.os.IBinder;

public final class BoundService extends Service {
    private static String log = "";
    private static final Client a = new Client("A"), b = new Client("B");
    private final Binder binder = new Binder();
    private static IBinder seen;

    public static String report() { return log; }
    public static void bind(Context host) {
        log = "";
        seen = null;
        Intent intent = new Intent(host, BoundService.class);
        host.bindService(intent, a, Context.BIND_AUTO_CREATE);
        host.bindService(intent, b, Context.BIND_AUTO_CREATE);
    }
    public static void startAndUnbind(Context host) {
        host.startService(new Intent(host, BoundService.class));
        host.unbindService(a);
    }
    public static void unbindLast(Context host) { host.unbindService(b); }
    public static void rebind(Context host) {
        host.bindService(new Intent(host, BoundService.class), a, Context.BIND_AUTO_CREATE);
    }
    public static void stop(Context host) { host.stopService(new Intent(host, BoundService.class)); }
    public static void release(Context host) { host.unbindService(a); }

    @Override public void onCreate() { log += "+"; }
    @Override public IBinder onBind(Intent intent) { log += "b"; return binder; }
    @Override public boolean onUnbind(Intent intent) { log += "u"; return true; }
    @Override public void onRebind(Intent intent) { log += "r"; }
    @Override public void onDestroy() { log += "-"; }

    static final class Client implements ServiceConnection {
        final String name;
        Client(String name) { this.name = name; }
        public void onServiceConnected(ComponentName component, IBinder token) {
            if (component == null || token == null || (seen != null && seen != token)) throw new AssertionError();
            seen = token;
            log += name;
        }
        public void onServiceDisconnected(ComponentName component) { throw new AssertionError(); }
    }
}
