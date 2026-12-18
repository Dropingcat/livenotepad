# Proposal: release-v0.6.1

## Why

После ревью пакета №4 изменены `www/js/guardian-templates.js`, `guardian-memory.js`, `guardian-llm.js` — живой сайт отдаёт прежние байты. Одновременно проверка публичного репозитория выявила конфиденциальные данные: LAN-адрес вида `192.168.x.x`, имя Wi-Fi сети и локальные пути пользователя в доках, скриптах и архивных логах, а на ветке `gh-pages` публично лежат `.runs/M2/reports/*` с тем же адресом и служебный мусор (`node_modules`, `test-*.log`, `deepseek_html_*.html`, кириллические html).

## What Changes

- Версия 0.6.0 → 0.6.1 (display `v0.61`): `package.json` → `sync-version` → `APP_VERSION`, кеш SW, `ASSETS`.
- Санитизация публичных доков: LAN-адрес заменён на `http://<IP-компьютера>:8080`, имя Wi-Fi и подсеть убраны, локальные пути (`C:\Users\...`, `<локальный путь скрипта>`) вычищены из README, `docs/PREVIEW.md`, `docs/GETTING_STARTED.md`, `docs/PWA.md`, `docs/PROBLEMS_REGISTER.md` и архивных dispatch-логов.
- Скрипты `release.mjs` и `llm-live-check.mjs` берут `.env` через `os.homedir()` / `HERMES_PROFILE_ENV` — имя пользователя в репозитории не остаётся.
- Релизный гейт получил шаг очистки gh-pages: удаляются `.runs`, `node_modules`, `android`, `dist`, `extension`, `test-*.log`, `deepseek_html_*.html`, html с кириллицей в имени; `.github`/`.gitignore` сохраняются.

## Impact

- Affected specs: `deploy` (проверка требований версии и UTF-8; `skip_specs` для самого change)
- Affected code: `scripts/release.mjs`, `scripts/llm-live-check.mjs`, документация, `package.json`
