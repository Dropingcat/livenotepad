# guardian-ml-finish · задачи для OpenCode-диспатча

Цель: довести ум хранителя и приоритет до UI. Оркестратор: Hermes. Исполнитель: opencode `dispatch`
(читает проект, правит `www/**`, `test/**`, `docs/**`, `openspec/changes/**`; shell запрещён — тесты запускает оркестратор).

## Приёмка (тесты, которые должны стать зелёными)

- `node --test test/guardian-wiring.test.js` — проводка хранителя/LLM/памяти в `app.js`.
- `node --test test/guardian-batch4.test.js` — модули шаблонов/памяти/дайджеста/LLM (уже зелёные, не ломать).

## T1 · Проводка хранителя в UI (первый таск)

Файлы: `www/js/app.js`.
1. Импортировать: `pickPhrase, renderTemplate, ROLE_STYLES, timeOfDay, truncateNote, pluralRu` из `./guardian-templates.js`;
   `emptyMemory, recordReaction, addFavorite, loadMemory, saveMemory` из `./guardian-memory.js`;
   `computeDailyDigest` из `./guardian-digest.js`; `resolveKey, buildPayload, fetchGuardianReply, KEY_FILE_GLOBAL` из `./guardian-llm.js`;
   `GUARDIAN_KEY_B64` из `./guardian-key.js`.
2. В `showGirl()`: вместо случайного `PHRASES` выбирать шаблон через `pickPhrase({role: state.guardian, rng: Math.random, history, favorites})`,
   где `history` — последние 2 показанные фразы роли (state), `favorites` — из `state.guardianMemory.favorites`;
   подставлять слоты `renderTemplate(tpl, {branch, count, plural: pluralRu(count), time: timeOfDay(now), note: truncateNote(текст заметки)})`.
   Источник данных: `digest = computeDailyDigest(state.notes, {now})`; `branch` — `digest.topBranch` (или '' ); `count` — `digest.added`; `note` — текст удаляемой заметки, если есть.
3. Реакции: клик по `#girlUndo` → `recordReaction(mem, {type:'accepted', phraseId, ts})`; скрытие без клика (`hideGirl` по таймеру) → `type:'dismissed'`; показ → `type:'shown'`. Сохранять через `saveMemory(window.localStorage, mem)`.
4. `state.guardianMemory = loadMemory(window.localStorage)` при инициализации; после `saveMemory` обновлять state.
5. LLM-ветка (мягкая): если `resolveKey(null, GUARDIAN_KEY_B64)` не null И есть `navigator.onLine !== false`,
   пробовать `fetchGuardianReply({payload: buildPayload({role, digest, time, locale:'ru'}), key, fetchImpl: fetch, storage: window.localStorage, offline: navigator.onLine === false})`;
   результат (строка) — в пузырёк; `null` → шаблонная фраза. Не блокировать показ: сначала шаблон, LLM-ответ подменить при приходе (≤2 c).
6. Приёмка: `node --test test/guardian-wiring.test.js` зелёный; `node --check www/js/app.js` без ошибок; существующие тесты не сломаны.

## T2 · Приоритет в UI (следующий)

- Сортировка `open`/`allOpen` по `comparePriority` (импорт из `./priority.js`), tie-break сохранён.
- Рендер маркера срочности: полоса `.note-marker` слева с 4 уровнями жирности (`markerFor`), цвет — оттенок ветки, просрочка — `--overdue`; aria из `markerFor`.
- Меню заметки: три уровня важности (↑↑/↑/обычное) → `note.importance` (0..2) + `DB.putNote`.
- Приёмка: unit `comparePriority`/`markerFor` (есть), static: CSS `.note-marker` 4 уровня, app.js использует `comparePriority` и `markerFor`.

## T3 · Счётчики до конца

- postpone: при сохранении правки `dueAt` с `newDue > oldDue` — `note.postponeCount = bumpPostpone(note.postponeCount)` + запись `priority_metric` с `clientEventId`.
- `stall_eval` раз в сутки на ветку с dedupe по `clientEventId`; `state.salienceStats` персистить (localStorage), `load` при старте.
- Приёмка: тесты `stats-count` (есть) + wiring-тесты на места вызова (static grep) + reload-персист.

## T4 · FLIP-анимация капсул и контраст-матрица

- FLIP measure→invert→play в `toggleCapsule` (длительность `resolveFlipDuration`).
- `test/helpers/contrast.js` oklch→sRGB→WCAG + тест 5 палитр × 5 веток ≥3:1.
