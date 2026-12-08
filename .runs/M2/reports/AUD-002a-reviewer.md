# AUD-002a — reviewer report

Карта: `M2-AUD-002a` — безопасный импорт: валидация, слияние, атомарность.
Дата: 2026-11-23. Роль: `reviewer` (руки оркестратора, контракт 05/06 §3.2/09). Код не правился.
Проверялось по файлам и командам, отчёт кодера принят как гипотеза.

## 1. Вердикт

**REQUEST_CHANGES.**

Основной DoD выполнен: валидация (включая F1 `branchConfidence`), порядок `parse → validate → warnings → plan → confirm → mergeAll`, отсутствие `clearAll` в `importAll`, upsert заметок, max-слияние обучения, пересчёт meta, `userCurated` ИЛИ, дедуп/сохранение id логов, событие `IMPORT`, одна `readwrite`-транзакция и синхронный `tx.abort()`.
Блокируют два пункта:

1. `computeMetaFromEvidence` расходится с `WordLearningService.recomputeMeta` на равных `evidence` (`>=` против `>`) — воспроизведено, меняет `state`/`distinctNotes` и, следовательно, `effectiveBranch`.
2. Негативные тесты атомарности, прямо перечисленные в DoD карты (sync `DataError`/`DataCloneError` → abort; `{notes:[]}` → `resolve 0`), отсутствуют: удаление `tx.abort()` из `mergeAll` не уронит ни один из 153 тестов.

## 2. Замечания

### C-1 (major) — разный tie-break у импорта и рантайма
- **Файл:строка:** `www/js/import.js:246` (ср. `www/index.html:336`).
- **Проблема:** `computeMetaFromEvidence` выбирает лучшую ветку через `>=` (первая при равенстве), а `WordLearningService.recomputeMeta` — через `>` (последняя в порядке `getAll()`, т.е. по возрастанию ключа `['stem','branch']`). При равном `evidence` и разных `distinctNotes` результаты расходятся: `distinctNotes`, `state`, а значит и `effectiveBranch` (для `CANDIDATE` он возвращает `null`). Докстринг функции (`import.js:217`) утверждает «повторяет пороги `recomputeMeta`», дизайн §7.6 требует пересчёта именно по `recomputeMeta`; тест `test/import.test.js:525` проверяет только не-равный случай и паритет не доказывает. Max-слияние как раз повышает вероятность равенств, так что случай не экзотический.
- **Предложение:** сделать tie-break явным и совпадающим с рантаймом (отсортировать `positive` по `branch` и брать последний максимум — как `getAll()` + `>`), либо ввести одно документированное правило и применить его в обоих местах; добавить тест на равные `evidence`. Правка `WordLearningService` вне скоупа 002a — синхронизацию можно зафиксировать тестом/комментарием.
- **Falsification:** скормить `computeMetaFromEvidence` две строки одного stem: `{branch:'byt',evidence:5,distinctNotes:1}` и `{branch:'rabota',evidence:5,distinctNotes:3}`; если обе реализации дают одинаковые `state`, замечание снято. Факт: импорт → `CANDIDATE/1`, `recomputeMeta` → `PROVISIONAL/3` (воспроизведено, `C:\Temp\opencode\review-002a-tie.mjs`).

### C-2 (major) — нет негативных тестов атомарности из DoD
- **Файл:строка:** `test/import.test.js:1` (DoD — `docs/superpowers/plans/2026-11-23-m2-plan.md:48`).
- **Проблема:** DoD прямо требует тестов «sync `DataError`/`DataCloneError` → abort; `{notes:[]}` → resolve 0; лог с `id` → id сохранён». Из трёх есть только третий (и то на уровне `planImport`). В `test/` нет ни одного упоминания `mergeAll`, `abort`, `DataError`, `DataCloneError`, `indexedDB`, `promTx` (проверено grep'ом). Браузерный гейт проверяет отказ на валидации, но не синхронное исключение в середине транзакции. Гарантия «сбой в середине ничего не меняет» держится на коде `index.html:294-310` и внешнем эксперименте ресерчера, а не на тестах проекта.
- **Предложение:** вынести `mergeAll` в тестируемый модуль с инъекцией `IDBFactory` (или добавить `fake-indexeddb` в devDependencies) и покрыть: sync `DataError`/`DataCloneError` в середине цикла → `abort` вызван, данные не изменились; пустой `notes` → `resolve(0)`; `promTx` при ошибке реджектит не-null. Если карта допускает отказ от теста — оформить это явно по 09, а не молчанием.
- **Falsification:** удалить `tx.abort()` из `index.html:308` и прогнать `npm test`; если появится хотя бы один FAIL — тесты есть. Факт: 153/153 PASS, т.е. тестов нет.

### C-3 (minor) — `userCurated` из файла приводится через `Boolean(...)`
- **Файл:строка:** `www/js/import.js:238`.
- **Проблема:** строка `"false"`, `"0"`, `"no"` и любой непустой объект становятся `true`. `validateImport` тип `word_meta.userCurated` не проверяет. Метка липкая (ИЛИ, дизайн §7.6), поэтому битый файл навсегда помечает слово как «user», и вкладка «Обучение» рисует ложный тег (`index.html:1059`). Данные не теряются, но доверие к метке нарушено.
- **Предложение:** принимать только `meta.userCurated === true`, либо валидировать boolean/добавлять warning при не-boolean.
- **Falsification:** `validateImport({word_meta:[{stem:'x',userCurated:'false'}]})` → `errors: []`, затем `planImport` → `userCurated: true`. Если получилось `false` — замечание снято. Факт: `true`.

### C-4 (minor) — `training_log[]` не проверяет `ts`/`type`; битый лог деградирует вкладку «Логи»
- **Файл:строка:** `www/js/import.js:199-207` (потребитель — `www/index.html:1106-1109`, `1122`).
- **Проблема:** проверяются только «объект» и `id`. Числовой `text`/`branch`/`from`/`to` (truthy, но не строка) роняет поиск по логам на `.toLowerCase is not a function`; `renderTab` ловит исключение и показывает «Ошибка: …» вместо списка. Невалидный `ts` даёт «Invalid Date», `type` — неверный тег. База при этом не портится, приложение не падает, но вкладка «Логи» перестаёт быть пригодной.
- **Предложение:** валидировать/нормализовать `ts` (конечное число) и `type` (непустая строка) как warning или коэрсить в `planImport`; в 002c добавить `typeof`-гарды в `renderLogs`. Сейчас это осознанно оставлено на 002c — зафиксировать в TD.
- **Falsification:** импортировать `{training_log:[{id:1,ts:'x',type:5,text:7}]}`, открыть «Логи», ввести любой символ в поиск. Если список не показывает «Ошибка: …toLowerCase…» — замечание снято. Факт: показывает.

### C-5 (minor) — тест «`branch:''` валиден и не даёт warning» проверяет не то
- **Файл:строка:** `test/import.test.js:126-130`.
- **Проблема:** заголовок обещает отсутствие warning'а, а ассерт проверяет только отсутствие подстроки `branchSource`. Предупреждение вида «неизвестный branch: » тест пройдёт.
- **Предложение:** `assert.ok(!result.warnings.some(w => w.includes('branch')))` (или `deepEqual(warnings, [])`).
- **Falsification:** добавить в `validateImport` безусловный `warnings.push('неизвестный branch: ')`; если тест остаётся зелёным — замечание верно.

## 3. Проверки

| # | Проверка / команда | Ожидание | Факт | PASS/FAIL |
|---|---|---|---|---|
| 1 | `npm test` (корень проекта) | `# fail 0` | `# tests 153`, `# pass 153`, `# fail 0`, `# duration_ms 479` | PASS |
| 2 | `node --check www/js/import.js` | exit 0 | exit 0 | PASS |
| 3 | Извлечение inline-модуля по маркерам `<script type="module">…</script>` → `C:\Temp\opencode\review-002a.mjs`, `node --check` | exit 0 | 57 326 байт, exit 0 | PASS |
| 4 | Поиск `clearAll` / `DB.clearAll` по `www/index.html` | в `importAll` (1194-1263) нет | def — 281, вызов — 1268 (`resetToDefault`); в `importAll` нет | PASS |
| 5 | Поиск `await` внутри `mergeAll` (290-312) | нет | нет (извлечённый модуль: `contains await in mergeAll region: False`) | PASS |
| 6 | diff `before/AUD-002a/index.html` → `www/index.html` (Python `difflib`) | только `importAll`, `DB.promTx`, `DB.mergeAll`, импорт функций | 9 opcode-блоков, все в этих местах: импорт функций, `promTx` (2 строки), `mergeAll`, остальное — тело `importAll`; CSS, `renderNote`, `renderTab`, `resetToDefault`, `clearAll`, `WordLearningService` не тронуты | PASS |
| 7 | `DB.mergeAll`: одна `readwrite`-транзакция на 4 store, синхронные циклы, `count` последним | да | `index.html:292-311`; count создан после циклов; `resolve(result)` без falsy-проверки | PASS |
| 8 | `DB.promTx`: реджект не-null | `req.error \|\| tx.error \|\| Error`, `tx.error \|\| Error` | `index.html:243-246` | PASS |
| 9 | `tx.abort()` в `catch` синхронно, до любого `await` | да | `index.html:307-310`; в методе и вызывающем коде до `await` нет | PASS |
| 10 | Порядок `importAll` | parse → validate → errors→return → warnings→confirm → read → plan → confirm → IMPORT → mergeAll → loadNotes/render/renderTab | `index.html:1203-1250` | PASS |
| 11 | `BRANCH_SOURCES` | ровно 6 значений | `constants.js:47-54` | PASS |
| 12 | F1: `branchConfidence:'0.9'` → error | error | код `import.js:139-141`; тест `import.test.js:111` | PASS |
| 13 | 59 новых тестов и их содержание (идемпотентность, max, userCurated, stateChanges, дедуп логов) | есть | 59 `test()`; блоки: 30/2/6/6/6/5/4 (в отчёте кодера таблица 29/2/6/8/7/5/4 — расходится по блокам, сумма 59 верна) | PASS |
| 14 | Негативные тесты атомарности из DoD | sync `DataError`/`DataCloneError`→abort, `{notes:[]}`→0 | в `test/` нет упоминаний `mergeAll`/`abort`/`DataError`/`indexedDB`/`promTx` | **FAIL** |
| 15 | Паритет `computeMetaFromEvidence` с `recomputeMeta` на равных `evidence` | одинаковый `state`/`distinctNotes` | импорт `CANDIDATE/1`, рантайм `PROVISIONAL/3` | **FAIL** |
| 16 | Браузерный артефакт `.runs/M2/artifacts/AUD-002a/browser-gate.json` (не перезапускался) | существует, 9/9, консоль чистая, утверждения согласуются с кодом | 9 steps `pass:true`, `consoleErrors: []`; тост «Импорт отклонён: секция notes: ожидается массив» и «Импорт завершён» совпадают с `index.html:1214/1249`; поля `IMPORT`-лога (`mode/source/result/counts`) — с `index.html:1244`; арифметика counts сходится (5 seed + 3 IMPORT = 8 логов) | PASS |
| 17 | `userCurated:'false'` не должен становиться `true` | `false`/warning | `true`, `errors: []` | **FAIL** |
| 18 | «Битый лог не ломает монитор» | список логов остаётся рабочим | числовой `text` → TypeError в поиске (`index.html:1106`), ловится `renderTab` → вкладка «Ошибка»; `ts` → «Invalid Date» | **FAIL** |

## 4. Разбор подозрительных мест (решения)

1. **Tie-break `>=` vs `>`.** Да, меняет `state`/`distinctNotes` и `effectiveBranch`; нужна синхронизация + тест. См. C-1. Уточнение: `>` в рантайме опирается на порядок `getAll()` (возрастание ключа), поэтому «просто заменить на `>`» без учёта порядка — не гарантия; нужен явный tie-break по `branch`.
2. **Типы `word_meta.state`/`userCurated`.** `state` безвреден: он не берётся из файла, а пересчитывается. `userCurated:"false"` → `true` — реально, липко, видно в мониторе; считать minor, исправить C-3.
3. **`training_log` без проверки `ts`/`type`.** Сломать БД/приложение не может, но делает вкладку «Логи» частично нерабочей (поиск) и вводит в заблуждение датами. По спеке §7.2 это не error; для 002a приемлемо как TD, для 002c — гарды.
4. **`planImport` пишет все текущие строки, не дельту.** В однопоточном UI между `Promise.all` чтением и `mergeAll` нет `await`, кроме `confirm()` (блокирующий), поэтому гонка с пользовательским вводом маловероятна. Но уже запущенная readwrite-транзакция (например, отложенная коррекция) может закоммититься после чтения и до merge — тогда `put` устаревшей строки откатит инкремент. Окно узкое, потеря — одна коррекция; TD, не блокер. Плюс O(n) перезапись на каждый импорт.
5. **`tx.abort()` сам бросает.** Теоретически (`InvalidStateError` на завершённой транзакции) затрёт исходную ошибку и `throw e` не выполнится. В текущем синхронном пути транзакция активна; не воспроизводимо, TD: обернуть `abort()` в `try/catch`.
6. **Одновременно `logs` и `training_log`.** `training_log` выигрывает, `logs` отбрасывается; warning только общий «logs → training_log», без указания, что данные `logs` потеряны. Приемлемо для legacy-алиаса, но стоит явного warning'а и теста в 002b. TD.
7. **`stats.legacyEvidence`.** Считает уникальные ключи всех входящих evidence (включая новые добавления), а не «строки, слитые по max без провенанса» (дизайн §7.6 `details.legacy`). Имя/семантика вводят в заблуждение в журнале. Не влияет на данные и решения слияния; TD (переименовать или считать фактически легаси-пересечение).

## 5. Техдолги (не регистрируются)

1. Негативные тесты атомарности и тестируемость `mergeAll` (см. C-2) — правильнее закрыть в 002a, но если оркестратор согласует перенос, зафиксировать по 09.
2. `mergeAll`/`planImport` переписывают все строки, а не дельту: O(n) и узкое окно lost update (п. 4).
3. `stats.legacyEvidence` — семантика/имя (п. 7).
4. Одновременные `logs` + `training_log` — нет явного warning'а о потере `logs` (п. 6).
5. `tx.abort()` без защиты от собственного исключения (п. 5).
6. `IMPORT result:error` пишется и при сбое после успешного коммита (`loadNotes`/`render`), т.е. возможен лог «error» при уже изменённых данных. Ловить ошибки пост-обработки отдельно.
7. `counts` события `IMPORT` = весь `plan.stats`, `details.learningStateChanges`/`legacy`/`userCuratedAdded` не выделены — 002c.
8. `stateChanges` не содержит `reason` и не фиксирует появление новых meta-строк (L3-2 кодера) — 002c/дизайн.
9. Браузерный артефакт не содержит `appHash` (ресерчер Q5 просил привязку к ревизии файла) — аудитору сложнее связать артефакт с проверенным `index.html` (sha256 `e0e3bc00b06b4a95…`).
10. В отчёте кодера расхождение по блокам тестов (29/8/7 против фактических 30/6/6 при верной сумме 59) и размеры файлов +1 строка — на выводы не влияет.

## 6. НАХОДКИ (09)

- **L2-1.** Tie-break `computeMetaFromEvidence` ≠ `recomputeMeta` на равных `evidence`; меняет `state`/`distinctNotes`/`effectiveBranch`. Уровень 2, блокирует APPROVE (C-1).
- **L2-2.** DoD-тесты атомарности (`DataError`/`DataCloneError`→abort, `{notes:[]}`→0) отсутствуют; ключевая гарантия карты не защищена регрессией. Уровень 2, блокирует APPROVE (C-2).
- **L3-1.** `userCurated` через `Boolean(...)`: строка `"false"` становится `true`, метка липкая (C-3).
- **L3-2.** `training_log` без `ts`/`type`: числовые поля ломают поиск во вкладке «Логи» (исключение ловится, вкладка показывает ошибку), даты — «Invalid Date» (C-4).
- **L3-3.** `stats.legacyEvidence` считает не то, что обещает имя/дизайн.
- **L3-4.** Одновременные `logs`+`training_log`: тихая потеря `logs`, только общий warning.

Критических (уровень 1) находок нет.
