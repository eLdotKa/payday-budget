# Payday Budget Pro

Personal budget app with offline installation, local PIN encryption and optional payday push reminders.

## Installation
Open the GitHub Pages website. On iPhone use Safari → Share → Add to Home Screen, then launch Payday. Import your JSON backup inside the installed app using Settings → Import JSON. Existing local HTML data is not automatically transferred. There is no cross-device budget sync.

## Reminders
Enable reminders in Settings and send a test. The server stores only payday dates, time zone, language and push subscription. Financial amounts remain on the device. Reminders cover both profiles without names or amounts on the lock screen, at or after 09:00 in the device time zone; the scheduler checks every five minutes. Delivery needs internet and OS permission. The free Supabase project may pause when inactive; calendar reminders are also available as a fallback.

## Privacy
No personal budget data or server secrets are committed. Local budgets use IndexedDB; a PIN encrypts the local budget. JSON exports are unencrypted. Export backups regularly. GitHub Pages sites under the same account share an origin: only use trusted code in this account's other Pages sites.

## Deployment
GitHub Pages: main branch, root. Increase the service-worker cache version on each release. Updates activate on request so forms are not interrupted. The worker caches app assets only.

server-index.ts and server-schema.sql document the Supabase backend. Server configuration is generated separately and must never be committed. Tables use RLS and deny anon/authenticated access. Only the server service role can access them. Each device uses a 256-bit capability whose SHA-256 hash is stored on the server. The dispatch endpoint requires its separate server token. Public subscription registration is limited to 100 devices.
