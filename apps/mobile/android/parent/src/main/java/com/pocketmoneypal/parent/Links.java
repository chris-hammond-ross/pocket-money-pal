package com.pocketmoneypal.parent;

import java.io.UnsupportedEncodingException;
import java.net.URI;
import java.net.URISyntaxException;
import java.net.URLDecoder;
import java.util.Locale;

/**
 * The pairing (or setup) links that reach the app from outside it (ADR 0038): the kiosk QR's
 * link through Play's install referrer, an App Link on the relay ({@code https://*.pocketmoneypal.app}),
 * or the Get the app button's {@code pocketmoneypal-parent://pair?url=…} when the app is
 * installed already. Plain Java (no {@code android.net.Uri}), so it's unit-tested on the JVM.
 */
final class Links {
    private Links() {}

    /** {@code REFERRER_URL_KEY} in @pmp/shared: the referrer is {@code pmp_url=<encoded link>}. */
    static final String REFERRER_KEY = "pmp_url";
    /** {@code PARENT_APP_SCHEME} in @pmp/shared. */
    static final String SCHEME = "pocketmoneypal-parent";

    /** The pairing link in Play's install referrer, or null (organic installs say {@code utm_source=…}). */
    static String fromReferrer(String referrer) {
        String link = queryValue(referrer, REFERRER_KEY);
        return isPairingUrl(link) ? link : null;
    }

    /**
     * The pairing link an opened URL stands for: an App Link is the link itself, the custom
     * scheme carries it in {@code url}. Null for anything else.
     */
    static String fromOpened(String opened) {
        if (opened == null) return null;
        URI uri = parse(opened);
        if (uri == null || uri.getScheme() == null) return null;
        if (SCHEME.equals(uri.getScheme().toLowerCase(Locale.ROOT))) {
            String link = queryValue(uri.getRawQuery(), "url");
            return isPairingUrl(link) ? link : null;
        }
        return isPairingUrl(opened) ? opened : null;
    }

    /**
     * A family server's pairing or setup link: {@code http(s)://host[:port]/parent/pair?code=…}
     * or {@code …/setup…}. The same test as {@code Addresses.isPairingLink}, for a string.
     */
    static boolean isPairingUrl(String link) {
        if (link == null) return false;
        URI uri = parse(link);
        if (uri == null || uri.getScheme() == null || uri.getHost() == null) return false;
        String scheme = uri.getScheme().toLowerCase(Locale.ROOT);
        if (!scheme.equals("http") && !scheme.equals("https")) return false;
        String path = uri.getPath() == null ? "" : uri.getPath();
        if (path.equals("/setup") || path.startsWith("/setup/")) return true;
        String code = queryValue(uri.getRawQuery(), "code");
        return path.equals("/parent/pair") && code != null && !code.trim().isEmpty();
    }

    /** One value from a raw (encoded) query string, decoded; null when it isn't there. */
    static String queryValue(String rawQuery, String key) {
        if (rawQuery == null) return null;
        for (String pair : rawQuery.split("&")) {
            int eq = pair.indexOf('=');
            String name = eq < 0 ? pair : pair.substring(0, eq);
            if (!key.equals(decode(name))) continue;
            return eq < 0 ? "" : decode(pair.substring(eq + 1));
        }
        return null;
    }

    private static String decode(String value) {
        try {
            return URLDecoder.decode(value, "UTF-8");
        } catch (UnsupportedEncodingException | IllegalArgumentException e) {
            return value;
        }
    }

    private static URI parse(String value) {
        try {
            return new URI(value.trim());
        } catch (URISyntaxException e) {
            return null;
        }
    }
}
