# AUD-002a-fix2 — целостный baseline импорта (F-2)

Карта: `M2-AUD-002a-fix2` — импорт читает текущее состояние одной readonly-транзакцией вместо четырёх отдельных.
Дата: 2026-11-24. Роль: `general` (руки оркестратора, контракт 15). Правки точечные: `www/js/idb.js`, `www/index.html` (`DB.getSnapshot`, `importAll`), `test/idb.test.js`. Принятое не переделывалось; `exportAll`, `Monitor`, `renderNote`, `renderTab`, `WordLearningService`, `resetToDefault`, `clearAll`, `planImport`, `mergeAll`, `exportAll` не тронуты. TD/план/отчёты не менялись, коммитов нет. Браузерный гейт не запускался (зона оркестратора).

## 1. Что изменено

### `www/js/idb.js:16-38` — новый `readSnapshot(tx)`
- Принимает уже открытую `readonly`-транзакцию по `notes/word_evidence/word_meta/training_log` (`:23`).
- Синхронно создаёт 4 запроса `getAll()` до установки обработчиков (`:25-28`); внутри транзакции нет ни одного `await`.
- `tx.oncomplete` (`:29-34`) резолвит `{notes, evidence, meta, logs}` из `request.result` в момент завершения транзакции (не в момент `getAll`).
- `tx.onerror` / `tx.onabort` (`:35-36`) реджектят `tx.error`, иначе осмысленный `Error('Snapshot transaction failed'/'… aborted')` — не `null`.
- Синхронное исключение `tx.objectStore()` (невалидный store) попадает в executor промиса и реджектит промис исходной ошибкой.

### `www/index.html:237` — импорт
- `import { promTx, applyMergePlan, readSnapshot } from './js/idb.js';`

### `www/index.html:277-281` — `DB.getSnapshot()`
```js
async getSnapshot() {
  if (!db) throw new Error('DB not initialized');
  const tx = db.transaction(['notes', 'word_evidence', 'word_meta', 'training_log'], 'readonly');
  return readSnapshot(tx);
},
```
- Одна транзакция на 4 store, `readonly`; проверка `db` до открытия транзакции.
- Метод добавлен, но `exportAll` намеренно не переведён (это карта 002b) — экспорт по-прежнему читает 4 отдельными `getAll*`.

### `www/index.html:1415-1424` — `importAll`
- `const [notes, evidence, meta, logs] = await Promise.all([...4 getAll*])` заменено на `const snapshot = await DB.getSnapshot();`.
- В `planImport` передаются `snapshot.notes/evidence/meta/logs` (явные поля, без изменения формы аргумента).
- Остальной поток импорта (валидация → warnings → `planImport` → подтверждение → `DB.mergeAll` → render → `IMPORT`) не менялся; поведение импорта прежнее.

### `test/idb.test.js:51-65, 116-198` — fake-тесты
- Импорт `readSnapshot` (`:3`).
- Новый хелпер `makeFakeSnapshotTx` (`:51-65`): fake-транзакция, журнал запрошенных store, fake-запросы `getAll()` с настраиваемым `result`.
- Добавлено 7 тестов (`:116-198`):
  1. одна транзакция, 4 store в порядке `notes/word_evidence/word_meta/training_log`, `oncomplete` → корректный snapshot;
  2. `request.result` читается на `oncomplete`, а не в момент `getAll` (подмена `result` до завершения видна в снимке);
  3. все 4 `getAll` вызваны синхронно до `oncomplete`, промис не резолвится раньше;
  4. `tx.onabort` без `tx.error` → reject `Error`, не `null`;
  5. `tx.onerror` без `tx.error` → reject `Error`, не `null`;
  6. `tx.error` пробрасывается при abort тем же объектом;
  7. повторный вызов на новом tx даёт независимый снимок (разные данные, по 4 запроса в каждой транзакции).

## 2. Проверки

| # | Проверка / команда | Ожидание | Факт | PASS/FAIL |
|---|---|---|---|---|
| 1 | `npm test` | `# fail 0` | `# tests 210`, `# pass 210`, `# fail 0`, `# skipped 0`, `# todo 0` | PASS |
| 2 | `node --test test/idb.test.js` | 17 тестов, fail 0 | `# tests 17`, `# pass 17`, `# fail 0` | PASS |
| 3 | `node --check www/js/idb.js` | exit 0 | exit 0 (`idb.js syntax OK`) | PASS |
| 4 | Извлечение inline-модуля по маркерам `<script type="module">…</script>` → `C:\Temp\opencode\a2fix2-inline.mjs`, `node --check` | exit 0 | 68 901 символ, exit 0 (`inline module syntax OK`) | PASS |
| 5 | Браузерный импортный сценарий | не проверялся — гейт оркестратора | не запускался | N/A |

Прирост тестов: 203 → 210 (+7 в `test/idb.test.js`).

## 3. НАХОДКИ (09)

- **L3-1 (наблюдение, вне карты).** `exportAll` (`www/index.html:1356-1366`) продолжает читать 4 store четырьмя отдельными `getAll*` — torn baseline в экспорте сохраняется до карты 002b, где `DB.getSnapshot()` уже в DoD. В рамках 002a-fix2 не менялось по границам карты.
- **L3-2 (наблюдение, контракт вызова).** `readSnapshot` рассчитывает на свежеоткрытую незавершённую транзакцию. Если передать уже завершённую транзакцию, `oncomplete` не сработает и промис останется висящим. Единственный продакшн-вызов (`DB.getSnapshot`) создаёт транзакцию непосредственно перед вызовом; в JS-типах это не выражено.
- **L3-3 (осознанное решение).** У запросов `getAll()` не выставляется собственный `onerror`: ошибка чтения в IndexedDB без обработчика отменяет транзакцию, и промис реджектится через `tx.onerror`/`tx.onabort`. Это соответствует контракту «реджект на tx.onerror/onabort»; отдельная ветка `req.error` не добавлялась, чтобы не дублировать обработку `promTx`.
- **L3-4 (наблюдение).** В fake-тестах `tx.oncomplete` вызывается вручную и не эмулируется порядок «сначала `tx.onerror`, затем `tx.onabort`»; в реальном IndexedDB первый reject выигрывает, второй игнорируется — поведение промиса от порядка не зависит.
- **L3-5 (наблюдение).** `readSnapshot` не задаёт `durability`/`mode` транзакции — режим `readonly` фиксируется вызывающим `DB.getSnapshot`. Тест проверяет только имена store и число запросов; строка `'readonly'` в `index.html` проверена чтением кода, не тестом (браузерный гейт — у оркестратора).

## 4. Неопределённости

- Реальное поведение IndexedDB в браузере (согласованность снимка при параллельной записи, срабатывание `onabort` при ошибке `getAll`) не измерялось: по контракту браузер не проверялся. Опора — спецификация IDB (все запросы одной транзакции видят одно состояние) и fake-тесты.
- `www/index.html` в этой карте не содержит других правок; хэш файла после правки в отчёте не фиксировался, т.к. карта не требует appHash (F-10 относится к 002b+).
- Строки `www/index.html:1415-1424` указаны по текущей ревизии; при следующей правке файла (PWA-001) они сдвинутся.
