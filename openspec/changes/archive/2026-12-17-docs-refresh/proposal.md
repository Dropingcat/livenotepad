# docs-refresh · proposal

## Зачем
Документация и версии отстали от кода: `ARCHITECTURE.md` заявляет «~40 модулей» и «no network API» (уже 52 модуля и облачный LLM),
`DESIGN.md` не знает палитр/маркеров/движения, `docs/CHANGELOG.md` остановлен на v0.50 (2026-12-08), `PROGRESS.md` — на M0,
корневой и `docs/ARCHITECTURE.md` разошлись, версия `package.json` 0.5.4 не двигалась при крупных фичах.

## Что делаем
1. Версия: `0.5.4 → 0.6.0` (новые фичи: хранитель ML, палитры, приоритет/маркеры, счётчики, движение, LLM), `sync-version` → APP_VERSION v0.60, SW CACHE v0.60.
2. `docs/CHANGELOG.md`: записи за 2026-12-13…16 (v0.51–0.54 и 0.6.0), наш пакет — кратко и по фактам.
3. `ARCHITECTURE.md` (корень — единственный источник; `docs/ARCHITECTURE.md` → указатель): 52 модуля, новые модули guardian*/priority/motion/sanitize/reason/stats-count/calibration-report, LLM-канал (opt-in, ключ-файл/прокси, CORS-правило text/plain), обновить утверждение «no network API».
4. `DESIGN.md`: токены `--surface/--text/--border/--label-mix/--mood-from/--mood-to/--flip-ms`, палитры 5, маркеры `.note-marker` m0–m3, свайп-подложка, hint ⋮, reduced-motion, FLIP 200 мс.
5. `docs/RELEASE.md`: runbook выкладки (sync-version → commit → push → gh-deploy sync → ключ в served-файл → проверки `curl` + живой LLM), политика ключа (env/локальный прокси/файл сайта/ротация).
6. `openspec/changes/guardian-ml-finish/proposal.md` + `design.md` (у нас был только tasks.md).
7. `PROGRESS.md`: актуализировать этапы до текущего состояния.

## Приёмка
`node --test test/docs-consistency.test.js` — зелёный (проверяет перечисленное), плюс существующие наборы без регрессий.

## Риски
- Дублирование ARCHITECTURE: лечим «один источник + указатель» и тестом на равенство.
- Версия в трёх местах: закрыта `sync-version` + тест `version-sync`.
