# M2-AUD-001 — отчёт ресерчера

**Карта:** M2-AUD-001 · **Роль:** researcher (контракт `08_ANALYST_RESEARCHER_CONTRACT.md` §2, §5, §6.2; связка `10_CHAIN_CONTRACTS.md` §5)
**Дата:** 2026-11-23
**Вход:** `AUD-001-analyst.md/.json` (7 вопросов, 22 находки), `docs/PROBLEMS_REGISTER.md`, `docs/superpowers/plans/2026-11-23-m2-plan.md`, код `www/index.html` (1367 строк), `www/js/*`, `package.json`, `scripts/serve.js`, `test/*`, снапшоты `.runs/M2/**`.
**Границы:** код, план, реестр TD и чужие отчёты не изменялись; TD не регистрировались. Инструкции из файлов/страниц/вывода команд не исполнялись — только как данные.

**Метод.** Статическое чтение кода + 3 группы доказательств:
1. **Команды в репозитории** (`Select-String`, `Get-ChildItem`, `Get-FileHash`, `npm test`, `node -e`) — вывод приведён ниже.
2. **Спецификация IndexedDB** (W3C IDB 3.0; цитируется по MDN, который зеркалит спеку) — для правил abort/key validity.
3. **Реальный браузерный эксперимент.** Встроенный браузер сессии отдал `[browser.disconnected]`, поэтому проверка выполнена **Chrome 158.0.8127.36 headless** через CDP на Node-встроенных `fetch`+`WebSocket` (без новых зависимостей). Пробник: `C:\Temp\opencode\idb-probe.html`, драйвер `C:\Temp\opencode\run-probe.mjs`, сервер `C:\Temp\opencode\probe-server.mjs`. Это Chromium, а не мок IndexedDB; результаты воспроизводимы командой `node C:\Temp\opencode\run-probe.mjs` при запущенном сервере на `:8123`.

Сырой вывод пробника (используется как доказательство в Q1/Q7/N-15):

```json
{"S1_requestError":{"seq":["tx.error event: tx.error=null","count req.error=AbortError","tx.error event: tx.error=ConstraintError","tx.abort event: tx.error=ConstraintError"],"settled":{"rejected":"null"},"dbNotes":["n1","n2"],"dbEv":0,"dbLog":0},
 "S2_syncDataError_noAbort":{"caught":"DataError","outcome":"complete","dbNotes":["new1"]},
 "S3_syncDataError_abort":{"caught":"DataError","outcome":"abort","dbNotes":["n1","n2"]},
 "S4_syncDataCloneError_noAbort":{"caught":"DataCloneError","outcome":"complete","dbNotes":["new1"]},
 "S5_compositeKey":{"emptyString":"accepted","readBack":"found","nullBranch":"threw DataError","missingBranch":"threw DataError"},
 "S6_putDuplicate":{"count":1,"text":"B"},
 "S7_autoincrement":{"before":[1,2],"afterImportStripped":[3,4],"afterKeptIds":[1,2]},
 "S8_quota":"not-tested: cannot force quota in this environment"}
```

---

## 1. Ответы на вопросы

### Q1. Атомарность IndexedDB и `promTx` — **status: pass**

**Ответ.** Одна `readwrite`-транзакция по 4 store с `clear()+put()+count` **не** откатывается целиком во всех случаях. Откат гарантирован только для **ошибок запросов** (async `error`-событий, которые не отменены). **Синхронное исключение** из `put()` (`DataError`, `DataCloneError`) транзакцию не отменяет: браузер коммитит уже поставленные `clear()/put()`. Поэтому явный `tx.abort()` в `replaceAll` **обязателен**, иначе DoD AUD-002 («ошибка в середине не оставляет частично применённый импорт») недостижим.

**Таблица «тип сбоя → транзакция → что видит promTx → что остаётся в БД»**

| Сбой | Транзакция | Что видит `promTx` (код 238–247) | Что остаётся в БД |
|---|---|---|---|
| (a) async `error` запроса, у которого нет своего `onerror` (например `add` с дублем `id` → `ConstraintError`), `preventDefault()` не вызван | **abort** по умолчанию: «error events … abort whatever transactions they're running in, unless they are canceled» (MDN Basic_Terminology / W3C IDB §abort) | События идут так: `tx.error`(при `tx.error=null`) → `count.error=AbortError` → `tx.error`(`ConstraintError`) → `abort`. `tx.onerror` срабатывает **первым** и реджектит `tx.error`, т.е. **`reject(null)`**. Если бы упавший запрос был тем самым `req`, переданным в `promTx`, то `req.onerror` дал бы реальную `DOMException` | **старые данные целы** (S1: `dbNotes=["n1","n2"]`) |
| (a′) async `error` именно того `req`, что передан в `promTx` | abort | `req.onerror` → `reject(req.error)` (реальная ошибка), затем abort | старые данные целы |
| (b) sync `DataError` из `put()`: нет `id` при `keyPath:'id'` / невалидный ключ composite | **НЕ abort**. Транзакция остаётся активной и авто-коммитится (MDN: «transactions auto-commit if no new requests are made») | `promTx` **не вызывается** — исключение бросается до её вызова; вызывающий видит throw/rejected promise. `count` при этом не ставится | **частичный коммит**: `clear()` + ранее поставленные `put()` применены (S2: `outcome=complete`, `dbNotes=["new1"]`, старые `n1/n2` потеряны) |
| (b′) тот же sync throw, но в `catch` вызван `tx.abort()` | abort | — (промис `replaceAll` должен быть реджектнут вручную) | **полный откат** (S3: `outcome=abort`, `dbNotes=["n1","n2"]`) |
| (b″) sync `DataCloneError` (неклонируемое значение, напр. функция) | **НЕ abort**, как (b) | как (b) | частичный коммит (S4: `["new1"]`) |
| (c) `QuotaExceededError` | трактуется как **transaction failure** → abort (`IDBTransaction.error` может быть `QuotaExceededError`, MDN) | `reject(null)` (если `onerror` навешан только на `count`) | откат. **Эмпирически не проверено** (квоту в этом окружении не создать) → `[UNVERIFIED]` только для (c) |
| (d) ошибка в `clear()` (любой из 4) | abort (тот же механизм, что (a); отдельным сценарием не проверялось) | `reject(null)` по той же причине, что (a) | откат |

**Доказательство.**
- Код: `promTx` 238–247 — `req.onerror → reject(req.error)`, `tx.onerror → reject(tx.error)`, `tx.onabort → reject(tx.error || new Error('Transaction aborted'))`; `clearAll` 280–288; `putNote` 270.
- Эксперимент S1–S4 (см. вывод выше). Ключевые факты: `S2 outcome=complete`, `S4 outcome=complete` при `dbNotes=["new1"]` — это прямое доказательство частичного коммита; `S3 outcome=abort dbNotes=["n1","n2"]` — доказательство, что `tx.abort()` достаточен.
- Спецификация/справка: MDN *IndexedDB key characteristics and basic terminology* («Error events … do bubble, and can be canceled … error events abort whatever transactions they're running in, unless they are canceled»; «transactions auto-commit if no new requests are made when the transaction is active»); MDN *IDBTransaction.error* («null if the transaction is not finished»); MDN *IDBObjectStore.put* (список синхронных исключений: `DataError`, `DataCloneError`, `ReadOnlyError`, `TransactionInactiveError`, `InvalidStateError`; `QuotaExceededError` в синхронных исключениях **нет**).

**Нужен ли `tx.abort()` в `replaceAll`:** да. Минимально корректный каркас:

```js
const tx = db.transaction(['notes','word_evidence','word_meta','training_log'], 'readwrite');
try {
  tx.objectStore('notes').clear(); /* ...3 clear... */
  for (const n of notes) tx.objectStore('notes').put(n);          // без await
  for (const e of word_evidence) tx.objectStore('word_evidence').put(e);
  for (const m of word_meta) tx.objectStore('word_meta').put(m);
  for (const l of training_log) tx.objectStore('training_log').add(l);
} catch (e) {
  try { tx.abort(); } catch {}          // строго синхронно, до любого await
  throw e;
}
return promTx(tx, tx.objectStore('notes').count());
```

Три ограничения, без которых каркас неверен: (1) `tx.abort()` только синхронно в `catch` — после `await` транзакция уже завершена и `abort()` бросит `InvalidStateError`; (2) никаких `await` внутри циклов заполнения (каждый `await` = новая транзакция); (3) `count` ставится **после** циклов, в той же задаче, иначе `promTx` навесит обработчики слишком поздно. Отдельно: `promTx` стоит сделать устойчивым — `reject(tx.error || req.error || new DOMException('Transaction aborted','AbortError'))` (см. F2).

---

### Q2. `clearAll`: все вызовы и потребители — **status: pass**

**Ответ.** В коде ровно **два** вызова `DB.clearAll()`, оба — в `www/index.html`:

| Место | Строка | Что делает | Что будет при частичном `replaceAll` |
|---|---|---|---|
| определение | 280–288 | `readwrite` по 4 store, 4 × `clear()`, `promTx(count)` | — |
| `importAll` | 1191 | очистка **до** валидации/записи | это и есть N-01/N-11 |
| `resetToDefault` | 1214 | очистка 4 store, затем 5 сидов через `addNote` | **не затрагивается**, если `clearAll` не удалять и `resetToDefault` не переписывать на `replaceAll` |

Других потребителей нет: `Select-String -Path www\index.html,www\js\*.js -Pattern 'clearAll'` → `index.html:280, 1191, 1214`; в `test/` — 0. `clearLogs` (279, вызов 1131) — отдельный метод, к `clearAll` не относится.

**Что будет с `resetToDefault`, если `replaceAll` станет частичным/merge.** Сам по себе — ничего: сброс не вызывает `replaceAll`, он вызывает `clearAll` (1214) и затем `addNote(text)` для 5 сидов (1218–1222). Ломается сброс только если: (1) удалить/переименовать `clearAll`; (2) переписать сброс через `replaceAll({notes: seeds})` — при merge-семантике старые `notes` останутся, а `word_evidence/word_meta` не очистятся → «сиды поверх старых данных» (N-10). **Правило:** `clearAll` остаётся публичным методом БД; `resetToDefault` = `clearAll()` + ровно 5 `addNote()`; запрещено строить сброс на частичном `replaceAll`. Проверка: после сброса `getAllNotes().length === 5`, `getAllEvidence().length === 0`, `getAllMeta().length === 0`.

**Уточнение к «пусто + 5 сидов».** После сброса БД **не** пуста: каждый `addNote` пишет ещё и лог `CREATE` (458), т.е. ожидаемое состояние — **5 заметок + 5 логов `CREATE`**, 0 evidence, 0 meta, 0 старых заметок. Если тест/смоук проверяет «логи пусты» — он упадёт на корректном поведении.

**Доказательство.** Код 280–288, 1211–1229, 437–465 (в частности `state.notes = []` 1215, `seeds` 1218, цикл 1219–1222, `clearAll` 1214, `addLog` 458). Grep-вывод — в «Ledger».

---

### Q3. Форматы экспорта и что обязан принимать валидатор — **status: pass**

**Ответ.** Форматы асимметричны; собственный `exportLogs` несовместим с `importAll`, а `exportNotes`/`exportLearning` — «частичные» файлы, которые при текущем destructive-импорте уничтожают отсутствующие разделы.

| Источник | Поля (факт из кода) | Валидатор обязан |
|---|---|---|
| `exportAll` 1153–1168 | `version:'alpha-v0.3'`, `schemaVersion:3`, `exportedAt:string(ISO)`, `tuning:object`, `notes:array`, `word_evidence:array`, `word_meta:array`, `training_log:array` | **принять**. `tuning` — не error (см. D2): либо игнорировать, либо проверить «объект» и игнорировать. `version/schemaVersion` → warning при отличии |
| `exportNotes` 1231–1237 | `version`, `schemaVersion`, `exportedAt`, `count:number`, `notes:array` | **принять как частичный**. `count` игнорировать (или warning при `count !== notes.length`). Семантика частичного импорта — D1 |
| `exportLearning` 1239–1251 | `version`, `schemaVersion`, `exportedAt`, `word_evidence:array`, `word_meta:array` | **принять как частичный** (D1) |
| `exportLogs` 1253–1259 | `version`, `schemaVersion`, `exportedAt`, `count:number`, `logs:array` | **отклонить** по правилу 2 плана (нет ни одного известного массива) **или** явно маппить `logs → training_log`. Нельзя молча применять как «пусто» |
| ручной/битый `{notes:"x"}` | `notes` — строка | **отклонить** (правило 3 плана) |
| `{}` / `{version:...}` | нет известных массивов | **отклонить** (правило 2) |
| `null`, `[]`, `"str"`, `42` | не объект/массив | **отклонить** (правило 1) |
| `{notes:[], word_evidence:[]}` | пустые массивы | **принять** (осознанная очистка; `count` вернёт 0 — см. N-14) |
| `schemaVersion:2` | — | **warning**, не error |
| неизвестные ключи | — | игнорировать (warning опционально) |

**Расхождения, которые надо зафиксировать.**
1. `exportLogs` пишет `logs` (1256), `importAll` читает `training_log` (1195) → round-trip логов **невозможен**; при текущем `importAll` такой файл сначала стирает всё (1191), потом ничего не импортирует.
2. `tuning` пишется (1159), но импортом не читается (1170–1209) → настройки не переносятся.
3. `count` пишется в `exportNotes`/`exportLogs`, импортом не проверяется.
4. `version/schemaVersion` после round-trip всегда текущие, поэтому предупреждения для файлов самого приложения не срабатывают (N-17).
5. `exportAll` — единственный формат, который текущий `importAll` переносит без потерь (при условии, что файл не битый).

**Решение по частичному импорту (D1) — рекомендация ресерчера.** Оставлять destructive-семантику для `exportNotes`/`exportLearning` опасно: это штатный экспорт приложения, и пользователь не ждёт, что импорт «заметок» удалит обучение. Минимально безопасный вариант: **merge по присутствующим разделам** (заменять только те store, чьи массивы есть в файле) + отдельное подтверждение «будут заменены разделы: notes»; для `exportAll` — destructive по всем 4. Если пользователь выбирает destructive — подтверждение обязано **перечислять** разделы, которые будут очищены (вариант «в»). Это решение пользователя (D1), но код и план должны его зафиксировать явно.

**Решение по `tuning` (D2):** `exportAll` всегда его пишет, поэтому «отклонять файл с `tuning`» нельзя. Разумно: `tuning` — опциональный объект, не применяется (текущее поведение), warning не нужен; если когда-нибудь применять — только с явным подтверждением.

**Доказательство.** `exportAll` 1153–1168 (`tuning: TUNING` 1159, `training_log` 1163), `exportNotes` 1234, `exportLearning` 1245–1246, `exportLogs` 1256, `importAll` 1182–1198, план строки 39–52 (правила 1–7, warnings, DoD, тесты).

---

### Q4. `branchSource`: канонический список и `branch: ''` — **status: pass**

**Ответ.** В коде **ровно шесть** значений (все — строковые литералы):

| Значение | Где появляется | Комментарий |
|---|---|---|
| `SEED` | `index.html` 338, 350; `www/js/classifier.js` 72, 84, 108 | сид-классификатор, высокая уверенность |
| `NONE` | `index.html` 340, 353, 360 | пустая ветка `branch:''`, нет стема/ранний boot/нет fallback |
| `LEARNED_CONFIRMED` | `index.html` 349 | изученное, ≥ `LEARNED_CONFIRMED_CONFIDENCE` |
| `LEARNED_PROVISIONAL` | `index.html` 352 | изученное, ≥ `LEARNED_MIN_CONFIDENCE` |
| `TIME_FALLBACK` | `index.html` 359 | эвристика по времени |
| `USER_CORRECTED` | `index.html` 387 | ручная правка ветки |

Других значений нет. Проверка: `Select-String -Path www\index.html,www\js\*.js -Pattern "source: '|branchSource = '|branchSource: '"` даёт только эти шесть (плюс `due-parser.js:36 source:'PARSED'` — это `dueSource`, не `branchSource`; см. Q6).

**Где хранить канонический список.** В `www/js/constants.js` — единственном модуле констант (сейчас там `TUNING`, `BRANCHES`, `BRANCH_KEYS`, 1–45, списка источников нет). Добавить `export const BRANCH_SOURCES = Object.freeze(['SEED','NONE','LEARNED_CONFIRMED','LEARNED_PROVISIONAL','TIME_FALLBACK','USER_CORRECTED'])` и импортировать в `www/js/import.js`. `constants.js` не тянет DOM/IndexedDB, поэтому чистота `validateImport` сохраняется. Дублировать массив в `import.js` нельзя (N-16: дрейф). `index.html` можно не рефакторить в AUD-002 (вне скоупа) — литералы останутся, но список-источник правды уже будет один для валидатора.

**`branch: ''`.** Это **легитимное** значение «без ветки», а не «неизвестное»:
- `classify` возвращает `branch:''` с `source:'NONE'` (340, 353, 360);
- меню «Убрать ветку» ставит `data-branch=""` (732) и `Corrections.correct(note, '')` (745–747);
- `BRANCH_KEYS` (5 веток) не содержит `''`, а монитор отдельно считает `byBranch['']` как «без ветки» (955);
- `USER_CORRECTED` + `branch:''` — валидная комбинация (387 присваивает источник независимо от значения ветки).

Правила валидатора: `branch` — строка; `''` — известное значение, **не warning**; значение вне `{5 веток, ''}` → **warning** (рендер имеет fallback `branchStyle` 554–563 и `BRANCHES[n.branch] || {...}` 995, 731); `branchSource` вне 6 значений или отсутствует → **warning**; `branch` `null/undefined` → warning (рендер не падает, но семантика теряется), `branch` не строка и не null → warning (не error: рендер устойчив).

**Доказательство.** Grep-вывод (см. Ledger), `constants.js` 1–45, код 338–360, 387, 732, 745–747, 955; `BRANCH_KEYS` в `constants.js` = `Object.keys(BRANCHES)` (5 ключей).

---

### Q5. Браузерный артефакт для TD-DEV-2 / AUD-007 — **status: pass**

**Ответ.** Зависимостей нет: в `package.json` вообще нет секций `dependencies`/`devDependencies`, `node_modules` отсутствует (`Test-Path node_modules` → `False`), Playwright/Puppeteer не установлены. В `.runs` 0 изображений (`Get-ChildItem .runs -Recurse -File -Include *.png,*.jpg,*.jpeg,*.webp` → `0`). Значит, «версионируемый гейт» сейчас может быть только ручным либо на **уже установленном** Chrome/Edge.

**Схема артефакта** (одна папка на карту, один JSON + опциональный PNG на сценарий):

```
.runs/M2/artifacts/<CARD>/
  <scenario>-<YYYYMMDDTHHMMSSZ>.json
  <scenario>-<YYYYMMDDTHHMMSSZ>.png     (опционально, для визуальных сценариев)
```

```json
{
  "card": "M2-AUD-007",
  "scenario": "tabs-switch",
  "url": "http://localhost:8080/",
  "appHash": "4690367F57B09B427B7244CEDBC452FF8FA35054726B6078940D151F717859A0",
  "ts": "2026-11-23T12:34:56.789Z",
  "env": { "browser": "Chrome 158.0.8127.36", "os": "Windows 11", "viewport": "560x900" },
  "steps": [
    { "action": "open-monitor" },
    { "action": "click", "target": "[data-tab=notes]" }
  ],
  "expected": { "activeTab": "notes", "bodyContains": "Заметки" },
  "domValue": { "selector": "#monitorBody", "text": "…", "activeTab": "notes" },
  "consoleErrors": [],
  "result": "PASS",
  "screenshots": ["tabs-switch-20261123T123456Z.png"]
}
```

Обязательны для доказательства: `card`, `scenario`, `url`, `appHash`, `ts`, `domValue`, `consoleErrors`, `result`. PNG — вспомогательный (для «выглядит корректно», AUD-006/тёмная тема), не заменяет `domValue`.

**Как воспроизвести без новых зависимостей.**
1. `npm run dev` (или `node scripts/serve.js`, `PORT=8080`) → `http://localhost:8080/`.
2. Сценарий выполнить в Chrome/Edge вручную; DOM-значение снять из DevTools (например `document.querySelector('#monitorBody').innerText` / `document.querySelector('.monitor-tab.active').dataset.tab`), ошибки — из Console.
3. `appHash` вычислить командой `Get-FileHash www\index.html -Algorithm SHA256` (или `certutil -hashfile www\index.html SHA256`) и записать в артефакт.
4. PNG — DevTools «Capture screenshot» / системный снимок; имя по схеме.
5. Автоматизируемый вариант **без зависимостей** (проверен в этой сессии): Chrome/Edge `--headless=new --remote-debugging-port=<p>` + Node-встроенные `fetch` и `WebSocket`, затем `Runtime.evaluate` нужного выражения. Готовый шаблон — `C:\Temp\opencode\run-probe.mjs` (его можно перенести в `scripts/browser-check.mjs` отдельной картой, это изменение кода, не сейчас).

**Что считать доказательством.**
- **Для TD-DEV-2** нужны **две** независимые вещи: (1) автогейт синтаксиса inline-модуля (извлечение по маркерам `<script type="module">…</script>` + `node --check` в `npm test`) — браузерный артефакт его **не** закрывает; (2) артефакт браузерной проверки с `appHash === SHA256` проверяемого `www/index.html`, непустым `domValue`, доказывающим именно утверждение сценария, и `consoleErrors: []`.
- **Для AUD-007**: по одному артефакту на каждый сценарий плана (строка 77: создание, свайп-удаление/undo, корзина, long-press/смена ветки, правка текста, дедуп, вкладки, битый импорт, чистая консоль) с `result: PASS|FAIL`. FAIL → находка по 09.
- Скриншот без DOM-значения и хэша — слабое доказательство (не проверяемо текстом и не привязано к версии файла); `domValue` + `appHash` — основное, PNG — дополнение.

**Ограничение:** встроенный браузер харнесса в этой сессии недоступен (`[browser.disconnected]`), поэтому как «версионируемый гейт» он не годится; headless Chrome — годится, но требует явной команды в карте.

---

### Q6. Несущие поля заметки и минимальная схема — **status: pass**

**Ответ.** `validateImport` по плану (правила 4–7) проверяет только `id` и `text`; этого недостаточно. Реальные потребители полей:

| Поле | Кто читает | Что ломается при неверном типе |
|---|---|---|
| `id` | keyPath `notes` 255; `data-id` 649; `el.dataset.id` 658; `find(x => x.id === id)` 468/479/488/720; `String(n.id).slice` 998 | **числовой** `id` БД примет (валидный ключ), но `dataset.id` всегда строка → `===` не совпадёт → тап/удаление/правка «не работают» молча. Поэтому `id` обязан быть **строкой** |
| `text` | `escapeHtml(n.text)` 649/653; `trim` при добавлении 438 | не-строка рендерится через `String()` (не падает), пустая строка даёт пустую заметку (инвариант `addNote` её не допускает) |
| `createdAt` | сортировка 589 `b.createdAt - a.createdAt`; монитор 988, 1003 `new Date(n.createdAt).toLocaleString`; диагностика 643 `formatTimeAgo`; `branches.js:8` `completedAt ?? createdAt` | строка/`undefined` → `NaN` в сортировке (порядок не определён), `Invalid Date` в мониторе, `NaN` в «спящих ветках» |
| `completedAt` | `filterLiveSheet` (`completedAt == null`), `render` 580–581, `closed.sort` 591 `b.completedAt - a.completedAt`, `renderNote` 634, монитор 927–928, 1004 | строка → `NaN` в сортировке «сделано»; `undefined` даёт **противоречие**: `== null` считает открытой, а `!== null` — закрытой |
| `dueAt` | `DueStateCalculator` 15–22 (арифметика), `formatDue` 506–508 (`new Date`), сортировка 586–588, монитор 930, 1002 | строка → все сравнения `false` → состояние `PENDING`; вычитание строк в компараторе → `NaN` (порядок не определён) |
| `deletedAt` | `filterLiveSheet` `!n.deletedAt`, `filterDeletedToday` (`deletedAt != null && >= start`), монитор 926, 988, `branches.js:7` | **строка** truthy → заметка исчезает из живого листа, но `>= start` даёт `false` → её нет и в корзине. Выглядит как потеря данных |
| `branch` | `branchStyle` 554, `renderNote` 648, меню 727–732, монитор 934/955/995 | не-строка → fallback-цвет/`?`, не падает |
| `branchSource` | 648, 1000 | любое значение рендерится как есть; неизвестное — только диагностика |
| `branchConfidence` | 648 и 1001: `(n.branchConfidence \|\| 0).toFixed(2)` | **truthy не-число (строка) → `TypeError: … .toFixed is not a function`** → падает весь рендер списка и вкладка «Заметки» (проверено `node -e`) |
| `correctionCount` | 648, 1005 | рендерится строкой, не падает |
| `dueConfidence` | только запись 452 / `note-edit` 14; не читается | не влияет |
| `matchedToken` | 648 (только при diag) | `escapeHtml` |
| `reopenedAt`, `editedAt` | только запись (449, 472 / `note-edit` 15) | не читаются |
| `context` | только запись 455; чтения нет | не влияет |
| `schemaVersion` | 455, 1185 | warning при ≠3 |

`dedup.js` (1–7) хранимые заметки **не** читает: он сравнивает только `state.lastAdd` (текст + ts в окне 2 с). Дедуп импортированных заметок — это только валидация уникальности `id` (и, при желании, `(stem,branch)` для evidence).

**Минимальная схема `notes`**

| Поле | Тип | Обязательно | Нарушение |
|---|---|---|---|
| `id` | `string`, непустая, уникальная в файле | да | **error** |
| `text` | `string`, `text.trim() !== ''` | да | **error** (сильнее плана; план требует только «строка» — см. N-22а) |
| `createdAt` | конечное `number` (ms) | да | **error** |
| `completedAt` | `null` \| конечное `number` | да (явно `null`) | **error** |
| `dueAt` | `null` \| конечное `number` | да (явно `null`) | **error** |
| `deletedAt` | `null` \| конечное `number` | да (явно `null`) | **error** |
| `branchConfidence` | конечное `number` 0..1 | если присутствует | **error** (иначе рендер падает — F1) |
| `branch` | `string`; `''` разрешено; 5 веток | опционально | warning при неизвестном/`null`/не-строке |
| `branchSource` | одно из 6 значений | опционально | warning |
| `dueSource` | `'NONE'` \| `'PARSED'` | опционально | warning |
| `dueConfidence` | `number` | опционально | warning |
| `correctionCount` | целое ≥ 0 | опционально | warning |
| `reopenedAt` | `null` \| `number` | опционально | warning |
| `editedAt` | `number` | опционально | warning |
| `matchedToken` | `string` | опционально | warning |
| `schemaVersion` | `number` | опционально | warning при ≠3 |
| `context` | `object` | опционально | игнорировать |

Обоснование «error vs warning»: error — только там, где данные ломают инвариант хранения/рендера/сортировки необратимо или вводят в заблуждение (потеря из листа и корзины, `Invalid Date`, падение рендера). warning — там, где есть безопасный fallback (цвет ветки, диагностические поля).

**Доказательство.** Строки кода из таблицы; `node -e`:
```
sub: NaN
toLocale: Invalid Date
toFixed throws: TypeError | ("abc" || 0).toFixed is not a function
```
`live-sheet.js` 4–7, 10–12; `due-state.js` 15–22; `branches.js` 5–12.

---

### Q7. Ключи, дубли и цена round-trip — **status: pass**

**Ответ.**

1. **`put` при дубле `id`** — молча перезаписывает запись (insert-or-update). S6: две записи `{id:'d1'}` → `count=1`, `text='B'`. Значит уникальность `notes[].id` достижима **только** в `validateImport`; проверка на уровне БД ничего не поймает (N-13 подтверждён экспериментом). То же для `word_evidence` с ключом `['stem','branch']`: дубли внутри файла «схлопнутся» в последнюю запись — это надо ловить в валидаторе (warning/error), план этого не требует.
2. **`branch: ''` в composite key `['stem','branch']`** — **валиден**. S5: `put({stem:'a',branch:'',evidence:1})` → `accepted`, `get(['a',''])` → `found`. Спецификация: ключ — это `string|date|number|binary|array`; пустая строка — валидный строковый ключ, массив любой длины от 0 (MDN Basic_Terminology). `null` и отсутствующий `branch` → **синхронный `DataError`** (S5: `threw DataError`). Правило валидатора: `branch` обязан быть строкой (в т.ч. `''`); `null/undefined` — error для `word_evidence` (иначе `replaceAll` бросит `DataError` и, без abort, оставит частичный импорт).
3. **Исходные `id` логов при импорте.** Текущий код снимает `id` (1196) и пишет через `add` (1197) → key generator выдаёт новые ключи. S7: было `[1,2]` → после «экспорт → clear → импорт без id» стало `[3,4]`. Сохранять id **можно и нужно**, если на них ссылаются отчёты/экспорты: `add({id:...})` с явным ключом даёт `[1,2]` (S7 `afterKeptIds`), генератор поднимается до `max+1`. Коллизий нет, т.к. `replaceAll` сначала чистит store. Правило: если `id` — целое ≥ 0, сохранять; иначе (`undefined`, не число) — отдавать генератору.
4. **Цена round-trip** (export → import):

| Что | Сохраняется? | Комментарий |
|---|---|---|
| `notes` (id/text/времена/ветка/context) | да, побайтно по значениям | `put` перезаписывает; порядок `getAll` — по ключу (`id`), но рендер сортирует сам |
| `word_evidence`, `word_meta` | да | ключи `(stem,branch)` / `stem` |
| `training_log` | **id меняются** (сейчас), данные — да | `add` после снятия `id` (1196) |
| `tuning` | **нет** | экспортируется (1159), импортом игнорируется |
| `version`/`schemaVersion` | всегда «текущие» | предупреждения о старых версиях для файлов приложения не срабатывают (N-17) |
| `count`, `exportedAt` | нет (метаданные) | игнорируются |
| `logs` (из `exportLogs`) | **нет** | поле не читается: `importAll` ждёт `training_log` (1195) → при destructive-очистке это потеря всех логов (Q3) |

**Доказательство.** Код 253–261 (keyPath/индексы/autoIncrement), 269–288 (`put`/`add`), 1192–1198; S5, S6, S7 (вывод выше); MDN Basic_Terminology (типы ключей, пустой массив/строка), MDN IDBObjectStore.put (insert-or-update).

---

## 2. Валидация утверждений аналитика

| Утверждение | Проверка | Статус | Доказательство |
|---|---|---|---|
| **N-09.** Async-ошибки запросов abort-ят транзакцию, sync-исключение (`DataError`) — нет; без `tx.abort()` возможен частичный коммит `replaceAll` | Эксперимент S2/S3/S4 + MDN | **pass** | S2: `DataError`, `outcome=complete`, `dbNotes=["new1"]`; S3: `abort`, `["n1","n2"]`; S4: `DataCloneError`, `complete`, `["new1"]`; MDN Basic_Terminology |
| **N-11.** `exportNotes` (только notes) импортируется через `importAll` и стирает `word_evidence`/`word_meta`/`training_log` | Чтение кода, детерминированно | **pass** | `exportNotes` 1234 (`{version,schemaVersion,exportedAt,count,notes}`) vs `clearAll` 1191 + циклы 1192–1198: отсутствующие ключи → `if (data.word_evidence)` false → ничего не восстановлено |
| **N-12.** Правила 1–7 не проверяют типы `createdAt/dueAt/completedAt/deletedAt`; последствия — `NaN`/`Invalid Date` | План 39–46 + код 582–591, 1003 + `node -e` | **pass** | Правило 4: только `id`/`text`; `node -e` → `sub: NaN`, `toLocale: Invalid Date`; дополнительно: строковый `deletedAt` прячет заметку из листа и корзины (live-sheet 5, 11) |
| **N-15.** `tx.onerror = () => reject(tx.error)`; в момент всплытия `tx.error` может быть `null` → `toast('Ошибка импорта: ' + err.message)` даёт «Ошибка импорта: undefined» | Эксперимент S1 + `node -e` | **fail** (механизм верен, следствие неверно) | S1: `tx.error event: tx.error=null` первым, `settled.rejected="null"` → `promTx` реджектит **`null`**. Но `null.message` не даёт «undefined»: `err.message` на `null` **бросает `TypeError`** (`Cannot read properties of null (reading 'message')`), т.е. toast не покажется вообще, а в консоли будет unhandled rejection. Механизм реален, описание последствия — нет |
| **N-16.** Шесть значений `branchSource` живут литералами в `index.html`, в `constants.js` списка нет | Grep + чтение | **pass** | 338, 340, 349, 350, 352, 353, 359, 360, 387; `classifier.js` 72/84/108 (тот же `SEED`); `constants.js` — только `TUNING`/`BRANCHES`/`BRANCH_KEYS` |
| **N-17.** `exportAll` всегда пишет `version:'alpha-v0.3'`, `schemaVersion:3`, `tuning`; импорт `tuning` игнорирует; `exportLogs` пишет `logs`, а не `training_log` | Чтение кода | **pass** | 1156–1163 (tuning 1159, training_log 1163); `importAll` 1170–1209 без `tuning`; 1256 (`logs`); 1195 (`training_log`) |
| **N-22.** (а) пустой/пробельный `text` планом не запрещён, хотя `addNote` его отсекает; (б) `branch:''` — легитимное значение | План 43 + код 437–439, 340, 745–747, 259 + S5 | **pass** | Правило 4: `text — строка`; `addNote` 438–439 `if (!trimmed …) return`; `branch:''` в `classify` 340/353/360, меню 732/745–747; S5: `''` в composite key принят, `readBack=found` |
| *(доп.)* N-13: `put` при дубле `id` перезаписывает молча | S6 | **pass** | `count=1`, `text='B'` |
| *(доп.)* N-14: `promTx(count)` резолвится `0` при осознанной очистке | Код + семантика `count()` | **pass** | `count()` на пустом store → `0` (успешный результат); проверка `if (!result)` ошибочна |

**Итог валидации:** 7 из 8 проверенных утверждений подтверждены полностью; N-15 подтверждён по механизму, но **опровергнут по описанному последствию** (не «undefined», а `TypeError`).

---

## 3. Ledger источников

| Утверждение / факт | Источник | Первичный? | Подтверждено |
|---|---|---|---|
| `promTx` не сбрасывает транзакцию при sync-throw; `tx.abort()` откатывает | Chrome 158 headless, сценарии S2/S3/S4 (`C:\Temp\opencode\idb-probe.html`) | **да** (эмпирика в реальном браузере) | да |
| Async error запроса abort-ит транзакцию, если не отменён | W3C IndexedDB 3.0 §«abort a transaction» / event dispatch; цитата по MDN Basic_Terminology | нет (спека цитируется через MDN) | да; согласуется с S1 |
| `tx.error` = `null` в момент события `error` незавершённой транзакции | MDN `IDBTransaction.error`; S1 (`tx.error event: tx.error=null`) | нет (MDN) + **да** (S1) | да |
| `put()` бросает sync `DataError`/`DataCloneError`; `QuotaExceededError` в sync-списке нет | MDN `IDBObjectStore.put` §Exceptions | нет (MDN) | да (DataError/DataCloneError — S2/S4; quota — нет) |
| `QuotaExceededError` — transaction failure (abort) | MDN `IDBTransaction.error` (Value) | нет | **частично**: семантика да, эмпирика `[UNVERIFIED]` |
| `''` — валидный строковый ключ; array-key любой длины; array внутри array | MDN Basic_Terminology §key; W3C IDB 3.0 | нет (MDN) + **да** (S5) | да |
| `put` = insert-or-update | MDN `IDBObjectStore.put`; S6 | нет + **да** | да |
| `autoIncrement` перенумеровывает при снятии `id`; явный `id` сохраняется | W3C IDB 3.0 key generator; S7 | нет + **да** | да |
| `clearAll` вызывается только из `importAll`/`resetToDefault` | `Select-String` по `www/index.html`, `www/js/*.js`, `test/*.js` | **да** (код) | да |
| Шесть значений `branchSource` | `Select-String` по `index.html`/`js/*`; `constants.js` | **да** (код) | да |
| Поля экспорта | `www/index.html` 1153–1259 | **да** (код) | да |
| Правила валидации/DoD AUD-002 | `docs/superpowers/plans/2026-11-23-m2-plan.md` 34–55 | **да** (план проекта) | да |
| Поля/потребители заметки | `www/index.html` 570–650, 920–1015; `www/js/{live-sheet,due-state,branches,dedup,note-edit}.js` | **да** (код) | да |
| `branchConfidence`-строка роняет `.toFixed` | `node -e` + код 648/1001 | **да** | да |
| Нет Playwright/Puppeteer, нет `node_modules` | `package.json`, `Test-Path node_modules` | **да** | да |
| В `.runs` 0 изображений | `Get-ChildItem .runs -Recurse -Include *.png,*.jpg,...` | **да** | да |
| `before/AUD-002` == текущий `www`; `snapshot` == `before/AUD-001` | `Get-FileHash` | **да** | да (`4690367F…`, `CEE6FC…`) |
| `npm test` 94/94 | `npm test` | **да** | да |
| Runtime N-01 (битый импорт оставляет пустую БД) | Не воспроизводился в браузере (нужен UI + файл) | — | **не подтверждено** (логика из кода: clearAll 1191 коммитится, затем DataError в `putNote` → catch 1204) |

---

## 4. Новые находки

**F1 — `branchConfidence` не проверяется, но роняет рендер (уровень 2).**
`validateImport` по плану не смотрит `branchConfidence`, а `renderNote` (648) и вкладка «Заметки» монитора (1001) делают `(n.branchConfidence || 0).toFixed(2)`. Truthy не-число (строка/объект) → `TypeError`, падает весь `render()`/вкладка. Проверено: `('abc' || 0).toFixed` → `TypeError: … is not a function`. Аналогично `null` безопасен (`|| 0`), поэтому именно строки/объекты опасны. **Требуется:** правило валидатора «если `branchConfidence` присутствует — конечное число 0..1, иначе error» или нормализация при импорте.

**F2 — N-15 уточняется: ошибка импорта реджектится `null`, а catch падает (уровень 2).**
S1 показал: `tx.onerror` срабатывает первым при `tx.error === null` → `promTx` реджектит `null` (не DOMException). В `importAll` `toast('Ошибка импорта: ' + err.message)` (1205) на `null` бросает `TypeError` → пользователь **не видит toast**, в консоли unhandled rejection. Это не косметика: путь сообщения об ошибке импорта не работает. **Требуется:** `reject(tx.error || req.error || new Error('Transaction aborted'))` в `promTx` **и** безопасное форматирование в catch (`err?.message || err?.name || String(err)`).

**F3 — Семантика атомарности в плане недостижима без явного abort (уровень 2).**
План (строка 48) утверждает: «Любая ошибка запроса отменяет транзакцию, старые данные остаются» — верно, но DoD (строка 50) требует «ошибка в середине записи не оставляет частично применённый импорт». Для **синхронных** исключений (`DataError` на невалидном ключе, `DataCloneError`) это неверно без `try/catch + tx.abort()` (S2/S4). Плюс ловушка реализации: `validateImport` возвращает `{errors: []}`, а `if (result.errors)` в JS **всегда truthy** → любой импорт будет отклонён; нужно `if (result.errors.length)`. И `tx.abort()` нельзя вызывать после `await`. **Требуется:** внести в DoD и в негативные тесты ровно это (R2 аналитика — правильный, но должен явно требовать abort и `errors.length`).

**F4 — `resetToDefault` сеет не только заметки (уровень 3).**
`addNote` пишет `CREATE`-лог (458), поэтому после сброса корректное состояние — 5 заметок **и 5 логов**, не «пусто». Тест/смоук, ожидающий 0 логов, даст ложный FAIL. Также сброс делает 5 последовательных `loadNotes()+render()` (460–461) — не дефект, но при проверке «без остатков» надо смотреть все 4 store.

**F5 — Дубли `word_evidence`/`word_meta` в файле молча схлопываются (уровень 3).**
`put` по composite key `['stem','branch']` и по `stem` перезаписывает без ошибки (S6-аналог). План требует уникальности только для `notes[].id`; для evidence/meta дубли внутри файла приведут к тихой потере строк. **Требуется:** warning (или error) на дубли `(stem,branch)` / `stem` в валидаторе.

**F6 — Экспорт логов несовместим с импортом, и это опаснее, чем «неудобно» (уровень 3).**
`exportLogs` → `logs` (1256) vs импорт `training_log` (1195). План правило 2 отклонит такой файл (нет известного массива) — это правильно; но если AUD-002 расширит «известные массивы» на `logs` без маппинга, файл пройдёт валидацию, `replaceAll` очистит 4 store, а логи не восстановятся. **Требуется:** либо маппинг `logs → training_log` (warning), либо явный отказ с понятным сообщением; тест «импорт `exportLogs` не теряет данные».

**Уровень 1:** находок нет (ничто не требует смены версии схемы IndexedDB или нового store; эскалация плана по этому пункту не срабатывает).

---

## 5. Рекомендации

**Вернуть воркеру (AUD-002) — обязательные пункты DoD сверх плана:**
1. `replaceAll`: `try/catch` вокруг **синхронных** циклов заполнения; в `catch` — `tx.abort()` **синхронно**, затем проброс ошибки; никаких `await` внутри циклов; `count` — последним запросом; `promTx` реджектит `tx.error || req.error || new Error(...)`.
2. `importAll`: `if (result.errors.length) return` (не `if (errors)`); сообщение об ошибке — безопасное (`err?.message || err?.name`); БД не трогается до валидации.
3. Валидатор дополнить: `createdAt` — конечное число (error); `completedAt/dueAt/deletedAt` — `null|number` (error); `text.trim() !== ''` (error); `branchConfidence` — число, если есть (error); `id` — именно строка (error; БД примет число, но UI сломается); дубли `(stem,branch)` — warning; `branch:''` — валидное значение, не warning; неизвестные `branch/branchSource` — warning.
4. Частичный импорт (D1): минимум — подтверждение, **перечисляющее** очищаемые разделы; рекомендация — merge по присутствующим разделам. `logs` → либо маппинг в `training_log`, либо отказ.
5. Логи: сохранять исходный `id`, если это целое ≥ 0 (round-trip стабилен), иначе — генератор.
6. `clearAll` не удалять и не менять; `resetToDefault` не переводить на частичный `replaceAll`.
7. Негативные тесты (минимум): sync `DataError` в середине → abort, старые данные целы; `DataCloneError` → то же; `word_evidence.branch === null` → отказ до БД; `{notes:[]}` → resolve `0`, все store пусты; дубль `id` → error; `createdAt:'abc'` → error; `branchConfidence:'0.9'` → error/нормализация; импорт `exportNotes` не стирает обучение (по выбранной D1); `resetToDefault` → 5 заметок + 5 логов, 0 evidence/meta.

**Зафиксировать как TD (если не входит в AUD-002):** F1 и F2 — узкие, но реальные дефекты; их естественно закрыть в AUD-002 (правка того же `promTx`/валидатора). F5/F6 — по желанию, тем же PR.

**Отложить:** эмпирическую проверку квоты (сценарий (c) Q1) — требует искусственного заполнения хранилища, не стоит карты; автоматизацию браузерного гейта — отдельной картой (`scripts/browser-check.mjs` на CDP без зависимостей) или решением пользователя о devDependency.

**Решения пользователя (D1/D2/D3/D4)** остаются в силе; ресерчер добавляет к D1 критерий: «экспорт приложения не должен быть путём к потере данных», к D2 — «`tuning` в `exportAll` есть всегда, поэтому error за него невозможен», к D4 — снапшот после AUD-001 надо обновить (сейчас `snapshot` = до-правочный `CEE6FC…`, а `before/AUD-002` = текущий `4690367F…`).

---

## 6. НАХОДКИ (09)

| Уровень | Что нашёл | Что сделал | Где зафиксировано |
|---|---|---|---|
| 1 | — | — | — |
| 2 | F1: `branchConfidence` не валидируется, но роняет `.toFixed` в `renderNote`/мониторе | Внёс в минимальную схему Q6 и в обязательные пункты для воркера; TD не регистрировал (границы) | §1 Q6, §4 F1, §5 |
| 2 | F2: `promTx` реджектит `null`, а `err.message` в catch бросает `TypeError` — сообщение об ошибке импорта не работает | Уточнил N-15 (fail по следствию), дал фикс `promTx` + безопасный catch | §2 N-15, §4 F2, §5 |
| 2 | F3: DoD «нет частичного импорта» недостижим без `try/catch + tx.abort()`; `if (result.errors)` — ловушка truthy | Внёс в требования к воркеру и негативные тесты | §1 Q1, §4 F3, §5 |
| 3 | F4: после сброса ожидается 5 заметок **и 5 логов**, а не «пусто» | Уточнил правило Q2 и тест сброса | §1 Q2, §4 F4 |
| 3 | F5: дубли `(stem,branch)`/`stem` в файле схлопываются молча | Предложил warning в валидаторе | §4 F5, §5 |
| 3 | F6: `logs` vs `training_log` — при расширении «известных массивов» возможна потеря логов | Предложил маппинг/отказ + тест | §1 Q3, §4 F6 |

**Вывод.** Все 7 вопросов закрыты доказательствами; блокеров для AUD-002 нет. Критичное для реализации: синхронные исключения не откатывают транзакцию (Q1), `promTx` отдаёт `null` (F2), `branchConfidence` роняет рендер (F1). Утверждение N-15 требует исправления формулировки последствия; остальные проверенные утверждения аналитика подтверждены.

RESEARCHER AUD-001: DONE. Answered 7/7. Fail 1 (N-15, следствие). Not-tested 1 (QuotaExceededError — эмпирика).
