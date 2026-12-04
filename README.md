# Pocket Money Pal

Pocket Money Pal turns chores and pocket money into a game for kids. A screen on the family device shows each child's quests for the day and how long they have left to finish them, parents approve finished chores from their phones, and once a week the points become money that the kids save in jars for the things they want. It runs on the family device and keeps all its data there, with no accounts needed.

<table>
  <tr>
    <td width="72%"><img src="screenshots/kiosk.png" alt="The kids' screen: a column per child with today's quests"></td>
    <td width="28%"><img src="screenshots/phone-tray.png" alt="A parent's phone approving chores"></td>
  </tr>
</table>

## What it does

- Shows a column per child on the kids' screen, with each quest's time window (early bonus, on time, late), a countdown to the next deadline, levels and daily streaks.
- Kids tap a quest when it's done; a parent approves it, or sends it back with a note, with a swipe on their phone.
- Parents set up quests, times and points from the phone, starting from a library of common chores.
- A weekly payday turns points into money, which the kids pour into savings jars. Parents send gifts and record spending.
- Surprise quests pop up on the kids' screen for them to race for, or take on together.
- Sounds and animations for claims, approvals, level-ups and payday, with quiet hours.
- A holiday pause and sick days, so time off doesn't break a streak.
- Optionally, the phone app installed with notifications, use away from home, and planning while the PC is off. That needs an HTTPS address: remote access, a one-off purchase from [pocketmoneypal.com](https://pocketmoneypal.com), or one you set up yourself with Tailscale, `cloudflared` or a reverse proxy.

## Install

You need a Windows 10 (1903 or newer) or Windows 11 PC for the kids' screen (a second monitor works well), and parents' phones on the same Wi-Fi.

1. Get Pocket Money Pal from the [Microsoft Store](https://apps.microsoft.com/detail/9N722H5CK1G0), or click **Download for Windows** on [pocketmoneypal.com/download](https://pocketmoneypal.com/download) for a small installer that installs the Store version. There's no SmartScreen warning or firewall question: Windows lets phones connect by itself.
2. Run it. Pocket Money Pal opens when it's installed.
3. The kids' screen opens with a QR code. Scan it with your phone and follow the setup steps: grown-ups, your licence key, children, quests and the points rate. Running it yourself without a licence? Type `SELF-HOSTED` at the licence key step ([installation guide](installation.md#setting-up-without-a-licence)).
4. Pair the other grown-ups' phones from **Players > Pair another phone**.

The Store keeps it up to date. Where the Store is blocked, there's an unsigned installer, `Pocket-Money-Pal-Setup-<version>.exe`, on the [Releases page](https://github.com/chris-hammond-ross/pocket-money-pal/releases); it updates itself ([installation guide](installation.md#without-the-microsoft-store-the-exe)). The [installation guide](installation.md) covers choosing the monitor, [remote access](installation.md#5-remote-access-and-the-phone-app) and [running it all yourself](installation.md#advanced-run-it-all-yourself), backups and uninstalling, and the [user guide](user-guide.md) explains day-to-day use.

## Running from source

You need Node.js 22 or newer.

```bash
npm install
npm run dev            # server on :4789 and Vite on :5173, both on the LAN
npm run desktop:dev    # build everything and open the kiosk window (Electron)
npm test               # unit and API tests
npm run lint && npm run typecheck
```

Open http://localhost:5173/kiosk on the PC, and `http://<pc-address>:5173/parent` on a phone. Phones need a firewall rule for the port; see [Running from source](installation.md#running-from-source) for that, the environment variables, and building the installer.

## How it fits together

- `apps/server`: Fastify, SQLite (Drizzle) and a WebSocket hub. It holds all the data and rules, runs the scheduler (new days, payday, surprises), and serves the web app. It's the single source of truth. With remote access on, it also keeps a tunnel open to the relay, which only forwards phones' requests to it.
- `apps/web`: React and Mantine. `/kiosk` is the kids' screen and `/parent` is the phone app. Every screen is a client of the server and refreshes when it broadcasts a change.
- `apps/desktop`: Electron. It starts the server, shows the kiosk full screen on the chosen monitor, and handles the tray and auto-updates.
- `packages/shared`: Zod schemas and the rules (points, streaks, levels, payday, money in integer cents) as pure, tested functions used by both, plus the tunnel protocol.
- `apps/site`: the website at pocketmoneypal.com and its checkout, a Cloudflare Worker. The relay itself is a separate, private repository.

## Licence

[ISC](LICENSE)
