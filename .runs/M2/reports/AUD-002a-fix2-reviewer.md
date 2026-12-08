# AUD-002a-fix2 — review (целостный baseline импорта)

Карта: `M2-AUD-002a-fix2` (план `docs\superpowers\plans\2026-11-23-m2-plan.md:68-75`). Роль: `reviewer`. Дата: 2026-11-24. Код проекта не правился. Мутационная проверка выполнена на **копии** `www/js/idb.js` и `test/idb.test.js` в `C:\Temp\opencode\mut-a2fix2\` (репозиторий не изменялся). Браузерный гейт не перезапускался — использован готовый артефакт `.runs\M2\artifacts\AUD-002a-fix2\browser-gate.json`; `appHash` артефакта сверен с текущим файлом.

## 1. Вердикт

**APPROVE.**

`readSnapshot` реализован ровно по контракту (одна переданная readonly-транзакция, 4 синхронных `getAll`, резолв на `tx.oncomplete` из `request.result`, reject на `onerror`/`onabort` не-null `Error`, без `await`), `DB.getSnapshot` — один вызов с guard'ом и `readonly`, `importAll` переведён на снимок без `Promise.all` и без изменения потока. Диф `.runs\M2\before\AUD-002a-fix2\index.html` → текущий содержит ровно 3 хунка; посторонних правок нет. Тесты не тавтологичны: 4 мутации на копии (ранний резолв, `reject(tx.error)` без `Error`, удаление чтения `word_meta`, удаление `onabort`) роняют набор на 5 / 1 / 3 / 2 теста соответственно. Блокирующих замечаний нет; новые замечания N-1…N-4 — minor, N-5/N-6 — наблюдения.

## 2. Проверка контракта (пп. 1-7)

### 2.1 `readSnapshot(tx)` — `www/js/idb.js:23-38`

| Требование | Где | PASS/FAIL |
|---|---|---|
| одна readonly-транзакция (открывается вызывающим) | `index.html:279` — `db.transaction([...4 store], 'readonly')`; `idb.js:23` принимает `tx`, не открывает свою | PASS |
| 4 `getAll` синхронно, до установки обработчиков | `idb.js:25-28` — четыре последовательных `tx.objectStore(...).getAll()` в executor'е; `await` в теле нет (`grep` по функции пуст) | PASS |
| резолв на `tx.oncomplete` из `request.result` | `idb.js:29-34` — `resolve({notes: notesReq.result, ...})`; `promTx` тут не используется, поэтому нет риска «резолв на `onsuccess`» | PASS |
| reject на `onerror`/`onabort` не-null `Error` | `idb.js:35-36` — `tx.error \|\| new Error(...)`; тесты `:157-169` проверяют `instanceof Error` и текст, `:171-178` — проброс того же объекта | PASS |
| нет `await` внутри | тело `idb.js:24-37` синхронное; `readSnapshot` не `async` | PASS |

Согласованность снимка опирается на спеку IDB: все запросы одной транзакции видят одно состояние, `tx.oncomplete` наступает после выполнения всех запросов. Ошибка запроса без собственного `onerror` отменяет транзакцию → reject через `onerror`/`onabort` (заявлено в отчёте §1:L3-3; проверил отдельным пробником, п. 3.9). Синхронный `throw` из `tx.objectStore()` попадает в executor и реджектит промис исходной ошибкой — проверено пробником (`rejected with: NotFoundError: store missing`), но **тестом не закреплено** (N-2).

### 2.2 `DB.getSnapshot` — `www/index.html:277-281`

`if (!db) throw new Error('DB not initialized')` (`:278`) → `readonly` + 4 store в одном `db.transaction` (`:279`) → один вызов `readSnapshot(tx)` (`:280`). Возврат `async`-метода — промис; синхронный throw из `db.transaction` превращается в реджект, `importAll` его ловит своим `catch` (`:1438-1442`). PASS.

### 2.3 `importAll` — `www/index.html:1374-1466`

`:1417` `const snapshot = await DB.getSnapshot();`; `Promise.all` удалён; в `planImport` передаются `snapshot.notes/evidence/meta/logs` (`:1418-1424`) — форма первого аргумента прежняя (`{notes, evidence, meta, logs}`). Далее без изменений: `summary`/`confirm` (`:1432-1437`), `plan.logs.push(Audit.event(...))` (`:1444`), `DB.mergeAll` (`:1446`), `loadNotes/render/renderTab` (`:1453-1462`), `IMPORT result:error` через `logImportError` (`:1403-1413`). Порядок «parse → validate → errors-return → warnings-confirm → snapshot+plan → confirm → merge → render → toast» тот же, что в снапшоте ДО. PASS.

### 2.4 Тесты — `test/idb.test.js`

Хелпер `makeFakeSnapshotTx` — `:51-67`; 7 новых тестов — `:118,137,145,157,164,171,180` (итого 17 в файле, 10 прежних `promTx`/`applyMergePlan` не изменены по смыслу — состав совпадает с описанием в `AUD-002a-fix.md:19-21`). PASS.

Не-тавтологичность проверена мутациями на копии:

| Мутация (на копии `idb.js`) | `# fail` | Упавшие тесты |
|---|---|---|
| baseline (копия без правок) | 0 | — |
| M1: `resolve(...)` сразу в executor, `oncomplete` пустой | 5 | «берёт `request.result` на `oncomplete`», «все 4 `getAll` вызваны синхронно», `onabort`, `onerror`, «`tx.error` пробрасывается» |
| M2: `tx.onabort = () => reject(tx.error)` (регрессия исходного бага `null`) | 1 | «`tx.onabort` → reject с `Error`, а не `null`» |
| M3: не читать `word_meta` (`meta: []`) | 3 | «одна транзакция, 4 store», «4 `getAll` синхронно», «независимый снимок» |
| M4: удалить `tx.onabort` | 2 | «`onabort` → `Error`», «`tx.error` пробрасывается при abort» |

Каждый ключевой инвариант (резолв только на `oncomplete`, `Error` вместо `null`, все 4 store, обработчик `onabort`) имеет падающий тест. Единственное непокрытое утверждение — отклонение при синхронном `throw` из `objectStore` (N-2). PASS.

### 2.5 Проверки

См. п. 3. `npm test` 210/210, `test/idb.test.js` 17/17, `node --check` обоих файлов — exit 0, `appHash` совпадает. PASS.

### 2.6 Скоуп

`git diff --no-index ".runs\M2\before\AUD-002a-fix2\index.html" "www\index.html"` — ровно 3 хунка:

1. `:237` — добавлен `readSnapshot` в импорт из `./js/idb.js`;
2. `:277-281` — новый `DB.getSnapshot()`;
3. `:1415-1424` — `Promise.all` из 4 `getAll*` → `DB.getSnapshot()` и явные поля в `planImport`.

Других изменений в файле нет; сдвиг остальных строк — следствие вставки 5 строк метода. `Monitor`, `renderNote`, `renderTab`, `WordLearningService`, `resetToDefault`, `clearAll`, `planImport`, `mergeAll`, `exportAll`, `downloadJSON`, `showAuditTextarea` — в диффе отсутствуют. `www/js/idb.js`: `promTx` (`:5-14`) и `applyMergePlan` (`:48-66`) не изменены, добавлен только блок `:16-38`. PASS.

### 2.7 Гейт (артефакт, не перезапускался)

`browser-gate.json`: `stepCount 10`, `passCount 10`, `ok true`, `consoleErrors []`, `appHash sha256:75207c1c72da48d844200ee1997297eaa8a18fdf83773cf0d3139bb91688d72a` = SHA-256 текущего `www/index.html` (проверено `Get-FileHash`). Битый импорт: `notes 6→6`, `evidence 1→1`, `meta 1→1`, `logs 31→32` (`brokenErrorLogged: true`) — прирост лога на 1 = запись аудита `IMPORT result:error`, ожидаемо по контракту п. 7. Частичный импорт (`notes 6→7`, learning `+1 evidence`), пересчёт meta, идемпотентность (`afterLearning2` = `afterLearning1` по notes/evidence/meta) — PASS. Записи `IMPORT` в журнале (`mode: merge`, `source: ui`, `result: ok`, `counts.notesAdded`) присутствуют. PASS.

## 3. Проверки (команды и факты)

| # | Команда / проверка | Ожидание | Факт | PASS/FAIL |
|---|---|---|---|---|
| 1 | `node --test test/idb.test.js` | 17/17, fail 0 | `# tests 17`, `# pass 17`, `# fail 0`, `# skipped 0`, `duration_ms 172.75` | PASS |
| 2 | `npm test` (корень) | fail 0 | `# tests 210`, `# pass 210`, `# fail 0`, `# todo 0`, `duration_ms 1221.72` | PASS |
| 3 | `node --check www/js/idb.js` | exit 0 | exit 0 | PASS |
| 4 | Извлечение inline-модуля по маркерам `<script type="module">…</script>` → `C:\Temp\opencode\a2fix2-rev-inline.mjs`, `node --check` | exit 0 | 66 118 символов / 68 901 байт (UTF-8); exit 0 | PASS |
| 5 | `Get-FileHash -Algorithm SHA256 www\index.html` vs `appHash` гейта | совпадение | `75207c1c72da48d844200ee1997297eaa8a18fdf83773cf0d3139bb91688d72a` = `sha256:75207c1c…88d72a` | PASS |
| 6 | `git diff --no-index` `.runs\M2\before\AUD-002a-fix2\index.html` → `www\index.html` | только `idb.js`-импорт, `DB.getSnapshot`, `importAll` | 3 хунка (`:237`, `:277-281`, `:1415-1424`), других нет | PASS |
| 7 | Артефакт гейта (чтение, без перезапуска) | 10/10, консоль чистая, данные согласованы | 10 шагов `pass:true`, `consoleErrors:[]`, `ok:true`; битый импорт не меняет notes/evidence/meta, `logs +1` (аудит) | PASS |
| 8 | Мутации S1: M1 «ранний резолв» | набор падает | `# fail 5` | PASS |
| 9 | Мутации S2: M2 «`reject(tx.error)` на abort» | набор падает | `# fail 1` (`onabort`-тест) | PASS |
| 10 | Мутации S3: M3 «не читать `word_meta`» | набор падает | `# fail 3` | PASS |
| 11 | Мутации S4: M4 «удалить `onabort`» | набор падает | `# fail 2` | PASS |
| 12 | Пробник `readSnapshot`: `objectStore` бросает синхронно | промис реджектится, синхронного throw нет | `syncThrow=false`, `isPromise=true`, `rejected with: NotFoundError: store missing` | PASS (но тестом не закреплено — N-2) |
| 13 | Пробник: передана уже завершённая транзакция | поведение документировано | промис остаётся `pending` через 50 мс (L3-2 отчёта подтверждён) | PASS (наблюдение N-5) |
| 14 | Пробник: abort при установленном `tx.error` | проброс того же объекта | `rejected` тем же `Error` | PASS |
| 15 | `grep` по `test/` на `index.html\|readonly` | — | совпадений нет → `'readonly'` и список store не покрыты ни одним тестом (N-1) | N/A |
| 16 | База тестов 203 → 210 | +7 | 203 подтверждено `AUDIT-001-auditor.md:14,52`, `AUDIT-001-rereview.md:64`; 203+7 = 210 | PASS |
| 17 | Утверждения отчёта фикса | без ложных утверждений | номера строк (`idb.js:16-38`, `index.html:237/277-281/1415-1424`, `idb.test.js:51-65,116-198`) совпадают с кодом; «68 901 символ» — это размер файла в байтах, символов 66 118 (N-6); №58-64 наблюдений L3-1…L3-5 проверены и верны | PASS (с N-6) |
| 18 | Инспекция тела `readSnapshot` (`idb.js:23-38`) по пунктам контракта | 1 tx, 4 синхронных `getAll`, резолв на `oncomplete` из `request.result`, `Error` на `onerror`/`onabort`, нет `await` | всё на месте: `getAll` на `:25-28` до обработчиков; резолв `:29-34` из `req.result`; `:35`/`:36` — `tx.error` или `new Error(...)`; функция не `async`, `await` в теле нет | PASS |
| 19 | Инспекция `DB.getSnapshot` и `importAll` | guard, `readonly`, 4 store, один вызов; импорт на снимке без `Promise.all`, поток прежний | `index.html:277-281` — guard + `readonly` + 4 store + один `readSnapshot`; `:1417` снимок; `:1418-1424` явные поля; `Promise.all` удалён; summary/confirm/mergeAll/render/toast без изменений | PASS |

## 4. Новые замечания

### N-1 (minor, не блокирует) — пункт DoD «readonly» не покрыт тестом
- **Файл:строка:** `docs\superpowers\plans\2026-11-23-m2-plan.md:71` vs `test/idb.test.js` (нет обращений к `index.html`).
- **Проблема:** DoD карты требует fake-тест на «4 store, readonly, консистентность, count последним». Тесты покрывают имена store (`:127`), согласованность (`:137-155`), отказы (`:157-178`) и независимость (`:180-198`), но `'readonly'` живёт только в `www/index.html:279` и не проверяется ни одним тестом (`grep -r "index.html\|readonly" test/` — пусто). Пункт «count последним» к readonly-снимку неприменим — это остаток рекомендации R10 про `applyMergePlan` (`idb.js:61`), где `count` действительно последний. Код корректен; расхождение — между текстом DoD и фактическим покрытием (отчёт честно фиксирует это в L3-5).
- **Предложение:** в 002b, где снимок нужен и экспорту, вынести открытие транзакции в `www/js/idb.js` (`openSnapshotTx(db)` → `db.transaction([...], 'readonly')`) и тестировать fake-`db` с проверкой ровно 4 store и режима; до тех пор — запись в карте, что `readonly` подтверждён чтением кода + браузерным гейтом.
- **Falsification:** заменить в `www/index.html:279` `'readonly'` на `'readwrite'` → `node --test test/idb.test.js` остаётся зелёным (210/210), т.е. регрессия режима тестами не ловится.

### N-2 (minor, не блокирует) — реджект при синхронном `throw` из `objectStore` не закреплён тестом
- **Файл:строка:** `www\js\idb.js:25-28`; утверждение — `AUD-002a-fix2.md:13`.
- **Проблема:** отчёт заявляет, что синхронное исключение `tx.objectStore()` «попадает в executor промиса и реджектит промис исходной ошибкой». Поведение верное (проверено пробником), но держится только на семантике `new Promise`, а теста нет: перенос четырёх `getAll` за пределы executor'а сделал бы `readSnapshot` бросающим синхронно, и набор остался бы зелёным.
- **Предложение:** тест «`tx.objectStore` бросает → `assert.rejects(promise, err => err === thrown)`» (5 строк, fake-`tx` без `objectStore`).
- **Falsification:** вынести `const notesReq = tx.objectStore('notes').getAll();` перед `return new Promise(...)` → `node --test test/idb.test.js` зелёный, хотя контракт «всегда промис» нарушен.

### N-3 (minor, не блокирует) — generic-сообщение теряет имя ошибки запроса
- **Файл:строка:** `www\js\idb.js:35-36`.
- **Проблема:** у запросов нет своего `onerror`, поэтому при ошибке чтения reject идёт через `tx.onerror` с текстом `'Snapshot transaction failed'`, если `tx.error` в момент события ещё `null`. `importAll` печатает `safeError = err.message || err.name` (`index.html:1381`), т.е. в `training_log` (`details.message`) может попасть обезличенное сообщение без `DataError`/`QuotaExceededError` — диагностика на телефоне хуже. По спеке `transaction.error` в момент события ошибки выставлен, поэтому риск низкий; поведение не измерялось (браузер — зона оркестратора).
- **Предложение:** в 002b (общий снимок для экспорта) сохранять первую ошибку запроса в локальную переменную через `req.onerror` без `preventDefault()` и предпочитать её в сообщении; либо зафиксировать текущее поведение как принятое.
- **Falsification:** в браузере вызвать отказ одного `getAll` (например, удалить store при открытой транзакции) и прочитать `IMPORT result:error → details.message`; если там нет имени ошибки — диагностика потеряна.

### N-4 (minor, наблюдение вне карты) — окно между снимком и записью сохраняется
- **Файл:строка:** `www/index.html:1417` (снимок) → `:1437` (`confirm`) → `:1446` (`DB.mergeAll`).
- **Проблема:** карта убирает torn baseline на чтении, но план по-прежнему строится по снимку, затем пользователь подтверждает слияние, и только потом идёт отдельная `readwrite`-транзакция. Между снимком и записью (включая время на `confirm`) другая вкладка/устройство может записать — остаётся TOCTOU/lost update, ровно то, что F-2 называет второй половиной риска. Закрыть это одной транзакцией нельзя (план считается в JS и ждёт пользователя); это территория 002d (backup/replace) или 002c.
- **Предложение:** в 002d перед записью перепроверять счётчики против снимка (или писать backup + версию), в отчёте карты зафиксировать остаточное окно.
- **Falsification:** две вкладки: в первой открыть подтверждение импорта, во второй создать заметку, затем подтвердить — план первой собран без этой заметки.

### N-5 (наблюдение, контракт вызова) — `readSnapshot` требует свежей транзакции и затирает её обработчики
- **Файл:строка:** `www\js\idb.js:29-36`.
- **Проблема:** если передать уже завершённую транзакцию, `oncomplete` не наступит и промис останется `pending` навсегда — подтверждено пробником (`completed-tx-arg -> pending`). Кроме того, функция молча перезаписывает любые ранее установленные `tx.oncomplete/onerror/onabort`. Оба риска сейчас нулевые: единственный вызов (`index.html:280`) создаёт транзакцию непосредственно перед вызовом. Отчёт фиксирует первую половину (L3-2), вторая не упомянута.
- **Предложение:** одна строка в JSDoc: «`tx` должен быть только что созданной и не иметь своих обработчиков» — дёшево и снимает вопрос при переиспользовании в 002b.
- **Falsification:** создать fake-`tx` с уже установленным `oncomplete`, вызвать `readSnapshot`, затем вызвать `tx.oncomplete()` — прежний обработчик не выполнится.

### N-6 (trivial, документация) — «68 901 символ» в отчёте
- **Файл:строка:** `.runs\M2\reports\AUD-002a-fix2.md:53` (строка таблицы проверки 4).
- **Проблема:** извлечённый inline-модуль — 66 118 символов (UTF-16 code units) и 68 901 **байт** UTF-8. Число воспроизводится точно (размер файла на диске), но подписано как «символы».
- **Предложение:** писать «символы / байты», как в `AUD-002a-rereview.md:39`.
- **Falsification:** `(Get-Item a2fix2-rev-inline.mjs).Length` = 68901, `code.length` = 66118.

## 5. Техдолги (не регистрируются)

1. **N-1:** открытие снимка (`'readonly'` + список store) не тестируемо, пока живёт в inline-модуле; вынести `openSnapshotTx(db)` в `idb.js` при 002b.
2. **N-3:** потеря имени ошибки запроса в сообщении reject — запас диагностики для телефона.
3. **N-4:** TOCTOU между снимком и `mergeAll` (включая `confirm`) — 002d/002c.
4. `exportAll` (`www/index.html:1356-1372`) продолжает читать 4 store четырьмя отдельными транзакциями — torn baseline в экспорте до 002b (L3-1 отчёта; DoD 002b уже содержит `DB.getSnapshot()`).
5. Fake-тесты не эмулируют порядок «`tx.onerror` → `tx.onabort`» и реальный откат IndexedDB (L3-4); интеграционная проверка — на `fake-indexeddb`/браузере, если появится нужда.
6. `www/js/idb.js` и `test/idb.test.js` не имеют общего fake-билдера транзакций: `makeFakeDbTx` и `makeFakeSnapshotTx` дублируют `makeFakeReq`-обвязку; объединение — по мере роста 002b.

## 6. НАХОДКИ (09)

Находок уровней 1/2/3 нет. F-2 (MAJOR, torn baseline импорта) в границах карты закрыт: чтение четырёх store идёт одной readonly-транзакцией, план строится по согласованному снимку; остаточное окно «снимок → запись» вынесено в N-4 как наблюдение вне карты. Наблюдения уровня 3: N-1 (DoD «readonly» без теста), N-2 (незакреплённый реджект при синхронном `throw`), N-5 (требование свежей транзакции), N-6 (единицы измерения в отчёте). Отчёт кодера корректен по фактам, кроме N-6; его наблюдения L3-1…L3-5 подтверждены.
