# Cause: effectiveBranch голый вызов в classify (fix-effective-branch-classify)

## Root cause (verified, file:line, рабочее дерево v0.52)

- `www/js/app.js:392` `const WordLearningService = {` — объект с методами (onCorrection 393, recomputeMeta 410, effectiveBranch 423-436), закрытие `};` 437.
- `www/js/app.js:439` `async function classify(text, ctx)` — свободная модульная функция (не метод). Вызывается голым именем из обработчика ввода (`classify(text, collectContext())` app.js ~1507).
- `www/js/app.js:466` внутри classify: `const r = await effectiveBranch(stem, allMeta, allEvidence);` — **голый вызов**. ESM: `ReferenceError: effectiveBranch is not defined` — ровно стек из логов `classify@...app.js:425:17` (сдвиг строк у отдаваемого v0.51-файла; в дереве 466).
- `www/js/app.js:468` catch → `console.error('effectiveBranch error:', e); Audit.error('note', e, { action: 'effectiveBranch', stem });` — дискриминатор 102 записей аудита, same action/stem-payload как в логах пользователя.
- Следствие: для текста вне SEED-high и вне override `learnedHits` пуст (463-467 цикл не возвращает) → возвраты 460/474/478 дают `{ branch: '', source, confidence }` → заметки `branch: ""` (лог CREATE подтверждает) → `countActiveByBranch` 0 → `computeSheets(state.notes)` (app.js:951, БЕЗ opts.S_struct) → `sheets.js:28-31` fallback `TUNING.SHEET_OVERFLOW_THRESHOLD` 5 (`constants.js:35`) → вкладка ветки не строится (единственный бакет no-branch) → листа ветки нет → событие `OPEN_BRANCH_SHEET` не отправляется → `updateSStruct` не двигает S_struct → 0.5 остаётся → `partitionNotes` capsule threshold = `computeCollapseThreshold(0.5)` = `round(4+(1-0.5)*8)` = 8 (`sheet-policy.js:4-6`, дефолт S_struct 0.5 в partitionNotes:11, thetaSurface 1.5) → 8+ низкосалиентных в capsule.hidden, тело по умолчанию не рендерится (`capsule-ui.js:4` open:false) → «задачи фильтруются до восьми в одну группу и НЕ ОТОБРАЖАЮТСЯ», «лист ветки не появляется».

## Синтетический repro (T1 оформляет, .opencode/.tmp, без браузера)

1. Временный экспорт не нужен для причины (пин идёт ПОСЛЕ T2-экспорта в app.test.js namespace-импорт уже есть app.test.js:11).
2. До фикса: в node --check app.js ОК (синтаксис валиден; это runtime ReferenceError, статикой не ловится) — причина почему `node --check` «зелёный» при живом баге.
3. После T2: `const mod = await import(new URL('www/js/app.js', ...)); mod.classify('настроить в приложении кодировку', {}).then(r => ...)` → resolved, branch непустой (SEED/override путь может сработать; пин 1 — не-throw, пин 2 — SEED-high ветка непустая, пин считается проходным если оба), и Audit.error не вызывался за время вызова (spy).

## Ответы на открытые вопросы анализа (T1 фиксирует в cause-doc)

- Где объявлен: app.js:423 (метод WordLearningService 392). Не classifier.js (grep effectiveBranch по www/js: только app.js 392/423/466/468).
- this.effectiveBranch НЕ годится: classify свободная, this undefined → TypeError. Канон: `WordLearningService.effectiveBranch(...)` (имя 392).
- «Уже исправлено в v0.52?» Нет: голый вызов жив в рабочем дереве app.js:466 (v0.52, и в задеплоенных gh-pages 17f461b байтах — копия того же файла).
- Порог 5 vs 8: два регулятора (листов >5 намеренно; капсула 8 намеренно cap-8). README-разъяснение → запуск №2 C1b пин 4, не сюда.

## Refuted (line refs)

| Гипотеза анализа | Опровержение |
|---|---|
| метод объекта Classifier в classifier.js:239 | grep: effectiveBranch только app.js; объекта Classifier нет (392 WordLearningService) |
| `this.effectiveBranch(...)` чинит | this в classify (439, свободная, вызов ~1507 без контекста) = undefined → TypeError, не фикс |
| «v0.52 уже чинит» | голый вызов в дереве v0.52 app.js:466 живой (и в served-байтах gh-pages) |
| порог одно число в трёх местах | 5 (листов, constants.js:35/sheets.js:30-31 при отсутствии S_struct) ≠ 8 (капсула, sheet-policy.js:4-6 при S=0.5); разные регуляторы, README-строка → запуск №2, не сюда |

## Pin definition (приёмка T2)

1. `export { classify }` существует в app.js (после 439); namespace-импорт app.test.js вызывает `mod.classify(...)` — Promise resolved, не throw (регресс на 102 записи: до фикса ReferenceError на 466 для любого текста с нестем-совпадением... точнее для текста, у которого цикл 464 доходит до голого вызова — всегда, т.к. 464 итерирует stems; SEED-high ранний return 460 не проходит через 466).
2. За время вызова classify `Audit.error` не вызывался (spy на error; пустой вызов = 0 записей action effectiveBranch).
3. SEED-high текст → результат `{ branch непустой, source: 'SEED' }` (пин, что 460-путь не задет).
4. `node --check www/js/app.js` exit 0; check-diff clean; diff --stat ровно app.js + app.test.js; openspec docs отдельным коммитом по слову.

## Scope / не-scope

В scope: app.js (466 → WordLearningService.effectiveBranch; export classify), app.test.js (3 пина аддитивно), cause-doc, tasks.md строки, .opencode/.tmp evidence.
Вне: capsule-ui.js / поведение капсулы (запуск №2 C1b: невидимость без следа — отдельный change, мокап-контракт .mockups/cap8-surfacing-C1b, 7 пинов); порог/README (запуск №2 пин 4); due-parser timeRe «в 8» (запуск №3); mojibake in-flight чужие (не трогать); version places (поведение, bump v0.53 поедет с ship/gh-pages по guardrail «не шипить без bump cache», отдельно от T2); коммит/пуш (слово).