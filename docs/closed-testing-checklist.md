# Android closed-testing checklist

## Before the first build

- [x] App name is Life Empire.
- [x] Android package is `com.elroybenjamins.lifeempire`.
- [x] Google Play Billing product IDs are implemented.
- [x] Privacy policy identifies Snelroy, Elroy N Benjamins, and the privacy contact.
- [x] Support email set to `Developerelroy@gmail.com` in the policy and app.
- [x] Verify the public privacy policy at https://elroynbenjamins.github.io/life-empire/privacy/ without signing in, and add that URL in Play Console.
- [ ] Create and activate Play products: `gems_100`, `gems_250`, and `gems_500`.
- [ ] Complete App access, Ads, Content rating, Target audience, Data safety, and Financial features declarations.
- [x] Upload a 1024 × 500 feature graphic and at least two phone screenshots.

## Build profiles

- Direct-install APK for a few devices: `eas build --platform android --profile preview`
- Google Play internal-test AAB: `eas build --platform android --profile play-internal`
- Google Play closed-test AAB: `eas build --platform android --profile closed-testing`

The first Google Play upload may need to be completed manually in Play Console. After a Google service account is configured for EAS Submit, use:

- Internal: `eas submit --platform android --profile play-internal`
- Closed test: `eas submit --platform android --profile closed-testing`

## Twelve-tester test plan

- [ ] Create a closed-testing email list containing at least 12 Google accounts.
- [ ] Publish the closed-test release and share its opt-in link.
- [ ] Confirm all 12 testers opt in and remain opted in continuously for at least 14 days.
- [ ] Ask every tester to install, open, and meaningfully test the game.
- [ ] Keep at least one backup tester enrolled in case someone leaves.
- [ ] Record device model, Android version, tested systems, defects, and feedback.
- [ ] Publish fixes to the same closed track without ending the test.
- [ ] After the requirement is met, answer Play Console's production-access questions using the recorded evidence.

## Core acceptance test

- [ ] New game, tutorial, saves, load, delete save, and restart.
- [ ] Education completion, Gem-funded instant completion, part-time work, car delivery, job application, housing-gated promotions.
- [ ] Weekly and 20-week reports, tax bill, negative-cash recovery, statistics.
- [ ] Stocks: buy, sell, dividends, realized P/L, market news and long-session behavior.
- [ ] Bank: loans, deposits, maturity, interest, and Prestige modifiers.
- [ ] Business: purchase, funding notice, recruitment cancellation/retry, employees, training, upgrades, events, loans, reputation, competitors, and locations.
- [ ] Properties and auctions: inspection, 2–5 bidders, bid, win/loss, rent, renovation, and sale.
- [ ] Currency boosts: correct Gem/PP costs, insufficient balance, one-use slot consumption, legacy daily benefits, and uninterrupted week transitions.
- [ ] Billing: each Gem product, duplicate protection, and restoration of previously purchased supporter benefits.
- [ ] Offline launch, app background/restore, orientation, Android back action, and multiple screen sizes.

## Ad-free release gate

- Build a new Android App Bundle from the validated main branch. Inspect the merged manifest and dependencies for absence of the advertising SDK, consent SDK and AD_ID permission; test installation and upgrade from the previous production version on a real device.
- Verify education completion, temporary slots, company capacity, daily login, legacy supporter restoration and Gem purchases on the installed build, including offline gameplay and insufficient balances.
- Coordinate rollout with the updated Life Empire website privacy policy and app-specific terms (website branch `life-empire-ad-free-policy`). Do not change shared advertising configuration for other games.
- In Google Play Console, change the Contains ads declaration to No and review the Data safety answers against the final native build and billing SDK. Retire the former permanent supporter SKU from new sales without revoking existing ownership or restoration.
- Publish the revised public policy and listing when the ad-free version is released. Retain the former policy for older installed versions where applicable.
