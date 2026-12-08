# AUD-002a — re-review (round 2)

Карта: `M2-AUD-002a` — безопасный импорт: валидация, слияние, атомарность.
Дата: 2026-11-23. Роль: `reviewer` (round 2). Код проекта не правился. Для проверки C-2 выполнена временная мутация `www/js/idb.js` (удалён `tx.abort()`), затем файл восстановлен из байтовой копии; sha256 после восстановления — `95E78389C5396B4FFADEEB918FBA62B19DC8E4F6BE9BE04D8239A28AD45AA489`.

## 1. Вердикт

**APPROVE.**

C-1…C-5 закрыты. Блокирующих замечаний нет. Новых находок уровней 1/2/3 нет. C-4 закрыт warning'ом, как и предлагало первое ревью; остаточные `typeof`-гарды для `renderLogs` — техдолг 002c, карту не блокируют.

## 2. Закрытие C-1…C-5

| Замечание | Проверка | PASS/FAIL | Доказательство |
|---|---|---|---|
| C-1 (tie-break) | `positive` сортируется по `branch`, максимум берётся последним через `>`; паритет с `getAll()` + `>` в `recomputeMeta`; falsification в обоих порядках | PASS | `www/js/import.js:265-271`: `ordered.reduce((a,b) => toCount(a.evidence) > toCount(b.evidence) ? a : b)`. Рантайм: `www/index.html:263` (`getAllEvidence`), `305-316` (`recomputeMeta`, `reduce` на 310). Скрипт `C:\Temp\opencode\rereview-002a-tie.mjs`: вход `[byt 5/1, rabota 5/3]` и обратный — импорт `PROVISIONAL/3`, симуляция `getAll()+>` `PROVISIONAL/3`, `TIE_OK=true`; тесты `test/import.test.js:577,584`; `npm test` 171/171 PASS |
| C-2 (атомарность и тесты) | `promTx`/`applyMergePlan` вынесены в `idb.js`; `DB.mergeAll` использует их; sync `DataError`/`DataCloneError` → abort; тесты покрывают негативные случаи; мутация удаления abort роняет тесты и восстанавливается | PASS | `www/js/idb.js:5-14` (`promTx`), `24-42` (`applyMergePlan`), `39` (`tx.abort()` в защищённом `try/catch`), `40` (rethrow исходной ошибки). `www/index.html:236` (импорт), `281-286` (`DB.mergeAll`). `test/idb.test.js`: resolve 0 — 63; `req.error` при `tx.error=null` — 72; `tx.onerror` — 82; `tx.onabort` — 90; `DataError` → `aborted===true` — 100; `DataCloneError` — 117; сбой `abort()` не затирает ошибку — 128; успех без abort — 138; `add` без `id` — 152; пустой план — 160. Мутация: удалён `tx.abort()` → `# tests 10 # pass 8 # fail 2` (`not ok 5`, `not ok 6`); после восстановления sha256 совпал, `# pass 10 # fail 0` |
| C-3 (`userCurated`) | Только строгий `=== true`; не-boolean даёт warning; `'false'` в плане → `false` | PASS | `www/js/import.js:257` (`meta.userCurated === true`); warning `199-201`; тесты `test/import.test.js:161` (warning), `167` (boolean без warning), `421` (`'false'` → `false`). Скрипт: `'false'` → warning, `errors:[]`, plan `userCurated:false`; `true` → без warning |
| C-4 (`training_log[].ts/type`) | Некорректные `ts`/`type` — warning, не error; тесты на оба случая | PASS | `www/js/import.js:215-220`; тесты `test/import.test.js:147` (плохие `ts`/`type` → warnings, `errors:[]`) и `154` (корректные — без warning). Скрипт `{id:1,ts:'x',type:5}`: `errors:[]`, warnings про `ts` и `type`; `{id:1,ts:1,type:'CREATE'}` — без них. Warning достаточен для C-4; числовые `text/branch/from/to` — отдельный TD 002c |
| C-5 (`branch:''`) | Тест проверяет отсутствие любого warning про branch | PASS | `test/import.test.js:126-130`: `assert.ok(result.warnings.every(w => !w.includes('branch')))`; скрипт с `branch:''`: `errors:[]`, warnings только про отсутствующие секции, ни одного warning с `branch` |

## 3. Новые замечания

### N-1 (minor, не блокирует) — неточный диапазон строк в отчёте фикса
- **Файл:строка:** `.runs/M2/reports/AUD-002a-fix.md:9` (утверждение `www/js/import.js:265-272`).
- **Проблема:** фактический блок сортировки/выбора максимума — строки `265-271`; строка `272` — `const ratio = ...`. Это неточность нумерации в отчёте, не дефект кода.
- **Предложение:** указать `265-271`.
- **Falsification:** открыть `www/js/import.js:272` — там `const ratio`, а не `reduce`; поведение и тесты не затронуты.

Других новых замечаний нет.

## 4. Проверки

| # | Команда / проверка | Ожидание | Факт | PASS/FAIL |
|---|---|---|---|---|
| 1 | `npm test` (корень проекта) | `# fail 0` | `# tests 171`, `# pass 171`, `# fail 0`, `duration_ms 614.0103` | PASS |
| 2 | `node --check www/js/idb.js` | exit 0 | exit 0 | PASS |
| 3 | `node --check www/js/import.js` | exit 0 | exit 0 | PASS |
| 4 | Извлечение inline-модуля `<script type="module">` → `C:\Temp\opencode\rereview-002a.mjs`, `node --check` | exit 0 | 54 679 символов / 56 732 байта; exit 0 (совпадает с отчётом фикса) | PASS |
| 5 | `Get-FileHash -Algorithm SHA256 www/index.html` и сравнение с `appHash` артефакта | совпадение | `758824124e0507a8e30f61f37dc7c902c9e121b3034cb285b0891a3d2d8e390b` = `sha256:758824...8e390b` артефакта | PASS |
| 6 | Артефакт `.runs/M2/artifacts/AUD-002a/browser-gate-fixed.json` (не перезапускался) | 9/9 PASS, консоль чистая, шаги согласуются с кодом | 9 шагов `pass:true`, `consoleErrors:[]`, `ok:true`; тосты «Импорт отклонён: …» (`index.html:1188`), «Импорт завершён» (`1253`), «Импорт применён, но экран не обновился» (`1250`) совпадают с кодом; `counts`/`IMPORT`-поля соответствуют `1235`; арифметика counts непротиворечива | PASS |
| 7 | C-1 falsification, оба порядка входа | `PROVISIONAL`, `distinctNotes:3`, паритет | оба порядка: импорт `PROVISIONAL/3`, runtime-симуляция `PROVISIONAL/3`; тесты 577/584 зелёные | PASS |
| 8 | C-2 мутация: удалить `tx.abort()` из `idb.js` → `node --test test/idb.test.js`; восстановить → повторить | FAIL при мутации, PASS после | мутация: `# pass 8 # fail 2` (`not ok 5`, `not ok 6`); восстановление: hash `95E7…` и `# pass 10 # fail 0` | PASS |
| 9 | C-3 falsification: `userCurated:'false'` | warning и `false` | warning есть, `errors:[]`, план `false` | PASS |
| 10 | C-4 falsification: `ts:'x'`, `type:5` | warning, не error | `errors:[]`, warnings про `ts` и `type`; корректные значения warning'ов не дают | PASS |
| 11 | C-5 falsification: `branch:''` | нет warning'а про branch | warnings только «частичный файл…», `branch` не встречается | PASS |
| 12 | Пост-обработка `importAll` по коду | сбой `DB.mergeAll` → `IMPORT result:error`, данные не меняются; сбой `loadNotes/render/renderTab` после коммита → отдельный toast, без `result:error` | `www/index.html:1236-1242`: `mergeAll` в отдельном `try`, catch → toast + `logImportError` + return; `logImportError` — `1195-1204`; атомарность — `applyMergePlan` abort `idb.js:38-40` и тесты `idb.test.js:100,117`. `1244-1252`: catch после успешного коммита → `console.error` + отдельный toast, `logImportError` не вызывается; успешный toast — `1253`. Ошибка merge добавляет одну запись `IMPORT result:error` в `training_log` (по замыслу), notes/evidence/meta не меняются | PASS |
| 13 | diff `.runs/M2/before/AUD-002a/index.html` → `www/index.html` | только разрешённые места | 4 хунка: импорты (`import.js`, `idb.js`), удаление локального `promTx` и добавление `DB.mergeAll`, тело `importAll`. Других изменений нет. Новые файлы — `www/js/idb.js`, `test/idb.test.js` | PASS |
| 14 | `clearAll` в `importAll` | отсутствует; используется только `resetToDefault` | определение `272`, вызов `1261` (`resetToDefault`); в `importAll` (`1168-1256`) `clearAll` нет | PASS |
| 15 | `await` внутри `mergeAll` / `applyMergePlan` | нет | синхронные циклы; `mergeAll` (`281-286`) без `await` | PASS |
| 16 | `Monitor`, `renderNote`, `renderTab`, CSS, `resetToDefault`, `clearAll`, `WordLearningService` | не тронуты | в diff нет хунков в этих местах; изменён только `importAll`, вызывающий `renderTab` из того же IIFE | PASS |
| 17 | Число и состав тестов | 171; +10 `idb`, +8 `import` | всего 171; `test/import.test.js` — 67 `test()`, `test/idb.test.js` — 10; 153 + 18 = 171 | PASS |
| 18 | Утверждения отчёта фикса | без ложных утверждений | номера строк и состав тестов в основном точны; воспроизведена мутация `idb` (2 FAIL) и размер inline-модуля 56 732 байта; единственное расхождение — диапазон `265-272` вместо `265-271` (N-1) | PASS (с N-1) |
| 19 | Восстановление `idb.js`/`import.js` после мутации | hash совпадает с исходным | `idb.js` `95E78389…5AA489`, `import.js` `839BCD2C…561E13` — совпадают с замерами до мутации | PASS |

## 5. Техдолги (не регистрируются)

1. **C-4, остаток:** `training_log[]` с числовыми `text`/`branch`/`from`/`to` по-прежнему может уронить поиск во вкладке «Логи» (`renderLogs` → `.toLowerCase`); warning добавлен только для `ts`/`type`. В 002c — `typeof`-гарды или нормализация. Falsification: импорт `{training_log:[{id:1,ts:1,type:'CREATE',text:7}]}`, затем ввод символа в поиск логов.
2. `ts`/`type` предупреждаются только при наличии поля; отсутствующие `ts`/`type` не warning'ятся и дают «Invalid Date»/пустой тег — нормализация в 002c.
3. Fake-транзакция `test/idb.test.js` проверяет вызов `abort`, но не реальный откат IndexedDB; интеграционный тест с `fake-indexeddb`/браузером — на будущее.
4. `mergeAll`/`planImport` переписывают все строки, а не дельту: O(n) и узкое окно lost update (из первого ревью, не относится к C-1…C-5).
5. `stats.legacyEvidence` считает не то, что обещает имя; `counts` события `IMPORT` не выделяет `learningStateChanges`/`legacy`/`userCuratedAdded`; `stateChanges` без `reason` — 002c.
6. `computeMetaFromEvidence` для stem без evidence даёт `CANDIDATE/0`, тогда как runtime `recomputeMeta` делает early return и не меняет meta. Это осознанное поведение импорта («state не берётся из файла») и не регрессия фикса; отмечаю как наблюдение.

## 6. НАХОДКИ (09)

Находок не было. Ранее зафиксированные L2-1 (tie-break) и L2-2 (тесты атомарности) закрыты; новых находок уровней 1/2/3 нет.
