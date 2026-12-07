package com.pocketmoneypal.kiosk;

import android.content.Context;
import android.os.PowerManager;
import android.util.Log;

import org.json.JSONException;
import org.json.JSONObject;

/**
 * A surprise quest wakes the tablet (ADR 0040): when one goes live, the screen turns on and stays
 * bright until it's grabbed, expires or is taken back, so the kids see its countdown and hear its
 * alarm. The kids' screen shows over the lock screen ({@link MainActivity}), so nobody has to
 * unlock it. Always, quiet hours included: a parent chose to send it.
 *
 * <p>No business logic: it reacts to the server's {@code surprise.*} events, as the kids' screen
 * does. The page itself plays the alarm once it's showing again.
 */
final class SurpriseWake implements LocalEvents.Listener {
    /** If a live surprise has no expiry, or its end never arrives. */
    private static final long FALLBACK_MS = 5 * 60_000;
    /** The most the screen is held on for one surprise. */
    private static final long MAX_MS = 30 * 60_000;
    /** At least this long, so a clock skew can't make the wake a blink. */
    private static final long MIN_MS = 15_000;

    private final PowerManager.WakeLock screen;
    /** The run holding the screen on, or -1. */
    private long holding = -1;

    // SCREEN_BRIGHT_WAKE_LOCK and ACQUIRE_CAUSES_WAKEUP are deprecated in favour of an activity's
    // turn-screen-on flags, which need the activity in front: from the background (the server's
    // process) this is the way to wake the screen. Needs TURN_SCREEN_ON from Android 14.
    @SuppressWarnings("deprecation")
    SurpriseWake(Context context) {
        PowerManager power = (PowerManager) context.getSystemService(Context.POWER_SERVICE);
        screen = power.newWakeLock(PowerManager.SCREEN_BRIGHT_WAKE_LOCK
                | PowerManager.ACQUIRE_CAUSES_WAKEUP
                | PowerManager.ON_AFTER_RELEASE, "pmp:surprise");
        screen.setReferenceCounted(false);
    }

    @Override
    public void onMessage(String text) {
        // Cheap filter first: the feed carries every event the screens get.
        if (!text.contains("\"surprise.")) return;
        JSONObject event;
        try {
            event = new JSONObject(text);
        } catch (JSONException e) {
            return;
        }
        String type = event.optString("type");
        JSONObject run = event.optJSONObject("run");
        if (run == null) return;
        long id = run.optLong("id", -1);
        switch (type) {
            case "surprise.live":
                wake(id, run);
                break;
            case "surprise.grabbed":
            case "surprise.expired":
            case "surprise.cancelled":
                end(id);
                break;
            default:
                break;
        }
    }

    private synchronized void wake(long id, JSONObject run) {
        long hold = FALLBACK_MS;
        if (!run.isNull("expiresAt")) {
            long left = run.optLong("expiresAt") - System.currentTimeMillis();
            hold = Math.max(MIN_MS, Math.min(MAX_MS, left + 5_000));
        }
        holding = id;
        screen.acquire(hold);
        Log.i(ServerService.TAG, "surprise " + id + " is live: screen on for up to " + hold / 1000 + " s");
    }

    private synchronized void end(long id) {
        if (id != holding) return;
        holding = -1;
        // ON_AFTER_RELEASE: the screen then sleeps after the tablet's usual timeout, not at once.
        if (screen.isHeld()) screen.release();
    }

    synchronized void stop() {
        holding = -1;
        if (screen.isHeld()) screen.release();
    }
}
