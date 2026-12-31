package org.droidless.scheduling;

import java.util.EnumMap;

public final class Uncaught implements Thread.UncaughtExceptionHandler, Runnable {
    enum Phase { FIRST, SECOND }
    private static String outcome = "";
    private static Thread worker;

    public static void start() {
        Uncaught handler = new Uncaught();
        Thread.setDefaultUncaughtExceptionHandler(handler);
        worker = new Thread(handler);
        worker.start();
    }

    public void run() { throw new IllegalStateException("test"); }

    public void uncaughtException(Thread thread, Throwable err) {
        if (Thread.getDefaultUncaughtExceptionHandler() != this || thread != worker ||
                Thread.currentThread() != thread || !"test".equals(err.getMessage()))
            throw new AssertionError();
        Thread.setDefaultUncaughtExceptionHandler(null);
        EnumMap<Phase, String> values = new EnumMap<>(Phase.class);
        values.put(Phase.SECOND, "2");
        values.put(Phase.FIRST, "1");
        for (String value : values.values()) outcome += value;
    }

    public static boolean passed() {
        return !worker.isAlive() && "12".equals(outcome) && Thread.getDefaultUncaughtExceptionHandler() == null;
    }
}
