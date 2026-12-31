package org.droidless.scheduling;

import android.os.CountDownTimer;

public final class Countdown extends CountDownTimer {
    public static String log = "";
    private final boolean interrupt;

    public Countdown(long millis, boolean interrupt) {
        super(millis, 10);
        this.interrupt = interrupt;
    }

    @Override public void onTick(long left) {
        log += left + ",";
        if (interrupt) cancel();
    }
    @Override public void onFinish() { log += "end"; }

    public static void begin() {
        log = "";
        new Countdown(25, true).start();
        new Countdown(25, false).start();
        new Countdown(0, false).start();
    }
    public static String report() { return log; }
}
