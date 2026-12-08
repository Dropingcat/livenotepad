# AUD-002a-fix2 — auditor report

Карта: `M2-AUD-002a-fix2` — целостный baseline импорта (F-2).
Дата: 2026-11-24. Роль: `auditor` (руки оркестратора, контракты 05/06 §3.3/07/09). Режим: `process`. Код и чужие отчёты не правил; единственная запись вне отчёта — новый `TD-DEV-14` в `docs/PROBLEMS_REGISTER.md` (условия закрытия внутри).

## Секция 0: «Сомнительное, что я проверил»

| Что показалось подозрительным | Как проверил | Что оказалось |
|---|---|---|
| `appHash` гейта мог быть снят до правки fix2 (гейт старше отчёта) | `Get-FileHash -Algorithm SHA256 www/index.html`; сравнение с `appHash` из `browser-gate.json`; mtime файлов | **ОК:** `75207c1c72da48d844200ee1997297eaa8a18fdf83773cf0d3139bb91688d72a` совпадает. `index.html` mtime 00:30:31, гейт 00:32:12 — гейт снят ПОСЛЕ правки, на текущем коде. |
| В отчёте кодера «гейт не запускался», а в журнале гейт приписан coder-записи | mtime отчёта (00:31:41) vs mtime гейта (00:32:12); чтение `journal.jsonl` | **Проблема (процесс):** гейт запущен оркестратором после отчёта, но записан в журнал как артефакт coder. Код и вердикт не затронуты; F-5. |
| `68 901 символ` inline-модуля | Извлечение тела между маркерами `<script type="module">` и первым `</script>`; `node`-замер | **Проблема (единицы):** тело — **66 118 UTF-16 code units**, 1 446 строк, **68 901 байт UTF-8**. 68 901 — это байты, а не «символы». `node --check` exit 0. TD-DEV-13. |
| Номера строк `index.html:237`, `277-281`, `1415-1424` | `git diff --no-index` (хунки), `node`-разбивка файла по `\n` | **ОК:** импорт — 237, `getSnapshot` — 277–281, изменённый блок `importAll` — 1415–1424 (сама замена 1417–1424). Мой первый подсчёт через `Get-Content`-массив дал 236/276 — ошибка была **у меня** (сдвиг индексации), отчёт кодера верен. |
| `test/idb.test.js:51-65` для `makeFakeSnapshotTx` | `node`-разбивка файла по `\n` | **Проблема (мелкая):** хелпер занимает **51–67**; 65 — закрытие `makeFakeTx`, без `return` и `}`. TD-DEV-13. |
| `npm test` 210/210 | `npm test` | **ОК:** `# tests 210`, `# pass 210`, `# fail 0`, `# skipped 0`, `# todo 0`. |
| 17 тестов `test/idb.test.js` | `node --test test/idb.test.js` | **ОК:** `# tests 17`, `# pass 17`, `# fail 0`. |
| Inline-модуль синтаксически валиден | Извлечение по маркерам → `C:\Temp\opencode\audit-fix2-inline.mjs`; `node --check` | **ОК:** exit 0, 66 118 code units. |
| «Одна транзакция, 4 store, нет `await` внутри» | Чтение `www/js/idb.js:23-38`; `grep` по `await` внутри функции | **ОК:** один `new Promise`, 4 синхронных `getAll()` до установки обработчиков, `await`/`async` внутри нет; резолв на `tx.oncomplete`. |
| `reject` может быть `null` | Чтение `idb.js:35-36`; тесты `test/idb.test.js:157-178` | **ОК:** `tx.error || new Error('Snapshot transaction failed'/'… aborted')`; тесты подтверждают `Error`, не `null`. |
| Ошибка отдельного `getAll` не обрабатывается (`req.onerror` не задан) | Чтение `idb.js:25-28`; спецификация IDB (необработанная ошибка запроса отменяет транзакцию); L3-3 кодера | **ОК (принято):** reject придёт через `tx.onerror`/`tx.onabort`. Реальный отказ `getAll` в браузере не инсценировался — `[UNVERIFIED]`, тот же класс, что TD-DEV-7. |
| `readSnapshot` на уже завершённой транзакции зависнет | Анализ кода; L3-2 кодера; поиск вызовов | **Факт:** да, промис не сядет. Продакшн-вызов один — `DB.getSnapshot` создаёт транзакцию непосредственно перед вызовом (`index.html:279-280`), путь недостижим. Остаточное наблюдение, не TD. |
| `exportAll` не должен быть тронут | `git diff --no-index` before/current | **ОК:** 0 изменений в `exportAll` (`index.html:1356-1372`); torn export остаётся до 002b — это F-2 только для импорта. |
| Переписаны ли `Monitor`/`renderNote`/`renderTab`/`WordLearningService`/`resetToDefault`/`clearAll`/`planImport`/`mergeAll` | `git diff --no-index --stat` + хунки; сравнение `idb.js` с `C:\Temp\opencode\audit-002a-idb.bak` | **ОК:** `index.html` — 3 хунка, +13/−8; `idb.js` — +24/−0 (только новый `readSnapshot`). Перечисленные функции не менялись. |
| Битый импорт мог изменить данные | `browser-gate.json` шаг `broken-import-rejected`; выражение гейта `C:\Temp\opencode\gate-aud-002a-expr.js:86-95` | **ОК:** toast «Импорт отклонён», notes/evidence/meta не изменились (`logs` 31→32), `brokenErrorLogged:true` — в `training_log` есть `type:'IMPORT' && result:'error'` (`index.html:1395`). |
| `import-logged` count 6, а samples 4 и все `result:'ok'` — не потеряна ли ошибка | Чтение выражения гейта `:129-135` | **ОК:** шаг фильтрует только `result:'ok'` и берёт последние 4; error-запись проверена отдельным шагом. Противоречия нет. |
| Частичный импорт/слияние/идемпотентность | `browser-gate.json` шаги 5–9 | **ОК:** notes 6→7, evidence/meta не тронуты; meta пересчитана (`CANDIDATE`); повторный импорт не меняет evidence/meta (2/2), logs 34→35 (только `IMPORT`). |
| DoD «fake-тест: readonly» выполнен? | `grep` по `test/` (`readonly`, `getSnapshot`); чтение `test/idb.test.js:116-198`; `index.html:279` | **Проблема:** тесты readonly не проверяют; строка `'readonly'` подтверждена только чтением кода (кодер сам указал в L3-5). TD-DEV-14. |
| Журнал: `logged_at` coder-записи 03:55 | Системное время (00:35), mtime отчёта 00:31:41, гейта 00:32:12; чтение `journal.jsonl` | **Проблема:** метка в будущем на ~3 ч 20 мин — TD-DEV-9 воспроизведён (уже OPEN). |
| Вердикт ревьюера fix2 существует? | `Get-ChildItem .runs\M2\reports\AUD-002a-fix2*`; чтение журнала | **Проблема (процесс):** нет ни `.md`, ни `.json`, ни записи `reviewer` в журнале. Аудит выполнен независимо по прямому указанию постановки; F-4. |
| Базовая точка отсчёта — действительно одобренный AUDIT-001? | `Get-FileHash` `.runs/M2/snapshot/index.html` и `.runs/M2/before/AUD-002a-fix2/index.html` | **ОК:** оба `FD4DF2D9BFCC1FCD3C4A6662764B90B09A8034FCA9DBDBE84036B78F46CDD008` — снапшот одобренного AUDIT-001 и before fix2 совпадают. |
| Дубли TD при добавлении нового | Чтение `docs/PROBLEMS_REGISTER.md` (TD-DEV-1…13) | **ОК:** 13 ID, уникальны; `TD-DEV-14` — следующий свободный, семантически не пересекается с 7/12/13. |

## 1. Вердикт

**APPROVE.** Ядро карты выполнено и подтверждено: `readSnapshot` читает `notes/word_evidence/word_meta/training_log` одной `readonly`-транзакцией, все 4 `getAll()` создаются синхронно, `await` внутри нет, резолв на `tx.oncomplete`, reject — всегда не-null `Error`; `DB.getSnapshot` создаёт транзакцию на 4 store в режиме `readonly`; `importAll` переведён с `Promise.all` четырёх `getAll*` на `DB.getSnapshot()`, форма аргумента `planImport` и весь остальной поток не изменены. Поведение импорта прежнее (diff: 3 хунка, +13/−8), `exportAll` и перечисленные в постановке функции не тронуты.

Доказательства: `npm test` 210/210; `test/idb.test.js` 17/17; `node --check` idb.js и inline — exit 0; `appHash` гейта совпадает с SHA-256 текущего `index.html` (`75207c1c…`), гейт снят после правки; 10/10 шагов, `consoleErrors:[]`; битый импорт не изменил данные и записал `IMPORT result:error`; частичный импорт, слияние learning и идемпотентность — PASS.

Оговорки, не блокирующие вердикт: (1) буквальный пункт DoD «fake-тест: readonly» не выполнен — readonly подтверждён чтением кода, а не тестом → `TD-DEV-14` LOW; (2) units-ошибка «68 901 символ» (фактически 68 901 байт / 66 118 code units) и диапазон хелпера 51-65 вместо 51-67 → `TD-DEV-13` (уже OPEN); (3) метка журнала в будущем → `TD-DEV-9` (уже OPEN); (4) вердикта ревьюера на момент аудита нет — карту нельзя закрывать до его `APPROVE` и записи в журнале (F-4). F-2 закрыт этой картой **для импорта**; torn baseline экспорта остаётся штатной задачей 002b.

## 2. Проверки

| # | Проверка / команда | Ожидание | Факт | PASS/FAIL |
|---|---|---|---|---|
| 1 | `npm test` | `# fail 0` | `# tests 210`, `# pass 210`, `# fail 0`, `# skipped 0`, `# todo 0` | PASS |
| 2 | `node --test test/idb.test.js` | 17/17 | `# tests 17`, `# pass 17`, `# fail 0` | PASS |
| 3 | `node --check www/js/idb.js` | exit 0 | exit 0 | PASS |
| 4 | Извлечение inline по маркерам → `C:\Temp\opencode\audit-fix2-inline.mjs`; `node --check` | exit 0 | 66 118 code units / 68 901 байт / 1 446 строк, exit 0 | PASS |
| 5 | `Get-FileHash -Algorithm SHA256 www/index.html` vs `appHash` | совпадение | `75207c1c72da48d844200ee1997297eaa8a18fdf83773cf0d3139bb91688d72a` = `sha256:75207c1c…` | PASS |
| 6 | `browser-gate.json` (не перезапускал) | 10/10, `consoleErrors:[]` | `stepCount:10`, `passCount:10`, `ok:true`, `errors:[]`, `consoleErrors:[]`; mtime 00:32:12 > правки 00:30:31 | PASS |
| 7 | Битый импорт: данные целы + `IMPORT result:error` | да | notes/evidence/meta без изменений, logs 31→32, `brokenErrorLogged:true` (выражение гейта `:86-95`) | PASS |
| 8 | Частичный импорт notes | +1 note, learning цел | notes 6→7, evidence 1, meta 1; note найдена | PASS |
| 9 | Слияние learning + пересчёт meta | evidence/meta добавлены, state не доверен | ev `evidence:2`, meta `CANDIDATE` (не `CONFIRMED`) | PASS |
| 10 | Идемпотентность повторного импорта | counts learning не растут | evidence 2→2, meta 2→2, logs 34→35 (только `IMPORT`) | PASS |
| 11 | Журнал `IMPORT` | события с counts | 6 ok-событий, сэмплы с `notesAdded/evidenceAdded` | PASS |
| 12 | `readSnapshot`: одна транзакция, 4 store, readonly, нет `await` | да | `idb.js:23-38`; `index.html:279` — `transaction([...4...], 'readonly')` | PASS (код), FAIL (тест readonly) |
| 13 | Reject не-null при `onerror`/`onabort` | `Error` | `tx.error \|\| new Error(...)`; тесты 157–178 | PASS |
| 14 | `importAll` использует `DB.getSnapshot()` | да | `index.html:1417`; явные поля `snapshot.notes/evidence/meta/logs` в `planImport` (`:1418-1424`) | PASS |
| 15 | Поведение импорта не изменилось | только чтение baseline | diff: изменён только блок чтения; валидация/warnings/confirm/merge/render/`IMPORT` — прежние | PASS |
| 16 | `exportAll` не тронут | 0 изменений | `index.html:1356-1372` вне diff | PASS |
| 17 | Защищённые функции не переписаны | 0 изменений | diff: 3 хунка (+13/−8); `idb.js` +24/−0 (только `readSnapshot`); `Monitor`/`renderNote`/`renderTab`/`WordLearningService`/`resetToDefault`/`clearAll`/`planImport`/`mergeAll` не менялись | PASS |
| 18 | Скоуп diff | только заявленные файлы/места | `www/index.html` (импорт, `getSnapshot`, `importAll`), `www/js/idb.js` (+`readSnapshot`), `test/idb.test.js` (+7 тестов) | PASS |
| 19 | Прирост тестов | 203 → 210 | +7 в `test/idb.test.js` | PASS |
| 20 | DoD «fake-тест: readonly» | тест есть | теста нет; `grep` по `test/` — 0 хитов `readonly`/`getSnapshot`; `TD-DEV-14` | FAIL (не блокер) |
| 21 | Базовая точка | before = одобренный AUDIT-001 | `snapshot/index.html` и `before/AUD-002a-fix2/index.html` оба `FD4DF2D9…` | PASS |
| 22 | TD без дублей | новый ID свободен | 13 ID уникальны; `TD-DEV-14` добавлен с условиями закрытия | PASS |
| 23 | Журнал | корректные метки/порядок | запись coder fix2 есть; `logged_at` 03:55 при фактических 00:31–00:35 — TD-DEV-9 | FAIL (процесс) |
| 24 | Вердикт ревьюера | `reviewer_<ID>.json` + журнал | отсутствует (на момент аудита); F-5 | FAIL (процесс) |
| 25 | Неопределённости кодера | зафиксированы | 2 пункта (§4 отчёта): реальный IDB и appHash — честно; readonly-пробел раскрыт в L3-5 | PASS |

## 3. TD

- **Новый:** `TD-DEV-14` (LOW) — DoD «fake-тест: readonly» не покрыт тестом; readonly подтверждён только кодом `www/index.html:279`. Условия закрытия: `fake-indexeddb`-тест/статическая проверка режима либо переформулировка DoD в 002b/002c. Записан в `docs/PROBLEMS_REGISTER.md`.
- **Воспроизведены (новых ID не создавал — запрет дублей):**
  - `TD-DEV-9` (MEDIUM) — `logged_at` fix2-записи 03:55 при системном 00:35 и mtime 00:31–00:32; метка в будущем.
  - `TD-DEV-13` (LOW) — доказательная точность: «68 901 символ» вместо 66 118 code units (68 901 — байты); `makeFakeSnapshotTx` 51–65 вместо 51–67.
- **F-2:** закрыт этой картой для импорта. `exportAll` (`index.html:1356-1366`) по-прежнему читает 4 отдельными `getAll*`; это не дефект fix2 — пункт DoD карты 002b (`DB.getSnapshot()` для экспорта).

## 4. НАХОДКИ (09)

| # | Уровень | Что нашёл | Куда деть | Чем подтверждено |
|---|---|---|---|---|
| F-1 | 2 — зафиксировать | DoD-пункт «fake-тест: readonly» не выполнен: readonly-режим задаётся в `DB.getSnapshot`, но ни один тест/гейт его не утверждает | `TD-DEV-14` (LOW) | `grep` по `test/` — 0 хитов; `test/idb.test.js:116-198`; `index.html:279`; L3-5 кодера |
| F-2 | 3 — эскалировать (наблюдение) | inline-размер назван «68 901 символ», фактически 66 118 code units / 68 901 байт; диапазон хелпера 51–65 вместо 51–67 | `TD-DEV-13` (уже OPEN) | `node`-замер тела; `node`-разбивка `test/idb.test.js` |
| F-3 | 3 — эскалировать (процесс) | `logged_at` coder-записи fix2 в будущем (~+3 ч 20 мин) | `TD-DEV-9` (уже OPEN) | `journal.jsonl` 03:55; системное 00:35; mtime 00:31:41/00:32:12 |
| F-4 | 3 — эскалировать (процесс) | Вердикт ревьюера fix2 отсутствует: нет `.md`/`.json`, нет записи `reviewer` в журнале — нарушен вход §3.3 контракта 06 | Не закрывать карту до `reviewer` `APPROVE` + записи в журнале | `Get-ChildItem .runs\M2\reports\AUD-002a-fix2*`; `journal.jsonl` |
| F-5 | 3 — эскалировать (процесс) | Журнал приписал браузерный гейт coder-записи, хотя отчёт кодера (00:31:41) прямо говорит «гейт не запускался», а гейт снят позже (00:32:12) | Оркестратору: отдельная запись о прогоне гейта или корректная атрибуция | mtime отчёта/гейта; `journal.jsonl` |
| F-6 | 3 — наблюдение | `readSnapshot` на уже завершённой транзакции не сядет никогда (L3-2 кодера); продакшн-путь создаёт свежую транзакцию, недостижимо | Без TD; при выносе `DB` в модуль — типизировать контракт | чтение `idb.js:23-38`, `index.html:277-281` |
| F-7 | 3 — наблюдение | `exportAll` остаётся с torn baseline; F-2 закрыт только для импорта | План 002b (уже в DoD) | `index.html:1356-1366`; план 002b |

Наблюдения кодера L3-3 (нет `req.onerror`, опора на abort транзакции) и L3-4 (порядок `onerror`→`onabort` в fake) подтверждаю как приемлемые: reject всегда не-null, порядок на исход промиса не влияет. Скрытых находок не осталось; F-6/F-7 — осознанные границы карты.

## 5. Процессная оценка

- **Артефакты:** отчёт кодера `.runs/M2/reports/AUD-002a-fix2.md`, гейт `.runs/M2/artifacts/AUD-002a-fix2/browser-gate.json`, before-снапшот `.runs/M2/before/AUD-002a-fix2/index.html`, запись в `journal.jsonl`. JSON-вердикта кодера нет — как и у предыдущих fix-отчётов; для fix-карты это допустимо, но §3.3 ждёт `worker_<ID>.json`/`reviewer_<ID>.json`.
- **Порядок:** `AUDIT-001 CARD_CLOSED` → `fix2 coder` — корректно; зависимость «после AUDIT-001» соблюдена (before fix2 = снапшот одобренного AUDIT-001, `FD4DF2D9…`). Ревьюер fix2 не запускался/не завершён — аудит выполнен параллельно по указанию постановки, независимо; это допустимо только как промежуточный вердикт, не как основание закрытия.
- **Журнал:** метка coder-записи в будущем (TD-DEV-9) и атрибуция гейта (F-5) снижают доказательность; фактический порядок событий восстанавливается по mtime и содержимому артефактов и не противоречит работе.
- **Роль кодера:** гейт не запускал (зона оркестратора) — границу соблюл; TD/план/чужие отчёты не менял (mtime `PROBLEMS_REGISTER.md` 00:27:24 и плана 00:04:30 старше правки 00:30:31).
- **Итог процесса:** содержательная часть карты готова; для закрытия не хватает независимого `reviewer`-вердикта и корректной записи журнала о гейте.
