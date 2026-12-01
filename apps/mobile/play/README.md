# Google Play listings

What to paste into the Play Console for the two Android apps (session 12.5, ADR 0033, ADR 0038):

| App                       | Package                     | Listing                |
| ------------------------- | --------------------------- | ---------------------- |
| Pocket Money Pal: Kids    | `com.pocketmoneypal.kiosk`  | [kiosk.md](kiosk.md)   |
| Pocket Money Pal: Parents | `com.pocketmoneypal.parent` | [parent.md](parent.md) |

Both launchers say **PMP**, with the same icon (the pig on `#161525`). Debug builds keep their own labels.

## Graphics (`graphics/`)

| File                 | Use                                                                                                                        |
| -------------------- | -------------------------------------------------------------------------------------------------------------------------- |
| `icon-512.png`       | App icon, both apps (Play masks it itself)                                                                                 |
| `feature-kiosk.png`  | Feature graphic, Kids (1024 × 500)                                                                                         |
| `feature-parent.png` | Feature graphic, Parents (1024 × 500)                                                                                      |
| `phone-*.png`        | The Parents app's screenshots, the same screens as `screenshots/phone-*.png` taken 422 wide (844 × 1688, Play's 2:1 limit) |

The Kids app's screenshots are the guides' own: `screenshots/kiosk*.png` (1920 × 1080) work for phone, 7-inch and 10-inch tablet slots.

Rendered from `feature.html` (the feature graphics: open `feature.html#kids` or `#parents` in a 1024 × 500 headless Chrome and screenshot it), `apps/site/public/assets/img/pig.svg` and the screenshots. If the screens change, re-take the screenshots first.

## Shared facts

- **Developer contact:** support@pocketmoneypal.com, website https://pocketmoneypal.com
- **Privacy policy:** https://pocketmoneypal.com/legal#privacy-policy (covers both apps since 29 November 2026: "The phone and tablet apps")
- **Ads:** none. **In-app purchases:** none. Lifetime access is bought on the website.
- **Testers:** one Google Group on both apps' closed tests (ADR 0033).
- **Data safety:** each listing gives the answers and why. Re-check them against Google's current definitions on the day you submit.
