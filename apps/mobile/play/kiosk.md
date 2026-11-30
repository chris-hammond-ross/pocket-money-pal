# Pocket Money Pal: Kids Board (`com.pocketmoneypal.kiosk`)

## Store listing

**App name (30):** Pocket Money Pal: Kids Board

**Short description (80):** Chores become quests: a shared screen for the kids' points, jars and payday.

**Full description:**

> Pocket Money Pal turns chores into a game the whole family can see. Put Kids Board on a tablet the kids walk past every day, and it becomes their quest board.
>
> **For the kids**
> • Today's quests, with points for every chore done
> • Savings jars that fill up towards something they really want
> • Payday, celebrations, streaks and surprise quests
> • No accounts or passwords: they just tap their name
>
> **For the grown-ups**
> Approve chores, pay pocket money and plan the week from your phone with the free Pocket Money Pal: Parent app. Scan the code on the tablet and you're paired.
>
> **Private by design**
> Everything about your family stays on this tablet. No ads, no tracking, nothing sold. It works on your home Wi-Fi, and with lifetime access from pocketmoneypal.com you can approve from anywhere.
>
> Keep the tablet plugged in: Kids Board keeps running in the background so the grown-ups' phones can reach it.

**Category:** Parenting. **Tags:** chores, pocket money, family.

**Release notes (first closed test):**

> First test release. Set up the kids' screen, pair the Parent app by scanning the code, and try a few quests. Tell us anything that's confusing: support@pocketmoneypal.com.

## App content

| Section            | Answer                                                                                                                                                                           |
| ------------------ | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Privacy policy     | https://pocketmoneypal.com/legal#privacy-policy                                                                                                                                  |
| Ads                | No                                                                                                                                                                               |
| App access         | All functionality is available without special access. Setup runs on the device itself (Start, then add a grown-up and a child).                                                 |
| Content rating     | Reference / Productivity-type questionnaire: no violence, no user-to-user chat, no sharing location, no purchases, no gambling. Users don't interact with strangers.             |
| Target audience    | Includes children (the kids use the screen), as in 11.4. **Families policy:** no ads, no Google services or SDKs in the app (no Firebase here), no account sign-in for children. |
| News app           | No                                                                                                                                                                               |
| Government app     | No                                                                                                                                                                               |
| Financial features | None (pocket money is a record, not a bank: Terms, "Pocket money is a record, not a bank")                                                                                       |
| Health             | No                                                                                                                                                                               |

## Permissions declarations

- **Foreground service, `specialUse`:** "Pocket Money Pal: Kids Board runs a small home server in a foreground service so the family's paired phones can reach it while the screen is off: approving chores, paying pocket money and syncing the kids' screen. All data stays on the device. Its notification says it's running." Play may ask for a short video: open the app, set up, lock the screen, approve a chore on a paired phone, unlock: the kids' screen has updated.
- **`REQUEST_IGNORE_BATTERY_OPTIMIZATIONS`:** "The app is a home server for the family's phones. Without the exemption, Android stops it while the tablet sleeps, and parents' approvals fail until someone opens the tablet. The app asks once, after setup; refusing leaves the app working while the screen is on."
- **`RECEIVE_BOOT_COMPLETED`:** restarts the home server after the tablet restarts.

## Data safety

**Recommended answers**

| Question                                 | Answer                                                           |
| ---------------------------------------- | ---------------------------------------------------------------- |
| Does the app collect or share user data? | **Yes**, see below.                                              |
| Encrypted in transit                     | Yes (HTTPS through the relay).                                   |
| Users can request deletion               | Yes: delete the app's data, or email support@pocketmoneypal.com. |

Only when **remote access** is on (lifetime access), the family's data passes through our relay, hosted by Cloudflare, to reach the phones. It's processed ephemerally (the relay stores nothing) and isn't shared:

| Data type                                                    | Collected | Shared | Ephemeral | Required                 | Purpose           |
| ------------------------------------------------------------ | --------- | ------ | --------- | ------------------------ | ----------------- |
| Personal info → Name (family first names)                    | Yes       | No     | Yes       | Optional (remote access) | App functionality |
| Photos (players' pictures, if any)                           | Yes       | No     | Yes       | Optional                 | App functionality |
| App activity → Other user-generated content (quests, points) | Yes       | No     | Yes       | Optional                 | App functionality |
| Financial info → Other (pocket money records)                | Yes       | No     | Yes       | Optional                 | App functionality |

**Why not "No data collected" (11.4's answer):** Play counts data sent off the device to the developer's service as collected, even if it's never stored. The exception is end-to-end encryption, and the relay unwraps TLS in passing (ADR 0021; the FAQ says so). On the home Wi-Fi only, nothing leaves the house. If you'd rather answer "No", it has to rest on remote access being optional. This conservative answer is safer for review.
