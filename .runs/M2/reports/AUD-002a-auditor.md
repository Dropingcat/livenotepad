# AUD-002a — auditor report

Карта: `M2-AUD-002a` — безопасный импорт: валидация, слияние, атомарность.
Дата: 2026-11-23. Роль: `auditor` (процессный режим, руки оркестратора, контракты 05/06 §3.3/07/09). Код не правился; для проверки C-2 выполнена временная мутация `www/js/idb.js` с точным восстановлением из байтовой копии.

## Секция 0: «Сомнительное, что я проверил»

| Что показалось подозрительным | Как проверил | Что оказалось |
|---|---|---|
| В постановке, отчётах reviewer/rereview и журнале браузерный гейт назван «9/9», хотя шагов в артефакте может быть больше | `ConvertFrom-Json` по `.runs/M2/artifacts/AUD-002a/browser-gate-fixed.json` и `browser-gate.json`, подсчёт `result.steps.Count`, перебор имён и `pass` | **Проблема:** в обоих артефактах **10 шагов** (`app-loaded` … `import-logged`), все `pass:true`, `ok:true`, `consoleErrors:[]`. «9/9»/«9 steps» — занижение на 1. Функционально гейт зелёный (10/10). TD-DEV-8. |
| В `journal.jsonl` запись `coder-fix` (00:35) стоит перед `reviewer` round 1 (00:25), хотя фикс отвечает на замечания ревью | Чтение журнала, `ConvertFrom-Json`, сверка `logged_at`, отчётов и артефактов | Порядок файла не хронологический; timestamps и содержимое отчётов подтверждают фактический порядок worker → reviewer REQUEST_CHANGES → coder-fix → re-review APPROVE. Это дефект учётной записи, не пайплайна. TD-DEV-8. |
| Отчёт фикса указывает `www/js/import.js:265-272` для сортировки/выбора максимума | Чтение `import.js:264-273` | **N-1 подтверждён:** блок сортировки/`reduce` — 265–271; строка 272 — `const ratio`. Неточность нумерации, поведение и тесты не затронуты. |
| Отчёт фикса указывает `www/index.html:1235-1242` как «`DB.mergeAll` в отдельном `try`» | Чтение `index.html:1235-1242` | 1235 — `plan.logs.push(...)`; `try` начинается с 1236, `catch` — 1238–1242. Диапазон смещён на строку, семантика верна. |
| Отчёт кодера указывает `resetToDefault (1214+)` | Сверка с `.runs/M2/before/AUD-002a/index.html` и текущим файлом | В снапшоте `resetToDefault` начинается на 1211; 1214 — это `DB.clearAll()` внутри неё. В текущем файле функция начинается на 1258. Формулировка неточная (документальное). |
| Reviewer в первом ревью ссылался на `www/index.html:336`, а в текущем файле `recomputeMeta` — 305–316 | Сопоставление сдвига строк: до фикса был локальный `promTx` и другой `mergeAll` | Для ревизии первого ревью 336 правдоподобно; после фикса строки сдвинулись на −26. Противоречия нет. |
| `promTx` реджектит `req.error || tx.error`, а карта/дизайн пишут `tx.error || req.error` | Чтение `idb.js:9-12`, сверка с дизайном §7.5 | Оба варианта гарантируют не-null `Error`; при одновременно заданных ошибках выбирается `req.error` (более specific). Функционального дефекта нет; отмечаю как отклонение формулировки. |
| Fake-транзакция может не доказывать реальный откат IndexedDB | Чтение `test/idb.test.js:22-49,100-136`; сверка с дизайном §7.5/§7.6 и эмпирикой ресерчера | Fake проверяет вызов `abort`, а не реальный rollback. Это признано в дизайне и вынесено в TD-DEV-7; блокером не является. |
| `training_log` с числовым `text` может уронить поиск в «Логах» | Чтение `import.js:207-221` и потребителя `index.html:1106-1122`; сверка с C-4 | Warning добавлен только для `ts`/`type`; числовые `text/branch/from/to` по-прежнему могут дать `.toLowerCase` TypeError. База не портится; TD-DEV-4. |
| `mergeAll` переписывает все строки, а не дельту | Чтение `planImport`/`mergeAll`/`applyMergePlan`; оценка окна между чтением и commit | Подтверждено: O(n) и узкое окно lost update. TD-DEV-5; для текущих объёмов не блокер. |
| C-1: равенство `evidence` у `byt 5/1` и `rabota 5/3` может дать разный `state` в импорте и рантайме | `node C:\Temp\opencode\audit-002a-tie.mjs`, оба порядка входа; отдельная симуляция `getAll()` + `>` | Оба порядка: импорт `PROVISIONAL/3`, runtime-симуляция `PROVISIONAL/3`, `TIE_OK=true`. Код `import.js:265-271` сортирует по `branch` и берёт последний максимум через `>` — совпадает с `recomputeMeta` (`index.html:305-316`). C-1 закрыт. |
| C-2: удаление `tx.abort()` может не уронить тесты | Мутация `idb.js`: удалён `try { tx.abort(); } catch (_) {}`; `node --test test/idb.test.js`; восстановление из байтовой копии; повторный `npm test` | Мутация: `# tests 10 # pass 8 # fail 2` (`not ok 5`, `not ok 6`). Восстановление: SHA-256 `95E78389C5396B4FFADEEB918FBA62B19DC8E4F6BE9BE04D8239A28AD45AA489` совпал; `npm test` 171/171, `# fail 0`. C-2 закрыт. |
| Диф текущего `index.html` мог выйти за скоуп (Monitor, CSS, `renderTab`, `renderNote`, `resetToDefault`, `clearAll`, `WordLearningService`) | `git diff --no-index --stat/--unified=0 .runs/M2/before/AUD-002a/index.html www/index.html` | 81 вставка / 34 удаления, 4 хунка: импорты, удаление локального `promTx` + `DB.mergeAll`, тело `importAll`. В запрещённых местах изменений нет. |
| `appHash` артефакта мог не соответствовать текущему `index.html` | `Get-FileHash -Algorithm SHA256 www/index.html`; сравнение с `appHash` | `758824124E0507A8E30F61F37DC7C902C9E121B3034CB285B0891A3D2D8E390B` = `sha256:758824...8e390b`. Совпадает. |
| TD-DEV-4…7 могли дублировать ID или не соответствовать находкам | Чтение `docs/PROBLEMS_REGISTER.md`, подсчёт ID, сверка с §5 reviewer и §5 rereview | 8 ID (1–8), все уникальны; 4–7 по содержанию соответствуют находкам, статусы OPEN. Дублей нет. TD-DEV-8 добавлен аудитором. |
| `computeMetaFromEvidence` для stem без evidence даёт `CANDIDATE/0`, а runtime `recomputeMeta` делает early return | Прямой запуск `computeMetaFromEvidence([], [{stem:'x',...}])`; чтение `index.html:305-317` | Импорт → `CANDIDATE/0`, runtime оставляет meta без изменений. Дизайн §7.6 для `word_meta` без evidence требует `CANDIDATE`; импорт следует дизайну. Наблюдение, не регрессия. |
| Одновременные `logs` и `training_log`: данные `logs` теряются | Чтение `import.js:79-85,97`; тест `test/import.test.js:173` | `training_log` выигрывает, `logs` отбрасывается с явным warning. Для legacy-алиаса это осознанно; данные теряются, но пользователь предупреждён. Отдельного TD нет; в 002b стоит закрепить тестом. |
| Повторный импорт «идемпотентен», но в артефакте логи растут 10 → 11 | Чтение `browser-gate-fixed.json` (шаг `learning-idempotent`) и `importAll` | Notes/evidence/meta не меняются; добавляется новая запись `IMPORT` в append-only журнал. Это журналирование, а не нарушение идемпотентности данных. Наблюдение. |

## 1. Вердикт

**APPROVE.**

Обоснование: DoD карты выполнен по существу. C-1 (tie-break) и C-2 (негативные тесты атомарности) закрыты и воспроизведены независимо: оба порядка `byt 5/1` + `rabota 5/3` дают `PROVISIONAL/3`; удаление `tx.abort()` роняет ровно 2 теста, после точного восстановления `npm test` — 171/171, `# fail 0`. Валидация, слияние заметок/обучения, `userCurated`, `ts`/`type`, `clearAll`-запрет и одна транзакция на 4 store реализованы; скоуп `index.html` чистый. `appHash` артефакта совпадает с текущим файлом; гейт фактически 10/10 (не 9/9), консоль чистая. Остаточные риски — TD-DEV-4…7; новых блокирующих дефектов нет. Документальные расхождения (9/9, N-1, журнал) зафиксированы TD-DEV-8 и не меняют вердикт.

## 2. Проверки

| # | Проверка / команда | Ожидание | Факт | PASS/FAIL |
|---|---|---|---|---|
| 1 | `npm test` (корень проекта) | `# fail 0` | `# tests 171`, `# pass 171`, `# fail 0`, `duration_ms 757.6` | PASS |
| 2 | `node --check www/js/idb.js` | exit 0 | exit 0 | PASS |
| 3 | `node --check www/js/import.js` | exit 0 | exit 0 | PASS |
| 4 | Извлечение inline-модуля по маркерам `<script type="module">…</script>` → `C:\Temp\opencode\audit-002a-inline.mjs`; `node --check` | exit 0 | 56 732 байта, 1189 строк, exit 0 | PASS |
| 5 | `Get-FileHash -Algorithm SHA256 www/index.html` vs `appHash` артефакта | совпадение | `758824124E0507A8E30F61F37DC7C902C9E121B3034CB285B0891A3D2D8E390B` = `sha256:758824...8e390b` | PASS |
| 6 | Артефакт `browser-gate-fixed.json` (не перезапускался) | зелёный, консоль чистая | **10 шагов**, все `pass:true`, `ok:true`, `consoleErrors:[]`; «9/9» в отчётах — неверный счёт | PASS (факт), FAIL (заявленное число) |
| 7 | C-1 falsification: `computeMetaFromEvidence([byt 5/1, rabota 5/3])` и обратный порядок | `PROVISIONAL/3`, паритет с runtime | оба порядка: `PROVISIONAL/3`; runtime-симуляция `PROVISIONAL/3`; `TIE_OK=true` | PASS |
| 8 | C-1 код: `positive` сортируется по `branch`, максимум берётся последним через `>` | да | `import.js:265-271`; runtime `index.html:305-316` (`getAll()` + `>`) | PASS |
| 9 | C-2 мутация: удалить `tx.abort()` из `idb.js`; `node --test test/idb.test.js` | FAIL | `# tests 10 # pass 8 # fail 2` (`not ok 5`, `not ok 6`) | PASS |
| 10 | C-2 восстановление: байтовая копия, SHA-256, `npm test` | точный хэш и 171/171 | `95E78389C5396B4FFADEEB918FBA62B19DC8E4F6BE9BE04D8239A28AD45AA489`; 171/171, `# fail 0` | PASS |
| 11 | C-3: `userCurated:'false'` не становится `true` | warning/false | `import.js:257` — `=== true`; warning `199-201`; тесты 161/167/421; в плане `false` | PASS |
| 12 | C-4: `ts:'x'`, `type:5` | warning, не error | `import.js:215-220`; тесты 147/154; `errors:[]` | PASS |
| 13 | C-5: тест `branch:''` проверяет любой warning про branch | да | `test/import.test.js:126-130` — `warnings.every(w => !w.includes('branch'))` | PASS |
| 14 | Скоуп `index.html`: diff до/после | только импорты, `DB.promTx`/`DB.mergeAll`, `importAll` | 4 хунка, 81 вставка / 34 удаления; CSS/`renderNote`/`renderTab`/`resetToDefault`/`clearAll`/`WordLearningService` не тронуты | PASS |
| 15 | `clearAll` в `importAll` | отсутствует | единственное использование — `resetToDefault` (`index.html:1261`) | PASS |
| 16 | `await` внутри `mergeAll`/`applyMergePlan` | нет | синхронные циклы; одна `readwrite`-транзакция на 4 store; `count` последним | PASS |
| 17 | `promTx` реджектит не-null | `Error`, не `null` | `idb.js:9-12`: `req.error || tx.error || Error`, `tx.error || Error`; тесты 72/82/90 | PASS |
| 18 | Число тестов | 171; +10 `idb`, +8 `import` | `test/import.test.js` 67, `test/idb.test.js` 10; 153 + 18 = 171 | PASS |
| 19 | `computeMetaFromEvidence` сортирует по `branch` и берёт последний максимум | да | `import.js:265-271`; `ordered.reduce((a,b) => a.evidence > b.evidence ? a : b)` | PASS |
| 20 | TD-реестр | без дублей, OPEN | 8 уникальных ID, TD-DEV-1…8, все OPEN; 4–7 соответствуют находкам | PASS |
| 21 | Процесс: worker/reviewer/fix/rereview, артефакты и журнал | порядок и записи | все 6 отчётов + 2 JSON + 2 артефакта + before-снапшот существуют; журнал 11 валидных JSONL-строк | PASS |
| 22 | Журнал: хронология | по событиям | `coder-fix` 00:35 стоит перед `reviewer` 00:25; timestamps/отчёты порядок подтверждают, файл — нет | PASS (процесс), FAIL (порядок строк) |
| 23 | N-1: `import.js:265-272` vs факт | 265–271 | 265–271 reduce, 272 `const ratio`; N-1 подтверждён | PASS (подтверждено) |
| 24 | Отчёт кодера: `resetToDefault (1214+)` | корректная ссылка | в снапшоте функция с 1211, 1214 — `clearAll` внутри; в текущем — 1258 | FAIL (документальное) |
| 25 | Остаточные риски: fake-транзакция, O(n), malformed logs | TD, не блокер | TD-DEV-7 / TD-DEV-5 / TD-DEV-4; эмпирика S2/S3 и дизайн §7.5 допускают fake-тесты | PASS (как TD) |
| 26 | `training_log` с числовым `text` не ломает «Логи» | нет TypeError | не гарантировано: `.toLowerCase` без `typeof`-гарда; TD-DEV-4 | PASS (как TD) |

## 3. Техдолги

- `TD-DEV-1`…`TD-DEV-3` — ранее зарегистрированы по AUD-001, OPEN; в этом аудите не пересматривались по существу (вне карты 002a).
- `TD-DEV-4` — подтверждён: `training_log[]` числовые `text/branch/from/to`, отсутствующие `ts/type`; поиск в «Логах» может упасть; LOW, OPEN. Формулировка соответствует C-4 и остатку после фикса.
- `TD-DEV-5` — подтверждён: `mergeAll`/`planImport` переписывают все строки, O(n) и узкое окно lost update; MEDIUM, OPEN.
- `TD-DEV-6` — подтверждён: `stats.legacyEvidence` считает не легаси-пересечение; `counts` события `IMPORT` не выделяет `learningStateChanges`/`legacy`/`userCuratedAdded`; `stateChanges` без `reason`; LOW, OPEN.
- `TD-DEV-7` — подтверждён: fake-транзакция проверяет вызов `abort`, не реальный откат IndexedDB; LOW, OPEN. Содержание корректно; severity LOW оптимистична для ключевой гарантии — рекомендую поднять до MEDIUM при следующем пересмотре, но карту это не блокирует.
- `TD-DEV-8` — **новый, зарегистрирован аудитором**: доказательная база 002a — «9/9» при 10 шагах артефакта и нехронологическая запись журнала; LOW, OPEN.
- Дублей ID нет; все записи имеют комментарий, условия закрытия и блок `M2 / AUD-002a`.

## 4. НАХОДКИ (эскап-хэтч)

| Уровень | Что нашёл | Что сделал | Где зафиксировано |
|---|---|---|---|
| 1 | Нет | — | — |
| 2 | Браузерный гейт в отчётах/журнале назван 9/9, фактически 10/10 | Зарегистрировал TD-DEV-8; вердикт не меняю, артефакт зелёный | `docs/PROBLEMS_REGISTER.md`, этот отчёт |
| 2 | `journal.jsonl` не в хронологическом порядке (fix перед reviewer round 1) | Зафиксировал в TD-DEV-8; фактический порядок подтверждён timestamps/отчётами | `docs/PROBLEMS_REGISTER.md`, этот отчёт |
| 2 | N-1: отчёт фикса `265-272` вместо `265-271` | Подтвердил, отметил как документальное; нового TD не требует (уже N-1) | этот отчёт |
| 2 | Отчёт кодера: `resetToDefault (1214+)` вместо 1211/1258 | Отметил как документальную неточность; на выводы не влияет | этот отчёт |
| 2 | TD-DEV-4…7 зарегистрированы оркестратором, а не нашедшим ревьюером (отклонение от 05 §4) | Содержание проверено и корректно; процессное замечание, отдельный TD не заводил | этот отчёт |
| 3 | Нет | — | — |

Критических находок уровня 1/3 нет. Уровень 2 не блокирует APPROVE: все пункты документальные/учётные, код и данные не затронуты.

## 5. Процессная оценка

- **Пайплайн соблюдён:** worker (00:10) → reviewer round 1 `REQUEST_CHANGES` (00:25) → coder-fix (00:35) → re-review round 2 `APPROVE` (00:55). Отчёты и JSON существуют, содержат причины/закрытие C-1…C-5.
- **Re-review действительно проверял мутацию:** независимо воспроизвёл удаление `tx.abort()` → 2 FAIL; восстановление дало исходный SHA-256 `95E7…`; `npm test` 171/171. Заявление re-review подтверждено.
- **Браузерный гейт:** не перезапускался (по контракту — зона оркестратора). `appHash` связывает артефакт с текущим `index.html`; фактически 10/10, а не 9/9. Это разрыв в точности доказательств, но не в их наличии.
- **Журнал:** 11 валидных записей; хронология строк нарушена (fix перед reviewer round 1). Фактический порядок восстанавливается по `logged_at` и отчётам, поэтому пайплайн не считается нарушенным.
- **TD:** 4–7 зарегистрированы не нашедшим (ревьюером), а оркестратором — отклонение от 05 §4; содержание и условия закрытия корректны. TD-DEV-8 добавлен аудитором.
- **Разрывов доказательств, отменяющих APPROVE, нет.** Есть documentation debt (9/9, N-1, resetToDefault, журнал), он вынесен в TD-DEV-8/отчёт.

## 6. Остаточные риски (не блокируют карту)

1. **TD-DEV-7 (fake-транзакция):** тест доказывает вызов `abort`, но не реальный откат IndexedDB. Дизайн §7.5 прямо допускает fake-тесты + эмпирику ресерчера S2/S3; для полного закрытия нужен `fake-indexeddb` или браузерный интеграционный тест.
2. **TD-DEV-5 (O(n)/lost update):** полная перезапись строк приемлема для текущих объёмов; при росте журнала нужна дельта/проверка ревизии.
3. **TD-DEV-4 (malformed `training_log`):** числовые `text/branch/from/to` деградируют вкладку «Логи», но не портят БД; гарды — в 002c.
4. **`logs` + `training_log`:** `training_log` выигрывает, `logs` теряется с явным warning; для legacy-алиаса допустимо, но в 002b стоит закрепить тестом.
5. **`promTx` порядок ошибок:** `req.error || tx.error` вместо `tx.error || req.error` из карты; обе ветки дают не-null `Error`, функционального дефекта нет.
6. **Meta без evidence:** импорт даёт `CANDIDATE/0`, runtime `recomputeMeta` делает early return; дизайн §7.6 требует `CANDIDATE` для сироты, поэтому поведение импорта осознанное.

## 7. Артефакты

- Отчёт: `.runs/M2/reports/AUD-002a-auditor.md`
- JSON: `.runs/M2/reports/AUD-002a-auditor.json`
- Реестр TD: `docs/PROBLEMS_REGISTER.md` (TD-DEV-8 добавлен)
- Проверенные артефакты: `.runs/M2/reports/AUD-002a-{worker,reviewer,fix,rereview}.md`, `.runs/M2/reports/AUD-002a-{reviewer,rereview}.json`, `.runs/M2/artifacts/AUD-002a/browser-gate-fixed.json`, `.runs/M2/journal.jsonl`, `.runs/M2/before/AUD-002a/index.html`.
