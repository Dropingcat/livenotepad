# AUD-002a — fix report

Карта: `M2-AUD-002a` — безопасный импорт: валидация, слияние, атомарность.
Дата: 2026-11-23. Роль: `general` (руки оркестратора, контракт 15). Правились только замечания ревью C-1…C-5 и пост-обработка. Принятое не переделывалось, TD не регистрировались, коммитов нет.

## 1. Что исправлено

### C-1 — tie-break `computeMetaFromEvidence` = `recomputeMeta`
- `www/js/import.js:265-272`: `positive` сортируется по `branch` (возрастание строки), затем максимум берётся последним — `ordered.reduce((a, b) => toCount(a.evidence) > toCount(b.evidence) ? a : b)`. Это в точности порядок `getAll()` (ключ `['stem','branch']`) + `>` из `WordLearningService.recomputeMeta` (`www/index.html:310`).
- `www/js/import.js:234-238`: докстринг функции фиксирует tie-break и причину синхронизации с рантаймом.
- Тесты: `test/import.test.js:577` — вход `[byt(5,1), rabota(5,3)]` → `PROVISIONAL`, `distinctNotes:3` (падает при возврате к `>=` без сортировки); `test/import.test.js:584` — обратный порядок входа → тот же результат (падает, если оставить `>` без сортировки).

### C-2 — тестируемая атомарность без новых зависимостей
- Новый `www/js/idb.js`:
  - `promTx` — строки 5-14: `req.onerror` → `reject(req.error || tx.error || new Error('Request failed'))`; `tx.onerror`/`tx.onabort` → `reject(tx.error || new Error(...))`; `tx.oncomplete` → `resolve(result)` без проверки на falsy.
  - `applyMergePlan` — строки 24-42: синхронные циклы `put/add` по `notes`, `word_evidence`, `word_meta`, `training_log`; лог с целым `id >= 0` — `put`, без `id` — `add` со снятым `id`; `catch` вызывает `tx.abort()` в собственном `try/catch` (строка 39) и пробрасывает исходную ошибку; возвращает `tx.objectStore('notes').count()`.
- `www/index.html:236`: `import { promTx, applyMergePlan } from './js/idb.js';`, локальный `promTx` из IIFE `DB` удалён.
- `www/index.html:281-286`: `DB.mergeAll(plan)` = одна `readwrite`-транзакция → `applyMergePlan(tx, plan)` → `promTx(tx, countReq)`; собственного `try/catch` в `mergeAll` больше нет (он в `applyMergePlan`). Остальные методы `DB` используют импортированный `promTx`.
- Новый `test/idb.test.js` (10 тестов, fake `tx`/`req`, без IndexedDB):
  - `promTx` resolve 0 при falsy `req.result` — строка 63; `req.error` при `tx.error=null` — 72; `tx.onerror`/`tx.onabort` с `tx.error=null` → `Error`, не `null` — 82/90.
  - `applyMergePlan`: `DataError` в середине → `aborted===true`, проброшена та же ошибка — 100; `DataCloneError` — 117; сбой самого `tx.abort()` не затирает исходную ошибку — 128; успех → `abort` не вызван, возвращён count request, `promTx` → 0 — 138; `add` без `id` — 152; пустой план → только `count` — 160.

### C-3 — `userCurated` только строгий `true`
- `www/js/import.js:257`: `metaRows.some(meta => meta.userCurated === true)` (было `Boolean(...)`).
- `www/js/import.js:199-201`: warning `word_meta[N]: userCurated должен быть boolean, будет проигнорирован`, если поле присутствует и не boolean; это не error.
- Тесты: `test/import.test.js:161` (`'false'` → warning, errors пусты), `:167` (boolean без warning), `:421` (`planImport` с `userCurated:'false'` → `false`).

### C-4 — `training_log[].ts` / `type` как warning
- `www/js/import.js:215-220`: `ts` присутствует и не конечное число → warning; `type` присутствует и не непустая строка → warning. Оба — не error.
- Тесты: `test/import.test.js:147` (плохие `ts`/`type` → warnings, `errors:[]`), `:154` (корректные — без warning).

### C-5 — тест `branch:''` проверяет любой warning про branch
- `test/import.test.js:126`: `result.warnings.every(w => !w.includes('branch'))`.

### Пост-обработка `importAll`
- `www/index.html:1195-1204`: локальный `logImportError`, чтобы не дублировать запись `IMPORT result:error`.
- `www/index.html:1206-1233`: чтение и `planImport` в отдельном `try`; сбой → toast + `IMPORT result:error`, данные не тронуты.
- `www/index.html:1235-1242`: `DB.mergeAll` в отдельном `try`; сбой → toast + `IMPORT result:error`, возврат (частичного импорта нет благодаря abort).
- `www/index.html:1244-1253`: `loadNotes`/`render`/`renderTab` в отдельном `try`; сбой после успешного коммита → `console.error` + toast «Импорт применён, но экран не обновился», `IMPORT result:error` НЕ пишется; успех → toast «Импорт завершён».

### logs + training_log
- `www/js/import.js:79-85`: если есть оба — warning `logs отброшен: используется training_log`; если только `logs` — прежний `logs → training_log`. `training_log` по-прежнему выигрывает (`import.js:97`).
- Тест: `test/import.test.js:173` — оба поля, `sections.training_log` берётся из `training_log`, warning присутствует.

## 2. Проверки

| # | Проверка / команда | Ожидание | Факт | PASS/FAIL |
|---|---|---|---|---|
| 1 | `npm test` | `# fail 0` | `# tests 171`, `# pass 171`, `# fail 0`, `duration_ms 1198` | PASS |
| 2 | `node --check www/js/idb.js` | exit 0 | exit 0 | PASS |
| 3 | `node --check www/js/import.js` | exit 0 | exit 0 | PASS |
| 4 | Извлечение inline-модуля по маркерам `<script type="module">…</script>` → `C:\Temp\opencode\app-check-002a-fix.mjs`, `node --check` | exit 0 | 56 732 байт, exit 0 | PASS |
| 5 | Мутация: удалить `tx.abort()` из `idb.js` → `node --test test/idb.test.js` | падение | `# fail 2` (DataError, DataCloneError); после восстановления `# fail 0` | PASS |
| 6 | Мутация: вернуть `>=` без сортировки в `computeMetaFromEvidence` → `node --test test/import.test.js` | падение | `not ok 144` (`test/import.test.js:577`); после восстановления `# fail 0` | PASS |
| 7 | Мутация: `>` без сортировки | падение | `not ok 145` (`test/import.test.js:584`); после восстановления `# fail 0` | PASS |
| 8 | Мутация: вернуть `Boolean(meta.userCurated)` | падение | `not ok 49` (`test/import.test.js:421`); после восстановления `# fail 0` | PASS |
| 9 | Браузер | не проверялся — гейт оркестратора | не запускался | N/A |

Прирост тестов: 153 → 171 (+10 `test/idb.test.js`, +8 `test/import.test.js`).

## 3. НАХОДКИ (09)

- **L3-1 (исправлена в ходе работы).** Первая формулировка reduce `(a, b) => b.evidence > a.evidence ? b : a` при равных `evidence` оставляла первый элемент, а не последний; тесты `test/import.test.js:577,584` поймали это (`CANDIDATE/1` вместо `PROVISIONAL/3`). Заменено на буквальный рантайм-редьюс `a.evidence > b.evidence ? a : b`. Остаточного риска нет: сортировка + последний максимум теперь совпадают с `getAll()` + `>`, что подтверждено обеими мутациями (пп. 6-7 таблицы).
- **L3-2 (наблюдение, не дефект).** Сортировка по `branch` использует строковое сравнение JS; `branch` — только латинские ключи из `BRANCHES` плюс `''`, поэтому порядок совпадает с сортировкой ключа IndexedDB (code units). Кириллических branch-ключей в модели нет.
- Уровней 1 и 2 не обнаружено.

## 4. Неопределённости

Нет. Браузерный гейт не запускался по контракту (зона оркестратора); логика транзакции проверена fake-тестами и мутациями.
