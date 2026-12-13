# Mobile release

## Web distribution

GitHub Actions builds the React application on pushes to main and publishes dist to GitHub Pages. Install from https://yash-glitch-byte.github.io/solo-leveling-system/ using the browser install control. Changes to production assets or the service worker generate a new offline cache. On a return visit a waiting release appears in the header. Applying it restarts the web app. The first transition from the original worker may follow the original update behavior.

The pull-request check builds TypeScript, verifies offline assets under the repository subpath and launches mobile-sized Chrome. The browser test loads the app, reloads offline, stages another worker and applies the update. It does not validate Android OS installation, Play delivery or real backend permissions.

## Product and engineering review

| Area | Finding | Acceptance criterion before a public store launch |
| --- | --- | --- |
| First session | Profile, tutorial, missions, attributes and multiple activity hubs compete for attention. The dashboard now highlights the next daily quest. | A new tester can complete a starter mission, see their reward and find tomorrow’s action without coaching. |
| Repeat use | Daily completions previously remained in the saved list across dates. The new flow renews daily missions and preserves reward history. | Test a midnight rollover, an offline return and restoring an older save on a real phone. Record the fraction of testers who return and complete a mission on days 1 and 7. |
| Focus performance | Countdown updates previously wrote full saves each second. The display now derives elapsed time from its saved timestamp. | Check pause, resume, screen lock, returning after expiry, and reward claim on a low-memory phone. |
| Cloud progress | Remote errors previously fell back to a local cloud simulation. The revised client requires a confirmed write. Concurrent remote edits still need a server-side conflict policy. | Test two authenticated accounts, two devices, expired credentials and competing writes against a staging backend. Do not distribute privileged backend credentials. |
| Multiplayer and evidence | The friends screen builds records locally. Quest photos and user-entered counts are supporting evidence. | Describe local features accurately in the listing. Test invitations and consent end to end before advertising online multiplayer. |
| Maintainability | App.tsx coordinates saves, rewards, navigation and modal state. Quest completion and batch completion calculate rewards separately. | Consolidate reward transitions behind regression tests for repeat submissions, level boundaries and partial rewards. |
| Visual accessibility | Zoom, system reduced-motion preferences, focus outlines and the install dialog were improved. | Check TalkBack reading order, large system text, keyboard controls, portrait and landscape across the remaining screens. |

## Google Play release

1. Choose the final Android application ID and an HTTPS origin the publisher controls. Generate a Trusted Web Activity project with Bubblewrap from the production web manifest.
2. Build a signed Android App Bundle. Keep the upload key and recovery information under the publisher’s control. Configure Play App Signing. Publish Digital Asset Links at the origin root using the Play app-signing certificate fingerprint. A project-level GitHub Pages path alone cannot serve the origin-root association.
3. Create the Play Console listing, upload real phone screenshots, supply a support contact, and review rights to all art, names and audio. Inventory optional cloud, photo, voice and fitness features before completing the privacy policy, Data safety form, audience and content rating declarations.
4. Upload the bundle to internal testing. Confirm the Console’s current target SDK checks and pre-launch report. Verify install, upgrade, signed-in save restore, offline launches, accessibility and timer accuracy with real devices.
5. If subject to Google’s new-personal-account testing rule, complete closed testing with at least 12 testers continuously opted in for 14 days, then apply for production access. Record feedback and fixes. Release gradually after approval.

Web content updates use the web release workflow. Android wrapper updates require a new signed bundle with a higher version code and Play distribution. The in-app web update prompt covers web content only.

[Trusted Web Activity guide](https://developer.chrome.com/docs/android/trusted-web-activity/quick-start) · [Play app setup](https://support.google.com/googleplay/android-developer/answer/9859152) · [Prepare for review](https://support.google.com/googleplay/android-developer/answer/9859455) · [Closed testing requirements](https://support.google.com/googleplay/android-developer/answer/14151465)
