# docs-refresh · tasks

- [x] 1.1 Версия 0.6.0: package.json → "0.6.0"; APP_VERSION v0.60; SW CACHE v0.60; `node scripts/sync-version.mjs .` (ASSETS полный).
- [x] 1.2 CHANGELOG (`docs/CHANGELOG.md`): блок 2026-12-16 v0.60 (хранитель ML, палитры, приоритет+маркеры, счётчики, движение/FLIP, контраст, санитайзер, единый источник версии) + кратко v0.51–0.54.
- [x] 1.3 ARCHITECTURE.md: 52 модуля, новые модули guardian*/priority/motion/sanitize/reason/stats-count/calibration-report, раздел «Guardian & LLM channel» (opt-in, ключ runtime > файл, прокси, CORS text/plain, таймаут 2 с, кэш, только агрегаты); убрать «no network API».
- [x] 1.4 docs/ARCHITECTURE.md → короткий указатель на корневой (единственный источник).
- [x] 1.5 DESIGN.md: токены --surface/--text/--border/--label-mix/--mood-from/--mood-to/--flip-ms, палитры 5, .note-marker m0–m3, свайп-подложка, hint, reduced-motion, FLIP 200 мс.
- [x] 1.6 docs/RELEASE.md: runbook (validate → tests → sync-version → commit → push → gh-pages sync → ключ в served-файл → curl/живой LLM) и политика ключа (env/прокси/файл/ротация).
- [x] 1.7 PROGRESS.md: актуализировать этапы (M0…T4).
- [x] 1.8 Приёмка: `node --test test/docs-consistency.test.js` зелёный; `openspec validate docs-refresh` valid.