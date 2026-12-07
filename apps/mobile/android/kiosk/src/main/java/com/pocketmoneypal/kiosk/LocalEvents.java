package com.pocketmoneypal.kiosk;

import android.util.Base64;
import android.util.Log;

import java.io.BufferedInputStream;
import java.io.ByteArrayOutputStream;
import java.io.DataInputStream;
import java.io.IOException;
import java.io.InputStream;
import java.io.OutputStream;
import java.net.InetSocketAddress;
import java.net.Socket;
import java.nio.charset.StandardCharsets;
import java.security.SecureRandom;

/**
 * The server's WebSocket events (`/ws`, the same feed the screens get), read in the server's
 * own process so the app can act on them with the screen off: the kids' screen's WebView is
 * paused then, and Android freezes its process soon after (ADR 0040). It connects to this
 * device's server only, keeps trying while the server starts or restarts, and hands each text
 * message to the listener.
 *
 * <p>A minimal RFC 6455 client: no extensions, text messages (fragmented or not), pings
 * answered, anything over {@link #MAX_MESSAGE} skipped. Enough for a loopback connection to our
 * own server, without a library.
 */
final class LocalEvents {
    interface Listener {
        /** A text message from the server. Called on the reading thread. */
        void onMessage(String text);
    }

    private static final String HOST = "127.0.0.1";
    private static final int MAX_MESSAGE = 1 << 20;
    private static final long RETRY_MS = 3000;

    private final int port;
    private final Listener listener;
    private final SecureRandom random = new SecureRandom();
    private volatile boolean stopped;
    private volatile Socket socket;

    LocalEvents(int port, Listener listener) {
        this.port = port;
        this.listener = listener;
    }

    void start() {
        Thread thread = new Thread(this::run, "local-events");
        thread.setDaemon(true);
        thread.start();
    }

    void stop() {
        stopped = true;
        Socket s = socket;
        if (s != null) {
            try {
                s.close();
            } catch (IOException ignored) {
                // closing anyway
            }
        }
    }

    private void run() {
        while (!stopped) {
            try (Socket s = new Socket()) {
                socket = s;
                s.connect(new InetSocketAddress(HOST, port), 2000);
                handshake(s);
                Log.i(ServerService.TAG, "listening to the server's events");
                read(new DataInputStream(new BufferedInputStream(s.getInputStream())), s.getOutputStream());
            } catch (IOException e) {
                // Not up yet, restarting, or stopped: try again shortly.
            } finally {
                socket = null;
            }
            if (stopped) return;
            try {
                Thread.sleep(RETRY_MS);
            } catch (InterruptedException e) {
                return;
            }
        }
    }

    private void handshake(Socket s) throws IOException {
        byte[] nonce = new byte[16];
        random.nextBytes(nonce);
        String key = Base64.encodeToString(nonce, Base64.NO_WRAP);
        String request = "GET /ws HTTP/1.1\r\n"
                + "Host: " + HOST + ":" + port + "\r\n"
                + "Upgrade: websocket\r\n"
                + "Connection: Upgrade\r\n"
                + "Sec-WebSocket-Key: " + key + "\r\n"
                + "Sec-WebSocket-Version: 13\r\n\r\n";
        OutputStream out = s.getOutputStream();
        out.write(request.getBytes(StandardCharsets.US_ASCII));
        out.flush();
        // The status line, then headers up to the blank line. Only the status matters here.
        InputStream in = s.getInputStream();
        String status = readLine(in);
        if (status == null || !status.startsWith("HTTP/1.1 101")) {
            throw new IOException("no upgrade: " + status);
        }
        String line;
        do {
            line = readLine(in);
            if (line == null) throw new IOException("closed during the handshake");
        } while (!line.isEmpty());
    }

    /** One CRLF-terminated line, read a byte at a time so nothing after the headers is consumed. */
    private static String readLine(InputStream in) throws IOException {
        ByteArrayOutputStream line = new ByteArrayOutputStream();
        int b;
        while ((b = in.read()) != -1) {
            if (b == '\n') {
                byte[] bytes = line.toByteArray();
                int n = bytes.length > 0 && bytes[bytes.length - 1] == '\r' ? bytes.length - 1 : bytes.length;
                return new String(bytes, 0, n, StandardCharsets.US_ASCII);
            }
            if (line.size() > 8192) throw new IOException("header line too long");
            line.write(b);
        }
        return null;
    }

    private void read(DataInputStream in, OutputStream out) throws IOException {
        ByteArrayOutputStream message = new ByteArrayOutputStream();
        boolean skipping = false;
        boolean inText = false;
        while (!stopped) {
            int b0 = in.readUnsignedByte();
            int b1 = in.readUnsignedByte();
            boolean fin = (b0 & 0x80) != 0;
            int opcode = b0 & 0x0F;
            boolean masked = (b1 & 0x80) != 0;
            long length = b1 & 0x7F;
            if (length == 126) length = in.readUnsignedShort();
            else if (length == 127) length = in.readLong();
            if (length < 0) throw new IOException("bad frame length");
            byte[] mask = null;
            if (masked) {
                mask = new byte[4];
                in.readFully(mask);
            }
            boolean control = (opcode & 0x08) != 0;
            if (control) {
                if (length > 125) throw new IOException("control frame too long");
                byte[] payload = payload(in, (int) length, mask);
                if (opcode == 0x8) return; // close
                if (opcode == 0x9) send(out, 0xA, payload); // ping → pong
                continue;
            }
            if (opcode == 0x1) {
                message.reset();
                inText = true;
                skipping = false;
            } else if (opcode != 0x0 || !inText) {
                // Binary, or a stray continuation: not ours, skip it.
                skip(in, length);
                inText = false;
                continue;
            }
            if (skipping || message.size() + length > MAX_MESSAGE) {
                skipping = true;
                skip(in, length);
            } else {
                message.write(payload(in, (int) length, mask));
            }
            if (fin) {
                inText = false;
                if (!skipping) deliver(message.toString(StandardCharsets.UTF_8.name()));
                message.reset();
                skipping = false;
            }
        }
    }

    private void deliver(String text) {
        try {
            listener.onMessage(text);
        } catch (RuntimeException e) {
            Log.w(ServerService.TAG, "an event's listener failed", e);
        }
    }

    private static byte[] payload(DataInputStream in, int length, byte[] mask) throws IOException {
        byte[] data = new byte[length];
        in.readFully(data);
        if (mask != null) {
            for (int i = 0; i < length; i++) data[i] ^= mask[i % 4];
        }
        return data;
    }

    private static void skip(DataInputStream in, long length) throws IOException {
        while (length > 0) {
            long skipped = in.skip(length);
            if (skipped <= 0) {
                if (in.read() == -1) throw new IOException("closed mid-frame");
                skipped = 1;
            }
            length -= skipped;
        }
    }

    /** A client frame: always masked (RFC 6455 §5.3). */
    private void send(OutputStream out, int opcode, byte[] payload) throws IOException {
        byte[] mask = new byte[4];
        random.nextBytes(mask);
        ByteArrayOutputStream frame = new ByteArrayOutputStream();
        frame.write(0x80 | opcode);
        frame.write(0x80 | payload.length); // control frames only: ≤ 125 bytes
        frame.write(mask);
        for (int i = 0; i < payload.length; i++) frame.write(payload[i] ^ mask[i % 4]);
        synchronized (this) {
            out.write(frame.toByteArray());
            out.flush();
        }
    }
}
