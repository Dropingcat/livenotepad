# AUD-002c — Журнал действий и монитор

**Worker:** subagent (general, contract 15)  
**Дата:** 2026-11-25

## Что изменено

### 1. `www/js/action-log.js` (НОВЫЙ)
- **`makeEvent({ type, source, result, noteId, text, branch, from, to, counts, mode, fileHash, backupId, details })`** — обёртка над `audit.makeEvent`:
  - `eventId` генерируется через `crypto.randomUUID()`
  - `type`: полный список (CREATE, COMPLETE, REOPEN, CORRECT, DELETE, RESTORE, UNDO_DELETE, EDIT, IMPORT, EXPORT, EXPORT_AUDIT, RESET, BACKUP, RESTORE_BACKUP, UI, APP_START, APP_RESUME, APP_HIDDEN, MIDNIGHT, ERROR)
  - `source` по умолчанию `'system'`, `result` по умолчанию `'ok'`
  - `fileHash`/`backupId` кладутся в `details`
  - Все legacy-поля (`noteId`, `text`, `branch`, `from`, `to`, `counts`, `mode`) передаются на верхний уровень через `audit.makeEvent`
- **`mergeEvents(existing, incoming)`** — дедупликация по `eventId`, мутация `incoming` замещает existing, не мутирует исходники.
- **`typeFilterTypes()`** — возвращает полный массив типов для фильтра монитора, ALL первым.
- **`typeTagClass(type)`** — маппинг типа в CSS-класс: `CREATE→create`, `ERROR→error`, `BACKUP→backup`, `RESTORE/UNDO_DELETE→restore`, `EXPORT/EXPORT_AUDIT→export`, неизвестный→`default`.

### 2. `test/action-log.test.js` (НОВЫЙ, 16 тестов)
- `makeEvent` (6 тестов): обязательные поля, UUID, defaults, source/result явные, counts+mode+fileHash+backupId, noteId+text+branch+from+to+details
- `mergeEvents` (4 теста): пустые/невалидные массивы, дубли замещаются, без мутации, мусор игнорируется
- `typeTagClass` (5 тестов): CREATE, ERROR, BACKUP, RESTORE/UNDO_DELETE, EXPORT/EXPORT_AUDIT, неизвестный
- `typeFilterTypes` (1 тест): все 18 типов присутствуют, ALL первым

### 3. `www/index.html`
- **Импорт (строка 265)**: `import { makeEvent as makeActionEvent, typeFilterTypes, typeTagClass } from './js/action-log.js';`
- **renderLogs (строка 1359)**: `types` заменён с жёсткого списка на `typeFilterTypes()`
- **renderLogs (строка 1379)**: inline `tagClass` заменён на `typeTagClass(l.type)`
- **CSS (строки 187–195)**: добавлены новые теги: `delete`, `restore`, `import`, `export`, `error`, `reset`, `backup`, `default`

### 4. `www/sw.js`
- **ASSETS (строка 27)**: добавлен `'./js/action-log.js'` для кэширования нового модуля (необходимо для PWA-теста)

## Проверки

| Проверка | Результат |
|---|---|
| `npm test` (общий прогон) | ✅ **289 pass, 0 fail** (до изменений было 272) |
| `node --check www/js/action-log.js` | ✅ Синтаксис ОК |
| `action-log` тесты | ✅ **16/16 pass** |

## НАХОДКИ (09)

1. **F-1**: `fileHash` и `backupId` не являются legacy-полями `audit.js` и не сохранялись бы на верхнем уровне события — помещены в `details` (согласовано с дизайном схемы events, где все специфичные поля идут в details).
2. **F-2**: новый модуль `action-log.js` отсутствовал в `sw.js` ASSETS, что вызывало падение PWA-теста (`sw.js: ASSETS покрывает app shell и все js-модули`). Добавлен в ASSETS.
3. **F-3**: CSS для тегов `.tag.delete`, `.tag.restore`, `.tag.import`, `.tag.export`, `.tag.error`, `.tag.reset`, `.tag.backup`, `.tag.default` добавлены — без них новые типы отображались бы без цвета в мониторе.

## Границы соблюдены
- Не тронуты: `gestures.js`, `export-format.js`, `import.js`, `idb.js`, `branchMenu`, `openBranchMenu`, `attachNoteHandlers`, `render`, `renderNote`, `renderDeleted`, `placeMenu`, `suppressMenuClickUntil`, `isCompatMouse`
- Не менялись: план, TD, CHANGELOG, README
- Не запускался браузер

---
**WROTE AUD-002c: 4 файла. Отчёт: `.runs\M2\reports\AUD-002c-worker.md`. npm test: fail 0. action-log tests: 16.**