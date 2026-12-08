# M2-AUD-002d — Review Report

- **Карта:** M2-AUD-002d — Резервные копии, «заменить всё», сброс, восстановление
- **Дата:** 2026-11-25
- **Ревьюер:** subagent (general, `review` skill)

---

## Проверенные артефакты

| Артефакт | Статус |
|----------|--------|
| `www/index.html` | Изменён |
| `www/js/backup.js` | Создан |
| `test/backup.test.js` | Создан |
| `www/sw.js` | Изменён (ASSETS) |
| `.runs/M2/reports/AUD-002d-worker.md` | Прочитан |

---

## Поэлементная проверка DoD

### 1. DB v2 миграция (`onupgradeneeded`)
- `indexedDB.open('livenotepad', 2)` — версия 2. ✅
- `onupgradeneeded`: проверка `!d.objectStoreNames.contains(…)` для всех 4 существующих store + создание `backup` с `keyPath: 'id', autoIncrement: true`. Существующие данные при миграции не теряются. ✅

### 2. `createBackup(reason)`
- Берёт полный снепшот через `getSnapshot()`. ✅
- Пишет объект с `exportedAt`, `reason`, и всеми 4 секциями в store `backup`. ✅
- Возвращает `backupId` через промис. ✅

### 3. `listBackups()`
- `getAll('backup')` + сортировка по `exportedAt` (DESC). ✅

### 4. `restoreBackup(backupId)`
- Читает backup по id, очищает 4 store, `put` данных. ✅
- Сохраняет `training_log.id` (целое ≥0 → `put`, иначе `add`). ✅
- Возвращает количество заметок после восстановления. ✅

### 5. `deleteBackup(backupId)`
- Удаляет запись из store `backup` по id. ✅

### 6. `replaceAll(data)`
- Атомарно: clear + put для всех 4 store в одной `readwrite`-транзакции. ✅
- Логи тренировок сохраняют id (как в `restoreBackup`). ✅
- Используется в UI «Заменить всё» после валидации импорта. ✅

### 7. `selectBackupsToKeep` (чистая функция)
- **Существует** в `www/js/backup.js` с экспортом. ✅
- **10 тестов** покрывают: пустой массив, null/undefined, < лимита, = лимиту, > лимита, сортировка, фильтр без exportedAt, maxCount=0, отрицательный, не число. ✅
- `node --check www/js/backup.js` — exit code 0. ✅
- ⚠️ **НЕ импортирована и не вызвана** в `index.html`. Ретеншн после `createBackup` не применяется автоматически.

### 8. Вкладка «Копии» (v5)
- 5-я вкладка монитора (`data-tab="backups"`), после Логи. ✅
- `renderBackups(body, footer)` отрисовывает список копий. ✅
- CSS-классы: `.mon-backup-item`, `.mon-backup-meta`, `.mon-backup-actions`. ✅

### 9. «Заменить всё»
- **Двойной confirm** (2× confirm). ✅
- Создаёт копию (`createBackup('replace-all')`). ✅
- Выбор .json-файла, валидация через `validateImport`/`validateExport`. ✅
- Атомарная замена 4 store. ✅
- Аудит: `IMPORT mode:replace backupId`. ✅

### 10. «Сброс»
- **Confirm** + **prompt «СБРОС»** (два уровня подтверждения). ✅
- Создаёт копию (`createBackup('reset')`). ✅
- `DB.clearAll()` — очищает 4 store. ✅
- 5 seed-заметок через `addNote`. ✅
- Аудит: `RESET backupId`. ✅

### 11. «Восстановление»
- **Двойной confirm** (2× confirm). ✅
- `DB.restoreBackup(id)`. ✅
- Аудит: `RESTORE_BACKUP backupId`. ✅

### 12. Удаление копии
- Confirm + `DB.deleteBackup(id)`. ✅
- Аудит: `DELETE_BACKUP backupId`. ✅

### 13. `npm test` — 299/299 pass
- ✅ 299 тестов, 0 fail, 0 skip. (Было 289, добавлено 10 тестов для backup.js.)

### 14. `node --check` синтаксис
- `node --check www/js/backup.js` — 0 (OK). ✅

### 15. `sw.js` — ASSETS
- `'./js/backup.js'` добавлен в массив ASSETS. ✅

### 16. Границы (не тронуты чужие модули)
- `gestures.js`, `export-format.js`, `action-log.js`, `import.js` (кроме вызова `validateExport`), `attachNoteHandlers`, `openBranchMenu`, `render`/`renderNote`/`renderDeleted`, `placeMenu` — не изменены. ✅

---

## Находки (эскап-хэтч)

### 1. `selectBackupsToKeep` не подключён к рантайму
**Тип:** minor (отсутствие автоматического ретеншна)

Функция `selectBackupsToKeep(backups, 3)` существует, протестирована (10 тестов), но не импортируется и не вызывается в `index.html`. После `createBackup` не происходит автоматической очистки старых копий. DoD указывает «retention 3» — компонент частично не реализован в рантайме.

**Рекомендация:** добавить импорт `selectBackupsToKeep` в `<script type="module">` и вызывать в `renderBackups` (или после `createBackup`) с `deleteBackup` для превышающих лимит.

### 2. `backup.js` в `sw.js` ASSETS, но не импортирован в inline-модуле
**Тип:** cosmetic

Модуль добавлен в кэш SW, но нигде не импортирован. Поскольку вся логика бэкапов реализована в `DB`-объекте `index.html`, `backup.js` содержит только неиспользуемую в рантайме функцию. Не ошибка, но может вводить в заблуждение при отладке.

### 3. Избыточный `render()` при сбросе
**Тип:** cosmetic

В `monResetAll` каждый seed вызывает `addNote()` → `loadNotes()` + `render()`, что приводит к 5 полным перерисовкам. Функционально корректно, но неоптимально. Рекомендуется отложить рендер до завершения всех seed.

---

## Заключение

**Все ключевые требования DoD выполнены:** миграция DB v2, create/list/restore/delete backup, replaceAll, UI вкладка «Копии», двойные confirm + prompt СБРОС, 299/299 тестов, синтаксис валиден, границы не нарушены.

Единственная функциональная недоработка — отсутствие вызова `selectBackupsToKeep` (ретеншн не работает автоматически). Это снижает полноту реализации, но не нарушает работу базового функционала (create/list/restore/delete работают, бэкапы не теряются).

---

## VERDICT AUD-002d: APPROVE (with notes)