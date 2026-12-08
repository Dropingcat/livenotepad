# M2-AUD-002d Worker Report

## Выполнение
- **Карта:** M2-AUD-002d — резервные копии, «заменить всё», сброс, восстановление
- **Дата:** 2026-11-25
- **Статус:** ✅ Выполнено

## Изменённые/созданные файлы

| Файл | Статус | Описание |
|------|--------|----------|
| `www/js/backup.js` | **Создан** | Чистый модуль с `selectBackupsToKeep(backups, maxCount=3)` |
| `test/backup.test.js` | **Создан** | 10 тестов для `selectBackupsToKeep` |
| `www/index.html` | **Изменён** | DB v2, миграция backup store, новые DB-методы, UI вкладка «Копии», обновлённый `resetToDefault` |
| `www/sw.js` | **Изменён** | Добавлен `backup.js` в ASSETS |

## Подробности изменений в `www/index.html`

### DB v2 (версия 1 → 2)
- Версия БД: `indexedDB.open('livenotepad', 2)`
- В `onupgradeneeded` добавлен store `backup` с `keyPath: 'id', autoIncrement: true`

### Новые DB-методы
- **`createBackup(reason)`** — снимок всех 4 store через `getSnapshot()`, пишет в `backup` store
- **`listBackups()`** — `getAll('backup')`, сортировка по `exportedAt` (DESC)
- **`restoreBackup(backupId)`** — читает бэкап, заменяет все 4 store (clear + put)
- **`deleteBackup(backupId)`** — удаляет одну запись
- **`replaceAll(data)`** — атомарно заменяет 4 store (clear + put), без слияния

### UI: Вкладка «Резервные копии»
- 5-я вкладка в мониторе (`data-tab="backups"`)
- `renderBackups(body, footer)`:
  - **«Создать копию»** — `createBackup('manual')` → toast → перерисовка
  - **«Заменить всё»** — двойной confirm → `createBackup('replace-all')` → выбор файла → `DB.replaceAll(plan)` → `IMPORT` событие
  - **«Сбросить всё»** — двойной confirm + prompt «СБРОС» → `createBackup('reset')` → `clearAll()` → seed-заметки → `RESET` событие
  - Список копий с датой, причиной, количеством заметок, кнопками «Восстановить» (двойной confirm) и «Удалить»

### Аудит-события
- `BACKUP` — при создании копии
- `RESTORE_BACKUP` — при восстановлении
- `DELETE_BACKUP` — при удалении
- `RESET` — при сбросе (с `backupId`)
- `IMPORT` с `mode:'replace'` — при замене всего

### CSS-стили
- `.mon-backup-item`, `.mon-backup-meta`, `.mon-backup-actions` — для отображения списка копий

## Результаты тестов
- `npm test`: **299 pass, 0 fail** (было 289, добавлено 10 тестов для `backup.js`)
- `test/backup.test.js`: **10/10 pass** (пустой массив, null/undefined, меньше/равно/больше лимита, сортировка, фильтр без exportedAt, maxCount=0, отрицательный, не число)

## Границы соблюдены
- Не тронуты: `gestures.js`, `export-format.js`, `action-log.js`, `import.js` (кроме импорта `validateExport` в рантайме), `attachNoteHandlers`, `openBranchMenu`, `render`/`renderNote`/`renderDeleted`, `placeMenu`, `suppressMenuClickUntil`, `isCompatMouse`
- Нет коммитов, не менялись план/TD/CHANGELOG/README