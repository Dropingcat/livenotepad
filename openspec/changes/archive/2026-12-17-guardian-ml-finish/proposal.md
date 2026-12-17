# guardian-ml-finish · proposal

## Зачем
Довести ум хранителя и приоритет до UI: шаблоны фраз (pickPhrase/renderTemplate, ROLE_STYLES, timeOfDay, truncateNote, pluralRu), память реакций (emptyMemory/recordReaction/addFavorite/loadMemory/saveMemory), дневной дайджест (computeDailyDigest), LLM-клиент (resolveKey/buildPayload/fetchGuardianReply, режимы cloud|proxy). Без проводки в app.js модули зелёные в тестах, но мёртвый код — T1 соединяет их с showGirl()/реакциями/пузырьком.

## Что делаем
1. **T1 Проводка в UI** (`www/js/app.js`): импорт 4 модулей + GUARDIAN_KEY_B64; showGirl() выбирает шаблон через pickPhrase({role, rng, history, favorites}), слоты renderTemplate({branch, count, plural, time, note}); digest = computeDailyDigest(state.notes, {now}); branch = digest.topBranch, count = digest.added, note = текст удаляемой заметки. Реакции: #girlUndo → recordReaction accepted; hideGirl по таймеру → dismissed; показ → shown. state.guardianMemory = loadMemory(localStorage) при init, saveMemory после каждой реакции. LLM-ветка: resolveKey(null, GUARDIAN_KEY_B64) не null И navigator.onLine !== false → fetchGuardianReply({payload: buildPayload({role, digest, time, locale:'ru'}), key, fetchImpl: fetch, storage: localStorage, offline: navigator.onLine === false}); строка-результат в пузырёк, null → шаблон; не блокирует показ (сначала шаблон, LLM подменить при приходе ≤2 с).
2. **T2 Приоритет в UI**: сортировка open/allOpen по comparePriority (tie-break сохранён); .note-marker слева 4 уровня жирности (markerFor m0–m3), цвет — оттенок ветки, просрочка — --overdue; aria из markerFor; меню заметки 3 уровня (↑↑/↑/обычное) → note.importance 0..2 + DB.putNote.
3. **T3 Счётчики**: postpone — при сохранении правки dueAt с newDue > oldDue → note.postponeCount = bumpPostpone(note.postponeCount) + запись priority_metric с clientEventId; stall_eval раз в сутки на ветку с dedupe по clientEventId; state.salienceStats персистится (localStorage), load при старте.
4. **T4 FLIP + контраст**: FLIP measure→invert→play в toggleCapsule (длительность resolveFlipDuration, 200 мс); test/helpers/contrast.js oklch→sRGB→WCAG + тест 5 палитр × 5 веток ≥3:1.

## Приёмка
- `node --test test/guardian-wiring.test.js` зелёный.
- `node --test test/guardian-batch4.test.js` зелёный (не ломать).
- `node --test test/docs-consistency.test.js` зелёный (версии/документация).
- `node --test test/version-sync.test.js` зелёный (D-01..D-04, ASSETS = www/js).
- `node --check www/js/app.js` без ошибок.
- Существующие тесты не сломаны (39 harness падений допустимы — не наши).

## Риски
- LLM-ветка мягкая: при null-ключе/оффлайн — шаблон, показ не блокируется.
- ASSETS в sw.js должен точно совпадать с www/js/*.js (D-02) — sync-version пересобирает.
- Версия в трёх местах (package.json 0.6.0, APP_VERSION v0.60, CACHE v0.60) — ML-13.