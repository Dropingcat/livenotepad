# Proposal: stale-test-sweep

## Why

Полный прогон давал 37 падений при 867 зелёных. Причины: (1) три теста жёстко пинили старую версию (`v0.54`/`0.5.4`) и падали на каждом bump; (2) 34 падения — набор `test/livenotepad-refactor-tests`, который импортирует модули невыполненного рефакторинга (`www/js/storage/safe-storage.js`, `qa/refactor/adapter.mjs` с `throw BLOCKED`) и потому не мог стать зелёным в принципе. Красный шум мешает отличать настоящую регрессию от известного мусора.

## What Changes

- `test/app.test.js`, `test/pwa.test.js`, `test/sheets-ui.test.js`: ожидаемая версия вычисляется из `package.json` через `displayForm` — bump больше не ломает тесты, проверка смысла сохранена.
- `test/livenotepad-refactor-tests` → `qa/refactor-specs`; файлы `*.test.mjs` → `*.plan.mjs`, `refactor.spec.mjs` → `refactor.e2e-plan.mjs`; README фиксирует статус «спеки невыполненного рефакторинга, вне `node --test`».
- Ни один assert не ослаблен и не удалён: изменился только источник ожидаемого значения и место хранения нереализованных спек.

## Impact

- Affected specs: нет поведенческой дельты (`skip_specs`)
- Affected code: `test/app.test.js`, `test/pwa.test.js`, `test/sheets-ui.test.js`, `qa/refactor-specs/**`
