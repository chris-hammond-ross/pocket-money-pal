# Pocket Money Pal: Parent (`com.pocketmoneypal.parent`)

## Store listing

**App name (30):** Pocket Money Pal: Parent

**Short description (80):** Approve chores and pay pocket money from your phone, at home or away.

**Full description:**

> The grown-ups' side of Pocket Money Pal. Kids claim chores on the family's Kids Board screen; you check them off from your phone.
>
> • Approve claimed chores in a tap, or send them back with a note
> • Pay pocket money on payday, and watch the savings jars fill
> • Plan the week, add quests and surprise challenges
> • A notification when a child claims a chore or payday is ready
> • Every grown-up in the house can pair their own phone
>
> **Getting started:** you need Pocket Money Pal running on the kids' screen: Kids Board on an Android tablet, or Pocket Money Pal on a Windows computer. Scan the code it shows, and this phone is paired. No account, no password.
>
> **Private by design:** your family's information stays on your family's computer or tablet. This app talks only to it. No ads, no tracking.
>
> Works on your home Wi-Fi. With lifetime access from pocketmoneypal.com, it works from anywhere.

**Category:** Parenting.

**Release notes (first closed test):**

> First test release. Scan the code on the kids' screen to pair, turn on notifications, and approve a chore. Tell us anything that's confusing: support@pocketmoneypal.com.

## App content

| Section                    | Answer                                                                                                                                                                                                                                                                                                                   |
| -------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Privacy policy             | https://pocketmoneypal.com/legal#privacy-policy                                                                                                                                                                                                                                                                          |
| Ads                        | No                                                                                                                                                                                                                                                                                                                       |
| App access                 | **Some functionality is restricted.** Instructions: "The app pairs with the family's own screen. Install Pocket Money Pal: Kids Board (com.pocketmoneypal.kiosk) on a second Android device, open it and tap Start. It shows a code: tap Scan the code in this app and scan it. Both devices must be on the same Wi-Fi." |
| Content rating             | Productivity-type questionnaire: no violence, no chat between users, no location sharing, no purchases, no gambling.                                                                                                                                                                                                     |
| Target audience            | **18 and over only** (grown-ups approve chores and pay pocket money). Not designed for children.                                                                                                                                                                                                                         |
| News / Government / Health | No                                                                                                                                                                                                                                                                                                                       |
| Financial features         | None                                                                                                                                                                                                                                                                                                                     |

**Cleartext traffic** (Play may ask: the network security config allows it): "The app connects to the family's own home device on their local network, at addresses like http://192.168.1.20:4789. Those home addresses can't have HTTPS certificates, and Android's network security config can't list private IP ranges, so cleartext is allowed. Remote connections go through our HTTPS relay."

## Data safety

| Question                                 | Answer                                                                                                     |
| ---------------------------------------- | ---------------------------------------------------------------------------------------------------------- |
| Does the app collect or share user data? | **Yes**                                                                                                    |
| Encrypted in transit                     | Yes                                                                                                        |
| Users can request deletion               | Yes: turn notifications off or uninstall (the delivery address goes), or email support@pocketmoneypal.com. |

| Data type                                                        | Collected | Shared | Ephemeral | Required                                                                     | Purpose                           |
| ---------------------------------------------------------------- | --------- | ------ | --------- | ---------------------------------------------------------------------------- | --------------------------------- |
| Device or other IDs (the FCM token and Firebase installation ID) | Yes       | No     | No        | Optional: only once notifications are turned on (auto-init is off, ADR 0037) | App functionality (notifications) |
| Personal info → Name (family first names)                        | Yes       | No     | Yes       | Optional (remote access)                                                     | App functionality                 |
| Photos (players' pictures, if any)                               | Yes       | No     | Yes       | Optional (remote access)                                                     | App functionality                 |
| App activity → Other user-generated content (quests, approvals)  | Yes       | No     | Yes       | Optional (remote access)                                                     | App functionality                 |
| Financial info → Other (pocket money records)                    | Yes       | No     | Yes       | Optional (remote access)                                                     | App functionality                 |

**Notes:**

- **Firebase.** Cloud Messaging depends on Firebase Installations, which generates a per-installation ID. Firebase encrypts both in transit. Google acts as our service provider here, which Play doesn't count as "sharing" ([Firebase's Play disclosure page](https://firebase.google.com/docs/android/play-data-disclosure)).
- **Notification contents.** The family's computer encrypts each notification for the phone (RFC 8291). Our push gateway and FCM only pass the sealed message on, so its contents aren't collected by us (ADR 0036). If Play's form asks, this is end-to-end encrypted.
- **Remote-access rows.** The same as Kids Board's: the relay unwraps TLS in passing and stores nothing (ADR 0021).
- **No analytics, no crash reporting:** the app has `firebase-messaging` only, not `firebase-analytics` or Crashlytics.
- **Install referrer:** the Play install referrer stays on the phone. It's used once to open the scanned link and never sent anywhere.
