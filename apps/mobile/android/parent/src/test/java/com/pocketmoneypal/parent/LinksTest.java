package com.pocketmoneypal.parent;

import static org.junit.Assert.assertEquals;
import static org.junit.Assert.assertFalse;
import static org.junit.Assert.assertNull;
import static org.junit.Assert.assertTrue;

import org.junit.Test;

import java.net.URLEncoder;

/** The links that reach the app from Play's referrer, App Links and the custom scheme (ADR 0038). */
public class LinksTest {
    private static String enc(String value) throws Exception {
        return URLEncoder.encode(value, "UTF-8");
    }

    @Test
    public void readsThePairingLinkFromTheReferrer() throws Exception {
        String link = "https://abc.pocketmoneypal.app/parent/pair?code=K7QM4PXD";
        // What Play hands over: the referrer exactly as playStoreUrl gave it (encoded once).
        assertEquals(link, Links.fromReferrer("pmp_url=" + enc(link)));
    }

    @Test
    public void keepsASetupLinkAndALanAddressIntact() throws Exception {
        String link = "http://192.168.1.20:4789/setup?token=a+b/c=&x=1";
        assertEquals(link, Links.fromReferrer("pmp_url=" + enc(link)));
    }

    @Test
    public void ignoresOrganicInstallsAndOtherLinks() throws Exception {
        assertNull(Links.fromReferrer("utm_source=google-play&utm_medium=organic"));
        assertNull(Links.fromReferrer(null));
        assertNull(Links.fromReferrer(""));
        assertNull(Links.fromReferrer("pmp_url=" + enc("https://evil.example/")));
        assertNull(Links.fromReferrer("pmp_url=" + enc("javascript:alert(1)")));
        assertNull(Links.fromReferrer("pmp_url=" + enc("https://x.pocketmoneypal.app/parent/pair")));
    }

    @Test
    public void anAppLinkIsTheLinkItself() {
        String link = "https://abc.pocketmoneypal.app/parent/pair?code=K7QM4PXD&moved=1";
        assertEquals(link, Links.fromOpened(link));
        assertEquals("https://abc.pocketmoneypal.app/setup?token=t0k", Links.fromOpened("https://abc.pocketmoneypal.app/setup?token=t0k"));
        assertNull(Links.fromOpened("https://abc.pocketmoneypal.app/parent"));
    }

    @Test
    public void theCustomSchemeCarriesTheLink() throws Exception {
        String link = "http://192.168.1.20:4789/parent/pair?code=K7QM4PXD";
        assertEquals(link, Links.fromOpened("pocketmoneypal-parent://pair?url=" + enc(link)));
        assertNull(Links.fromOpened("pocketmoneypal-parent://pair?url=" + enc("https://evil.example/x")));
        assertNull(Links.fromOpened("pocketmoneypal-parent://pair"));
        assertNull(Links.fromOpened(null));
    }

    @Test
    public void pairingUrlsAreThePairAndSetupPaths() {
        assertTrue(Links.isPairingUrl("http://10.0.0.5:4789/parent/pair?code=ABCD1234"));
        assertTrue(Links.isPairingUrl("https://family.tail1234.ts.net/setup"));
        assertFalse(Links.isPairingUrl("http://10.0.0.5:4789/parent/pair?code="));
        assertFalse(Links.isPairingUrl("ftp://10.0.0.5/setup"));
        assertFalse(Links.isPairingUrl("not a url"));
    }
}
