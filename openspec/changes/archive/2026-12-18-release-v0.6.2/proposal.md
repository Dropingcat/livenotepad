# Proposal: release-v0.6.2

## Why

`scripts/sync-version.mjs` обновлял `APP_VERSION` и кеш SW, но не `<title>`/`<footer>` в `www/index.html` — на живом сайте осталась `v0.54` при `v0.61` в коде. Пользователь видит неверную версию, а тест PWA её не ловил.

## What Changes

- `sync-version.mjs` пишет display-версию в `<title>` и `<footer id="footer">`.
- Новый тест `D-05` в `test/version-sync.test.js` падает при расхождении.
- Bump 0.6.1 → 0.6.2 (v0.62), package-lock выровнен; деплой через релизный гейт.

## Impact

- Affected specs: `deploy` (требование единого источника версии)
- Affected code: `scripts/sync-version.mjs`, `www/index.html`, `test/version-sync.test.js`
