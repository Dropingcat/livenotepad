# AUDIT-001 — reviewer

Карта: `M2-AUDIT-001` — аудит действий и ошибок + выгрузка.
Дата: 2026-11-24. Роль: `reviewer`. Код проекта не правился; браузерный гейт не перезапускался. Проверка — по текущим файлам, снапшоту ДО и артефакту гейта.

## 1. Вердикт

**APPROVE.**

DoD карты выполнен: `APP_START` после `DB.init` с мета и counts; действия идут через `Audit.log`; window/promise/DB/render/import/export дают `ERROR`; «Скачать аудит» и «Копировать» с тремя уровнями fallback; fallback-очередь и `flush()` реализованы; текст ≤100; скоуп соблюдён. `npm test` 194/194, `test/audit.test.js` 23/23, `appHash` артефакта совпадает с текущим `www/index.html`, `consoleErrors: []`.

Блокирующих замечаний нет. Найдено 12 неблокирующих замечаний уровня 3 (все — устойчивость/удобство разбора, не нарушение DoD). Два из них (`R-1`, `R-6`) рекомендуется учесть до телефонного теста в 002b/002d, но карту они не блокируют.

## 2. DoD карты

| # | Требование | Факт | PASS/FAIL |
|---|---|---|---|
| 1 | `APP_START` после `DB.init`, с counts/sessionId/deviceId/appVersion/UA | `www/index.html:1585` `DB.init` → `1587` `loadNotes` → `1589-1596` counts → `1597-1607` `Audit.log({type:'APP_START', details:{counts, appVersion, userAgent, platform}})`; `sessionId/deviceId/appVersion` — верхний уровень из `makeEvent` (`www/js/audit.js:84-97`). Проба: ключи события = `eventId,ts,sessionId,deviceId,type,source,result,appVersion,context,message,stack,details`, мета совпала | PASS |
| 2 | Все действия через `Audit.log`: CREATE/COMPLETE/REOPEN/EDIT/DELETE/RESTORE/UNDO_DELETE/BRANCH_CHANGE/CORRECT/IMPORT/EXPORT/EXPORT_AUDIT/UI | 28 вызовов `Audit.log`; типы в файле: CREATE 562, COMPLETE/REOPEN 578 (тернарник), EDIT 891, DELETE 587, RESTORE 596, UNDO_DELETE 607, CORRECT/BRANCH_CHANGE 485-486, IMPORT 1371/1381/1420, EXPORT 1345/1469/1484/1493, EXPORT_AUDIT 1249/1253/1268/1279/1287, UI 831/868/997/1014; прямых `DB.addLog` вне `Audit` нет (только 336, 366) | PASS |
| 3 | Ошибки window/promise/DB/render/import/export → `ERROR` | `window.error` 1569-1572, `unhandledrejection` 1573-1575; явные `Audit.error` в catch: note 449/945/958/1454/1624, db 498/1183/1295/1460/1595/1631, render 1030/1435/1533/1543, import 1364/1380, export 1252/1261/1273/1283/1347/1471/1486/1495, window 1551 | PASS |
| 4 | «Скачать аудит» отдаёт валидный JSON с мета и всеми событиями | 1245-1256: `Audit.buildExport` → `downloadJSON(data,'livenotepad-audit')` → `EXPORT_AUDIT ok` с `counts`; формат/версия/мета — `audit.js:154-165`; гейт: `format=livenotepad-audit`, `version=1`, `events=13`, `hasMeta=true` | PASS (см. R-1, R-11) |
| 5 | «Копировать» как fallback (clipboard → share → textarea) | 1257-1288: `navigator.clipboard.writeText` → `navigator.share` → `showAuditTextarea` (1314-1330, `<textarea class="audit-json" readonly>`), каждый успех логируется `EXPORT_AUDIT` с `details.method`; CSS — только `.audit-json:173` | PASS |
| 6 | Fallback-очередь: событие не теряется, при следующем старте попадает в БД | `audit.js:170-212` ring 200; `log` при `!DB.isReady()` кладёт в очередь без `DB.addLog` (331-334); `flush()` 360-374 переносит; `await Audit.flush()` 1608 сразу после `APP_START` | PASS (см. R-7, R-10) |
| 7 | Текст заметки ≤100 символов, полный не пишется | `makeEvent` режет `details.text` и legacy `text` (`audit.js:82,99-102`); CREATE/EDIT передают `truncateText(...)` (562/891); тесты 88-102; проба: 150→100 | PASS |
| 8 | Скоуп: только аудит-хуки/кнопки/`.audit-json`; `Monitor`/`renderNote`/`renderTab`/`WordLearningService`/`resetToDefault`/`clearAll`/импорт не переписаны | diff 42 хунка, −30/+264 строки: CSS, импорт, блок `Audit`, лог/error-строки, кнопки, `showAuditTextarea`, init; в `Monitor.renderOverview/Notes/Learning/renderLogs` тела не менялись (только catch в `renderTab`, футер, обработчики); `renderNote`, `attachNoteHandlers`, `WordLearningService`, `resetToDefault`, `clearAll`, `planImport/mergeAll` — без изменений кроме логирования | PASS |

## 3. F-11 (`[audit] DB addLog failed: DB not initialized`)

**Исправлено, подтверждено кодом и артефактом.**

- `Audit.log` (`www/index.html:327-348`) сначала проверяет `DB.isReady()` и при `false` делает только `fallback.push(ev)` (331-334) — вызова `DB.addLog` до `init` нет. Прямые `DB.addLog` остались только внутри `Audit.log` (336) и `Audit.flush` (366), оба достижимы лишь при готовой БД / после `init`.
- `APP_START` пишется после `DB.init` (1597-1607), затем `flush()` (1608) переносит накопленное (например, `APP_RESUME` от `pageshow`, поставленный до готовности БД).
- Ранние события (331-334) кладутся в очередь **без** `console.error` — поэтому на старте нет ложного console-error; при сбое `addLog` в рабочей сессии ошибка всё равно пишется в консоль (340/345).
- Артефакт: `consoleErrors: []`, шаг `no-audit-internal-errors` = `count 0`, `audit-export-valid` = 13 событий / 2 ожидаемых инъектированных `ERROR`, `audit-export-has-appstart` pass.

Ограничение доказательства: сам путь `flush()` гейтом напрямую не подтверждён — `pageshow` обычно приходит уже после открытия IndexedDB, поэтому очередь на старте может быть пуста. Перенос проверен чтением кода и юнит-тестами `createFallbackQueue`; интеграционного теста `Audit.log→fallback→flush→DB` нет (см. TD 5). Это не дефект, но при VERIFY-007 стоит добавить falsification: задержать `indexedDB.open` (или сломать первый `addLog`) и убедиться, что событие после `APP_START` появилось в БД ровно один раз.

## 4. Совместимость монитора

- Legacy-поля на верхнем уровне пишутся для всех событий, где они переданы: `noteId`, `branch`, `text`, `from`, `to`, `mode`, `counts` (`audit.js:99-102`). `renderLogs` читает именно их: фильтр по `l.type` (1193), поиск по `l.text/l.branch/l.from/l.to/l.noteId` (1196-1202), рендер `l.text/l.branch/l.from/l.to/l.noteId` (1215-1217). Проверено пробой: легаси-запись `{id,ts,type,noteId,branch,text}` проходит `buildAuditExport` без потерь.
- `details` фильтры не ломает: поиск и рендер `details` не читают.
- Новые типы (`IMPORT/EXPORT/EXPORT_AUDIT/ERROR/UI/APP_*`, `BRANCH_CHANGE`) видны только под `ALL`: список фильтров — `['ALL','CREATE','COMPLETE','REOPEN','CORRECT']` (1192). Для таких событий `tagClass` падает в `'reopen'` (фиолетовый), а строка деталей — `noteId:` с пустым значением (1212-1217). Не ломает, но разбор неудобен; это работа 002c (TD 1, R-3).

## 5. Замечания

### R-1 (L3, не блокирует) — выгрузка при сбое чтения БД выдаётся за успех
- **Файл:строка:** `www/index.html:376-385` (`Audit.buildExport`), `1245-1256` (обработчик кнопки).
- **Проблема:** при сбое `DB.getAllLogs()` ошибка глушится (`console.error`, `logs=[]`), наружу уходит валидный JSON с `counts.events=0`; `catch` кнопки недостижим, пользователь видит тост «Аудит: 0 событий» и считает, что журнал пуст, а не что чтение упало.
- **Предложение:** добавить в экспорт `meta.readError` (строка), либо пробросить ошибку из `buildExport`, чтобы сработал существующий `catch` (1251-1255) с `EXPORT_AUDIT result:error` и тостом «Ошибка выгрузки аудита»; тост успеха не показывать при `readError`.
- **Falsification:** в отладочной копии подменить чтение на `throw` (или замкнуть `DB.getAllLogs` на reject) → нажать «Скачать аудит» → файл `counts.events=0`, тост «Аудит: 0 событий», события `ERROR`/`EXPORT_AUDIT error` нет.

### R-2 (L3, не блокирует) — `counts.errors` считает только `type:'ERROR'`
- **Файл:строка:** `www/js/audit.js:153`; тест `test/audit.test.js:165-175`.
- **Проблема:** `IMPORT`/`EXPORT` с `result:'error'` (реальные сбои) в счётчик не попадают. Проба: события `[legacy CREATE, IMPORT result:error, CREATE]` → `counts = {"events":3,"errors":0}`.
- **Предложение:** `errors = events.filter(e => e.type === 'ERROR' || e.result === 'error').length` и/или отдельные `counts.failed`; тест на `IMPORT result:error`.
- **Falsification:** импортировать `{}` (событие `IMPORT result:error`, 1371), затем «Скачать аудит» → в файле есть событие с `result:'error'`, но `counts.errors` не увеличился.

### R-3 (L3, не блокирует) — коррекция пишет два события, одно из них не фильтруется
- **Файл:строка:** `www/index.html:485-486`; фильтры `1192`; рендер `1212-1217`.
- **Проблема:** на одну смену ветки — `CORRECT` + `BRANCH_CHANGE` с одинаковыми `ts/from/to` (журнал ×2), при этом `BRANCH_CHANGE` нет в списке фильтров и он рисуется как «reopen» с пустым `noteId`. Дубль осознан (совместимость `renderLogs` и требование BRANCH_CHANGE), объём мал, но при разборе нужно дедуплицировать вручную.
- **Предложение:** в 002c оставить одно «каноническое» событие (например, `BRANCH_CHANGE`) и научить `renderLogs`/фильтры его понимать; либо помечать дубль `details.legacyAlias:'CORRECT'`.
- **Falsification:** long-press → смена ветки → вкладка «Логи», `ALL`: две строки на одно действие; среди кнопок фильтра нет `BRANCH_CHANGE`; у строки `BRANCH_CHANGE` в деталях пустой `noteId:`.

### R-4 (L3, не блокирует) — `CORRECT`/`BRANCH_CHANGE` пишутся до фиксации ветки в БД
- **Файл:строка:** `www/index.html:485-486` (логи) против `493` (`DB.putNote`) и `495` (`render`).
- **Проблема:** если `DB.putNote`/`loadNotes` упадут, журнал уже утверждает успешную смену ветки (`result:'ok'`), затем появится `ERROR db`; по журналу видно «смена была», фактически ветка не изменилась. Остальные действия логируются после записи (CREATE 561→562, COMPLETE/REOPEN 577→578, EDIT 890→891).
- **Предложение:** перенести оба `Audit.log` после успешных `putNote`/`loadNotes` (до `render`), а при ошибке полагаться на `ERROR`.
- **Falsification:** в отладочной копии сделать `DB.putNote` отклоняющимся → смена ветки: в журнале `CORRECT ok` + `BRANCH_CHANGE ok` + `ERROR db`, но `n.branch` не изменился.

### R-5 (L3, не блокирует) — `pageshow` пишет `APP_RESUME` при каждом запуске
- **Файл:строка:** `www/index.html:1562-1565`.
- **Проблема:** каждый холодный старт даёт пару `APP_START` + `APP_RESUME` (`via:'pageshow', persisted:false`); если `pageshow` пришёл до готовности БД, `APP_RESUME` попадает в очередь и после `flush` оказывается в БД после `APP_START` (порядок по `id` обратный порядку `ts`). Не ошибка, но шум в журнале.
- **Предложение:** логировать `APP_RESUME` из `pageshow` только при `e.persisted` (BFCache), как и было в старом условии для `onResume`.
- **Falsification:** открыть приложение начисто → «Скачать аудит» → ровно один `APP_START` и один `APP_RESUME` с `details.via='pageshow'`, `persisted:false`.

### R-6 (L3, не блокирует, риск для ключевого сценария) — `revokeObjectURL` сразу после `click()`
- **Файл:строка:** `www/index.html:1311` (`downloadJSON`, общий хелпер; используется новой кнопкой «Скачать аудит»).
- **Проблема:** URL отзывается синхронно сразу после `a.click()`. В части мобильных браузеров (iOS Safari, некоторые Android WebView) отзыв до старта загрузки отменяет её — тогда «Скачать аудит» формально успешен (`EXPORT_AUDIT ok`, тост), а файла нет. План 002b уже фиксирует `revokeObjectURL` через `setTimeout(...,0)`.
- **Предложение:** отзывать URL в `setTimeout(() => URL.revokeObjectURL(url), 0)` (или `1000`), не меняя поведение остальных экспортов.
- **Falsification:** Android Chrome и iOS Safari по LAN HTTP → «Скачать аудит» → проверить папку Downloads / share sheet; если файл не появился при непустом журнале — подтверждено.

### R-7 (L3, не блокирует) — результат `fallback.push` игнорируется
- **Файл:строка:** `www/index.html:332`, `339`, `344`; `www/js/audit.js:196-202`.
- **Проблема:** `push` возвращает `false` при `storage=null`, исключении или переполнении квоты, но `Audit.log` это не проверяет — событие теряется молча (в QUEUE-ветке даже без `console.error`). Длинные `stack` × ring 200 повышают шанс упереться в квоту `localStorage`.
- **Предложение:** при `false` — одноразовый `console.warn('[audit] fallback push failed')` и счётчик потерь (например, в памяти), чтобы потеря была заметна.
- **Falsification:** до загрузки приложения переопределить `localStorage.setItem` на `throw` → действие до готовности БД → событие отсутствует и в БД, и в `livenotepad.auditFallback`, консоль молчит.

### R-8 (L3, не блокирует) — у действий с заметками нет явного `Audit.error('db', …)`
- **Файл:строка:** `www/index.html:571-580` (`toggleNote`), `582-589` (`deleteNote`), `591-598` (`restoreNote`), `600-611` (`undoDelete`).
- **Проблема:** `DB.putNote` здесь не обёрнут в `try/catch`, а вызовы из обработчиков не ждут промис → сбой записи даёт `ERROR` с `context:'promise'` (через `unhandledrejection`) без `noteId/action`. DoD формально закрыт (ошибка залогирована), но для разбора «что именно не записалось» контекста не хватает.
- **Предложение:** обернуть тела четырёх функций в `try/catch` с `Audit.error('db', e, {action:'toggleNote'|'deleteNote'|…, noteId})` и `toast`; либо общий хелпер `withDbAction`.
- **Falsification:** в отладочной копии сделать `DB.putNote` отклоняющимся → тап по заметке → в экспорте `ERROR context='promise'`, `details.action` отсутствует, `noteId` отсутствует.

### R-9 (L3, косметика) — дублирующийся гард в `startEdit`
- **Файл:строка:** `www/index.html:866-869`.
- **Проблема:** после добавления лога остался второй `if (!el) return;` (869) сразу после первого (867) — мёртвый код.
- **Предложение:** удалить строку 869.
- **Falsification:** прочитать 866-869: два одинаковых условия подряд, между ними только `Audit.log`.

### R-10 (L3, не блокирует) — `flush()` сначала очищает очередь, потом пишет
- **Файл:строка:** `www/index.html:360-374`; `www/js/audit.js:203-206`.
- **Проблема:** `drain()` делает `read` + `write([])` до записи в БД. При падении вкладки между `drain` и `addLog` накопленные события теряются; при массовом сбое `addLog` события возвращаются в хвост очереди (порядок меняется), и при >200 они вытеснят более старые. Окно маленькое (только старт), но гарантия «не теряется» не абсолютная.
- **Предложение:** писать по одному элементу с удалением только после успеха (`peek/shift`-API) либо возвращать в голову очереди (`unshift`).
- **Falsification:** в отладочной копии вставить `throw` между `drain()` и циклом → события из очереди исчезли, в БД их нет.

### R-11 (L3, не блокирует) — события из fallback-очереди не попадают в выгрузку
- **Файл:строка:** `www/index.html:376-385` (экспорт читает только `DB.getAllLogs`), `www/js/audit.js:208-210` (`size()` не используется).
- **Проблема:** если `addLog` отклонился в текущей сессии, событие лежит в `localStorage` и появится в БД только на следующем старте; «Скачать аудит» в этой сессии его не покажет и не сообщит о наличии pending. Для телефонного теста это может выглядеть как «событие не записалось».
- **Предложение:** в мета экспорта добавить `pending: fallback.size()` (и, желательно, сами pending-события с дедупликацией по `eventId`), либо баннер в «Логах».
- **Falsification:** сломать `DB.addLog` (отладка) → выполнить действие (уходит в fallback, `console.error`) → «Скачать аудит» → события нет ни в `events`, ни в мета; `localStorage['livenotepad.auditFallback']` его содержит.

### R-12 (L3, точность отчёта) — часть номеров строк в отчёте кодера смещена на 1
- **Файл:строка:** `.runs/M2/reports/AUDIT-001-worker.md:49,51,54` против `www/index.html`.
- **Проблема:** `Monitor.open/setTab/renderTab` указаны как `996/1013/1029`, фактически лог/`Audit.error` — `997/1014/1030`; кнопки аудита `1227-1228` → `1228-1229`; `importAll` `1363/1370/1379-1387/1419/1434` → `1364/1371/1379-1389/1420/1435`. Смысловые утверждения верны, смещение — на строку.
- **Предложение:** поправить ссылки при следующем касании отчёта.
- **Falsification:** открыть `www/index.html:996` — это `renderTab();`, а лог `monitorOpen` — `997`.

## 6. Проверки

| # | Команда / проверка | Ожидание | Факт | PASS/FAIL |
|---|---|---|---|---|
| 1 | `npm test` | `# fail 0` | `# tests 194`, `# pass 194`, `# fail 0`, `duration_ms 586.6068` | PASS |
| 2 | `node --test test/audit.test.js` | ≥12, fail 0 | `# tests 23`, `# pass 23`, `# fail 0`, `duration_ms 131.648` | PASS |
| 3 | `node --check www/js/audit.js` | exit 0 | exit 0 | PASS |
| 4 | Извлечение inline-модуля по маркерам `<script type="module">…</script>` → `C:\Temp\opencode\audit001-inline.mjs`, `node --check` | exit 0, размер как в отчёте | 67 419 байт (совпадает с отчётом кодера), exit 0 | PASS |
| 5 | `Get-FileHash -Algorithm SHA256 www/index.html` vs `appHash` артефакта | совпадение | `9b7d7846c0d050fdfb7718bd060ade653a111f6b14e21ede83831a4dad37ec57` = `sha256:9b7d7846…` | PASS |
| 6 | Артефакт `.runs/M2/artifacts/AUDIT-001/browser-gate.json` (не перезапускался) | 10/10, консоль чистая, шаги согласуются с кодом | `stepCount 10`, `passCount 10`, `ok true`, `consoleErrors []`, `errors []`; шаги: `app-loaded`; `app-start-logged` (мета есть; `count 2` объясняется более ранним ручным запуском — в коде ровно один `APP_START`, `1597`); `window-error-captured`/`promise-error-captured` → `contexts ['window','promise']` (`1569-1575`); `audit-buttons` (`1228-1229`); `audit-export-valid` (`audit.js:154-165`); `audit-export-has-errors`, `audit-export-has-appstart`; `export-audit-logged` (`1249/1268/1279/1287`); `no-audit-internal-errors` = 0 (F-11) | PASS |
| 7 | `Select-String 'DB\.addLog' www/index.html` | только внутри `Audit` | строки 336 (`Audit.log`) и 366 (`Audit.flush`) | PASS |
| 8 | `python difflib` diff `.runs/M2/before/AUDIT-001/index.html` → `www/index.html` | только разрешённые места | 42 хунка, −30/+264 строки; хунки: CSS `.audit-json`, импорт `audit.js` + `APP_VERSION`, блок `Audit`, `catch`-логи в существующих местах, `UI`-логи, кнопки/обработчики аудита, `showAuditTextarea`, `EXPORT`-логи, `IMPORT`-логи, `MIDNIGHT`, `visibilitychange/pageshow`, глобальные обработчики, init; переписываний `Monitor`/`renderNote`/`renderTab`/`attachNoteHandlers` нет | PASS |
| 9 | Проба `C:\Temp\opencode\audit001-probe.mjs` (прямой импорт `www/js/audit.js`) | схема `APP_START`, легаси в экспорте, обрезка, `counts.errors` | ключи `APP_START` полные, `meta ok true`; `counts {"events":3,"errors":0}` при наличии `IMPORT result:'error'`; легаси-запись сохранена; `text len 100`, `details.text undefined`; `errorEvent` → `promise/error/promise`; эмодзи-текст 100 code units | PASS (фиксирует R-2) |
| 10 | Инвентаризация типов (`type:'…'`) и вызовов | все типы карты присутствуют | `APP_HIDDEN/APP_RESUME/APP_START/MIDNIGHT/CORRECT/BRANCH_CHANGE/CREATE/EDIT/DELETE/RESTORE/UNDO_DELETE/IMPORT/EXPORT/EXPORT_AUDIT/UI` + `COMPLETE/REOPEN` через тернарник 578 + `ERROR` из `errorEvent` | PASS |
| 11 | Совместимость `renderLogs` (чтение 1188-1225) | legacy-поля читаются, `details` не мешает | фильтр `l.type`, поиск и рендер по `text/branch/from/to/noteId`; `details` не используется; новые типы видны только в `ALL` и стилизуются как `reopen` (R-3, TD 1) | PASS |
| 12 | Скоуп: `WordLearningService`, `resetToDefault`, `clearAll`, `importAll`, `planImport/mergeAll`, `renderNote`, `renderTab` | без изменения поведения | diff: в `WordLearningService`/`renderNote`/`attachNoteHandlers` нет хунков; `resetToDefault`/`clearAll` не менялись (добавлены только `Audit.error` в catch 1454/1460); `importAll` — только лог/`Audit.event` + `Audit.error`, `planImport`/`mergeAll` не вызывались иначе; `renderTab` — только catch + футер/обработчики `renderLogs` | PASS |
| 13 | Тесты на тавтологичность (`test/audit.test.js`) | проверяют значения и границы, не «сами себя» | 23 теста на реальный модуль: UUID-регэксп, точные `message/stack`, legacy-поля циклом по `LEGACY_FIELDS`, обрезка 100, ring-буфер (вытеснение `a`), `storage=null` и бросающий storage, битый JSON, порядок и `counts` в экспорте | PASS |
| 14 | Повторный `Get-FileHash` после всех проверок | файл не изменён ревьюером | `9b7d7846…7ec57` (тот же) | PASS |
| 15 | Проверка утверждений отчёта кодера | без ложных | «прямых `DB.addLog` нет (336, 366)» ✓; «inline 67 419 байт» ✓; «23 теста» ✓; «`UNDO_DELETE` до `hideGirl`» ✓; номера строк в секции `Monitor`/`importAll` смещены на 1 (R-12) | PASS (с R-12) |

## 7. Техдолги (не регистрируются)

1. **002c:** фильтры/теги/детали для новых типов (`IMPORT/EXPORT/EXPORT_AUDIT/ERROR/UI/APP_*/BRANCH_CHANGE`) и показ `details.counts/text/method`; сейчас они видны только в `ALL` и стилизуются как `reopen`.
2. **002c:** политика дубля `CORRECT`+`BRANCH_CHANGE` (R-3) и порядок «лог после коммита» (R-4) — унифицировать при переработке журнала.
3. **002b:** `revokeObjectURL` через `setTimeout` (R-6) — уже зафиксировано в решении по скачиванию; распространить на общий `downloadJSON`.
4. **002d:** перед «сбросом»/очисткой логов предлагать «Скачать аудит» (спека §5, стр. 69); сейчас `monClearLogs` (1289-1296) только `confirm` и стирает журнал; сохранение аудита при сбросе — 002d.
5. **Интеграционный тест аудита:** `Audit.log → fallback → flush → training_log` с задержанным/сломанным `DB` (`fake-indexeddb` или браузерный сценарий) — сейчас покрыт только queue, не склейка.
6. **Мета в каждом событии** (`sessionId/deviceId/appVersion/stack`) раздувает `training_log`; при росте объёма — компактнее или отдельный store (002d).
7. **`renderTab` в `importAll` недостижим** (`www/index.html:1432`: в области видимости модуля нет `renderTab`, он локален для `Monitor`), поэтому после импорта монитор не перерисовывается; поведение пре-существующее, вне карты — при 002c либо вызвать `Monitor.renderTab()`, либо убрать.
8. **`classify`** логирует сбой `effectiveBranch` как `context:'note'`, хотя это чтение БД — при разборе DB-сбоев контекст размывается (R-8 того же класса).

## 8. НАХОДКИ (09)

Уровней 1 (критических) и 2 (существенных) нет. Уровень 3 — 12 штук, все неблокирующие, с falsification в §5:

- **L3-1** (`R-1`): `buildExport` при сбое `getAllLogs` отдаёт пустой список как успех; «0 событий» маскирует сбой чтения.
- **L3-2** (`R-2`): `counts.errors` считает только `type:'ERROR'`, не считает `result:'error'` (доказано пробой).
- **L3-3** (`R-3`): `CORRECT`+`BRANCH_CHANGE` дублируют коррекцию; `BRANCH_CHANGE` вне фильтров и с пустым `noteId` в деталях.
- **L3-4** (`R-4`): коррекция логируется до `DB.putNote`; при сбое журнал утверждает успех.
- **L3-5** (`R-5`): `APP_RESUME` на каждом холодном старте через `pageshow`.
- **L3-6** (`R-6`): синхронный `revokeObjectURL` в `downloadJSON` — риск отмены скачивания на мобильных (проверить на устройстве).
- **L3-7** (`R-7`): `fallback.push` может вернуть `false` — событие теряется без диагностики.
- **L3-8** (`R-8`): сбои `putNote` в toggle/delete/restore/undo дают `ERROR/promise` без `noteId/action`.
- **L3-9** (`R-9`): дублирующийся `if (!el) return` в `startEdit`.
- **L3-10** (`R-10`): `flush()` очищает очередь до записи (узкое окно потери, переупорядочивание при сбоях).
- **L3-11** (`R-11`): pending-события fallback не попадают в экспорт и не отражаются в мета.
- **L3-12** (`R-12`): смещение номеров строк в отчёте кодера (секции `Monitor`/`importAll`), без влияния на код.

Подтверждены и остаются приемлемыми находки кодера L3-1 (дубль CORRECT — см. L3-3), L3-2 (`counts.errors` — L3-2), L3-3 (лог не блокирует UI — принято), L3-4 (тихая очередь до `init` — исправление F-11, принято), L3-5 (`pageshow` — L3-5), L3-6 (пустой экспорт при сбое БД — L3-1).

## 9. Границы проверки и воспроизводимость

- Браузерный гейт не перезапускался (запрет контракта); доверие к артефакту + проверка `appHash` и соответствия шагов коду.
- Код не правился и не мутировался; после всех команд sha256 `www/index.html` прежний (`9b7d7846…7ec57`).
- Временные файлы: `C:\Temp\opencode\audit001-inline.mjs` (inline-модуль), `C:\Temp\opencode\audit001-probe.mjs` (проба `audit.js`), `C:\Temp\opencode\audit001-diff.txt` (unified diff).
- Команды: `npm test`; `node --test test/audit.test.js`; `node --check www/js/audit.js`; `node --check C:\Temp\opencode\audit001-inline.mjs`; `node C:\Temp\opencode\audit001-probe.mjs`; `Get-FileHash -Algorithm SHA256 www/index.html`; `python difflib`-diff; `Select-String 'DB\.addLog'`; чтение `.runs/M2/artifacts/AUDIT-001/browser-gate.json`.
