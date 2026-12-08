# M3-001-worker: noteIds + decay

**Дата:** 2026-11-26
**Агент:** subagent (general, контракт 15)
**Карта:** M3-001

---

## Изменённые файлы

| Файл | Изменения |
|------|-----------|
| `www/js/idb.js` | Добавлен `applyDecay` — чистая функция распада evidence. Импорт `TUNING`. |
| `www/index.html` | — `WordLearningService.onCorrection`: добавлен параметр `noteId`, массив `noteIds`, distinctNotes пересчитывается из Set(noteIds)<br>— `loadNotes`: добавлен decay pass для всех evidence<br>— Импорт `applyDecay` |
| `www/js/import.js` | — `validateImport`: accept `noteIds` (массив)<br>— `planImport`: merge noteIds как union, conditionally добавляет<br>— `computeMetaFromEvidence`: `distinctNotes = noteIds.length` если доступен |
| `test/decay.test.js` | **Новый файл.** 12 тестов для `applyDecay` |
| `test/import.test.js` | 8 новых тестов: validateImport noteIds, planImport noteIds, computeMetaFromEvidence noteIds |

## Не тронуты (по границам)
`gestures.js`, `export-format.js` (кроме авто-копирования через `buildExport`), `action-log.js`, `backup.js`, `add-queue.js`, `attachNoteHandlers`, `openBranchMenu`, `render`, `Monitor`, `Audit`.

## Проверки

### `npm test` — **fail 0**
Все 324 теста проходят.

### `node --check` — **ok**
- `www/js/idb.js` — чисто
- `www/js/import.js` — чисто
- `test/decay.test.js` — чисто
- `test/import.test.js` — чисто

### Decay tests: 12
1. без изменений при now сразу после lastSeenAt
2. 1 полный период → evidence −1
3. много периодов → clamp к 1
4. lastSeenAt в будущем → без изменений
5. evidence = 0 → без изменений
6. evidence = 1 → не уходит ниже 1
7. меньше одного периода → без изменений
8. ровно один период (30 дней) → evidence −1
9. не мутирует исходный объект
10. null → возвращает null
11. undefined → возвращает undefined
12. без аргумента now использует Date.now()

### noteIds tests: 8
1. validateImport: noteIds массив строк принимается
2. validateImport: noteIds не массив отклоняется
3. planImport: noteIds объединяются с дедупликацией
4. planImport: noteIds в новой записи создаётся
5. planImport: noteIds в существующей записи без noteIds — устанавливается
6. planImport: noteIds без incoming noteIds — не создаётся (обратная совместимость)
7. computeMetaFromEvidence: noteIds используется для distinctNotes
8. computeMetaFromEvidence: без noteIds distinctNotes берётся из поля (обратная совместимость)

## Особенности реализации
- В `planImport` noteIds добавляется только если хотя бы одна из сторон имеет `noteIds` (обратная совместимость).
- `applyDecay` всегда возвращает `evidence >= 1` (не удаляет запись).
- Версия БД не меняется (остаётся 2) — `noteIds` опциональное поле, обратная совместимость.
- `userCurated` сохраняется в `recomputeMeta` через `existing.userCurated || false` (не сбрасывается decay).

---

**Итог:** WROTE M3-001: 5 файлов. npm test: fail 0. decay tests: 12. noteIds tests: 8.