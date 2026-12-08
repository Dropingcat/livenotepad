# AUDIT-001 — пере-ревью (round 2)

Карта: `M2-AUDIT-001` — аудит действий и ошибок + выгрузка.
Дата: 2026-11-24. Роль: `reviewer`. Проверялись только фиксы R-1/R-2/R-6/R-7/R-10/R-11 и отсутствие регрессий. Код не правился, браузерный гейт не перезапускался.

## 1. Вердикт

**APPROVE.**

Все шесть замечаний, взятых в фикс, закрыты кодом, тестами и пробой на реальном `www/js/audit.js`. DoD карты не ухудшен: `npm test` 203/203, `node --check` для `audit.js` и inline-модуля — exit 0, `appHash` артефакта `fd4df2d9…` совпадает с текущим `www/index.html`, `consoleErrors: []`, diff `before/AUDIT-001 → текущий` (35 хунков, −31/+284) затрагивает только аудит-места. Новых дефектов уровня 1/2 нет.

Найдено одно ложное числовое утверждение в отчёте фикса (размер inline-модуля) и четыре остаточных/семантических L3 в самих фиксах. Ни одно не блокирует карту; два первых стоит поправить при следующем касании.

## 2. Закрытие замечаний

| # | Требование | Доказательство | PASS/FAIL |
|---|---|---|---|
| **R-1** | Сбой чтения логов пробрасывается; кнопка показывает ошибку и `EXPORT_AUDIT result:error`, а не «0 событий» | `www/js/audit.js:143-147` — `readAuditLogs` делает `await getAllLogs()` без `catch`, `null → []`, мусор фильтруется. `www/index.html:379-398` — `buildExport` ловит, `console.error`, `throw err`; пустой экспорт остаётся только для реально пустой БД. `1260-1272` — `await Audit.buildExport()` в `try`; `catch` → `Audit.error('export', …, {action:'exportAudit'})` + `EXPORT_AUDIT result:'error'` + `toast('Ошибка выгрузки аудита')`; успешный тост `«Аудит: N событий»` находится только в `try` после `downloadJSON`. Тест `test/audit.test.js:220-231` (`assert.rejects`). Проба: `readAuditLogs(async()=>{throw …})` → `R1 propagated DB not initialized`; `null` → `[]`; мусор → 1. | **PASS** |
| **R-2** | `counts.errors` учитывает `type:'ERROR'` и `result:'error'`; `counts.failed`; тест на `IMPORT result:error` | `www/js/audit.js:178-180`: `failed = result==='error'`, `errors = type==='ERROR' || result==='error'`; `192`: `counts:{events,errors,failed}`. Тест `test/audit.test.js:181-195` — отдельно `IMPORT result:'error'` → `{events:1,errors:1,failed:1}`, смесь CREATE/IMPORT-error/CREATE/ERROR → `{4,2,2}`. Проба: `{"events":3,"errors":2,"failed":2}`. Артефакт гейта: `counts {events:20, errors:4, failed:4}`. | **PASS** |
| **R-6** | `downloadJSON` отзывает URL через `setTimeout`; остальные экспорты не сломаны | `www/index.html:1330`: `setTimeout(() => { try { URL.revokeObjectURL(url); } catch (e) {} }, 1000)`; синхронного вызова нет (grep: единственная пара `createObjectURL`/`revokeObjectURL` — 1320/1330). Общий хелпер используется `exportAll` (1363), `exportNotes` (1487), `exportLearning` (1502), `exportLogs` (1511), «Скачать аудит» (1261) — сигнатура и поведение (Blob/имя/тип/`click`) не менялись. | **PASS** (синтаксис/код; фактическое появление файла на iOS/Android — только телефонный тест) |
| **R-7** | `fallback.push` проверяется; warn один раз; `lost` в мета | `www/index.html:310-321` — `queueEvent` возвращает `fallback.push(ev)`, при `false` одноразовый `console.warn('[audit] fallback push failed')` (`pushWarned`); все три точки очереди (`343-345` до init, `350-353` reject `addLog`, `355-357` throw) идут через `queueEvent`. `www/js/audit.js:203,229-241,279-281` — счётчик `lost` (сбой записи, вытеснение кольцом, `restore`); `index.html:396` — `lost: fallback.lost()` в экспорт. Тест `test/audit.test.js:325-340`. Проба: `push=false, lost=1`; ring 2 → `lost=1, left ["b","c"]`. | **PASS** |
| **R-10** | `flushAuditQueue` пишет до удаления; при сбое возвращает события; `snapshot/peek/shift/restore`; тесты | `www/js/audit.js:246-274` — `snapshot/peek/shift/restore`; `288-311` — `peek → await addLog → shift`, удаление только после успеха, сбойные собираются и в конце `queue.restore(failed)`. `www/index.html:373-377` — `Audit.flush` через `flushAuditQueue(fallback, ev => DB.addLog(ev))`, `return res.written`. Тесты `test/audit.test.js:304-323` (snapshot не удаляет, peek/shift/restore), `342-360` (на момент `addLog` событие ещё в очереди), `362-377` (сбой `b` → в очереди только `b`), `379-391` (полный сбой → `['a','b']`). Проба: `during-addLog-in-queue [["a",true],["b",true],["c",true]]`, итог `written 2, failed 1, left ["b"]`. | **PASS** |
| **R-11** | pending в выгрузке с дедупом по `eventId`; `pending`/`lost` в мета; тост показывает очередь | `www/js/audit.js:155-168` — `pendingEvents` подмешиваются, `seen` по непустому `eventId`, копия из БД добавляется первой (выигрывает); `181-182,193-194` — `pending`/`lost` верхнего уровня. `www/index.html:389-397` — `fallback.snapshot()` + `pending`/`lost` в мета; `1262-1267` — `details.pending/lost` в `EXPORT_AUDIT ok`, тост `«Аудит: N событий (+M в очереди)»`. Тесты `test/audit.test.js:197-218`. Проба: БД `dup` + pending `dup`,`p` → `["dup","p"]`, `pending 2`, `lost 1`; экспорт без БД → 1 событие. | **PASS** |

## 3. Новые замечания (все L3, не блокируют)

### RR-1 (L3, точность доказательств) — размер inline-модуля в отчёте фикса не воспроизводится
- **Файл:** `.runs/M2/reports/AUDIT-001-fix.md:57` («65 757 байт»).
- **Факт:** inline-модуль текущего `www/index.html` (между `<script type="module">` и `</script>`) — **65 894 символа / 68 685 байт**; собственный temp фиксера `C:\Temp\opencode\audit001-fix-inline.mjs` (00:17:15, до гейта) — **68 690 байт**, содержимое совпадает с текущим модулем (разница — один завершающий `\n`). До фикса было 67 419 байт (`audit001-inline.mjs`), т.е. модуль вырос, а не уменьшился.
- **Влияние:** только на доказательность отчёта; код и вердикт не затрагивает. Число нужно исправить (или убрать), чтобы отчёт не содержал ложного утверждения.

### RR-2 (L3, остаток R-10) — сбойная ветка `flush` удаляет событие до `restore`
- **Файл:** `www/js/audit.js:302-309`.
- **Проблема:** при сбое `addLog` событие сначала `shift()`-ится (строка 304) и возвращается через `restore` только после цикла (309). Падение вкладки между этими точками теряет именно сбойные события; при сбое записи `shift()` (квота) событие останется в очереди и после `restore` продублируется (отчёт фикса признаёт дубли, но не окно потери на сбойной ветке). Успешная ветка требованию R-10 соответствует полностью.
- **Предложение:** при сбое не удалять событие, а оставлять его на месте (например, `restore([ev])` сразу или проход по индексу), либо считать окно допустимым и зафиксировать это в TD.

### RR-3 (L3, точность R-7) — `lost` завышается при сбое записи с переполнением кольца
- **Файл:** `www/js/audit.js:233-238`, `266-273`.
- **Проблема:** при `write(list) === false` хранилище остаётся со старым списком, поэтому вытесненные из локальной копии события фактически не потеряны, но в `lost` добавляется `1 + dropped`. То же в `restore` (`add.length` + `dropped` при неудачной записи). Счётчик завышает потери в редком сочетании «очередь на 200 + отказ `localStorage`».
- **Предложение:** при `!ok` увеличивать `lost` только на реально не сохранившиеся события (для `push` — 1, для `restore` — только `add`, если старый список сохранился).

### RR-4 (L3, семантика R-11) — `pending` считается до дедупликации
- **Файл:** `www/js/audit.js:181`, `www/index.html:1267`.
- **Проблема:** `pending` = длина очереди до дедупа, `events` — после. Если pending-событие уже есть в БД, файл покажет `events` без него, но `pending > 0`, и тост скажет «(+M в очереди)», хотя дополнительных событий нет. Сам файл корректен (дедуп работает), вводит в заблуждение только счётчик/тост.
- **Предложение:** считать `pending` после дедупа (`merged.length - list.length`) либо документировать, что `pending` — размер очереди, а не число новых событий.

### RR-5 (L3, доказательность R-1) — гейт не проверяет сбой чтения, интеграционного теста нет
- **Файлы:** `C:\Temp\opencode\gate-audit-001-expr.js` (шаги 1-6), `test/audit.test.js`.
- **Проблема:** гейт проверяет happy-path экспорт; путь `getAllLogs → throw → toast error + EXPORT_AUDIT error` подтверждён только чтением кода и тестом `readAuditLogs`. Также при сбое чтения pending-события нельзя выгрузить вообще (осознанно, отчёт фикса L3-5) — на телефоне это выглядит как «кнопка не работает», хотя данные в очереди.
- **Предложение:** в VERIFY-007/интеграционном тесте сломать `DB.getAllLogs` и проверить тост/`EXPORT_AUDIT error`; опционально — экспорт pending-only с `meta.readError`.

### RR-6 (L3, доказательность гейта) — `app-start-logged.detail` не показывает `counts`; счётчики кумулятивны
- **Файл:** `C:\Temp\opencode\gate-audit-001-expr.js:35` против `www/index.html:1620-1626`.
- **Проблема:** выражение читает `event.counts` верхнего уровня, а код пишет `details.counts` (верхнего `counts` у `APP_START` нет) → в артефакте `last` без `counts`. Числа `APP_START count 3`, `EXPORT_AUDIT count 2`, `events 20`, `errors/failed 4` объясняются повторным использованием профиля `chrome-profile-gate`: первый гейт дал 13 событий / 2 ошибки / 1 `EXPORT_AUDIT` / 2 `APP_START`, второй добавил ровно 7 событий (+1 `APP_START`, +2 инъектированные `ERROR`, +2 `UI`, +1 `EXPORT_AUDIT`, +1 `APP_RESUME`) — арифметика сходится, дублей логирования на одну загрузку нет. Но сам артефакт наличие `counts` не доказывает.
- **Предложение:** в гейте читать `details.counts`; для чистых счётчиков — новый профиль или очистка `training_log` перед прогоном.

### RR-7 (L3, перенос) — замечания вне фикса остаются открытыми
R-3 (дубль `CORRECT`+`BRANCH_CHANGE`), R-4 (лог до коммита ветки), R-5 (`APP_RESUME` на каждом `pageshow`), R-8 (`ERROR/promise` без `noteId`), R-9 (дубль `if (!el) return` — `www/index.html:880,882`), R-12 (смещение строк в отчёте кодера) не входили в контракт фикса и не исправлены. Это ожидаемо; фиксируются как перенос, не как регресс.

## 4. Проверки

| # | Команда / проверка | Ожидание | Факт | PASS/FAIL |
|---|---|---|---|---|
| 1 | `npm test` | fail 0 | `# tests 203`, `# pass 203`, `# fail 0`, `duration_ms 650.6764` | PASS |
| 2 | `node --test test/audit.test.js` | 32, fail 0 | `# tests 32`, `# pass 32`, `# fail 0`, `duration_ms 201.9944` | PASS |
| 3 | `node --check www/js/audit.js` | exit 0 | exit 0 | PASS |
| 4 | Извлечение inline по `<script type="module">…</script>`, `node --check` | exit 0 | 65 894 символа / 68 685 байт; `node --check` exit 0; temp фиксера 68 690 байт, совпадает (+`\n`) | PASS |
| 5 | `Get-FileHash -Algorithm SHA256 www/index.html` vs `appHash` гейта | совпадение | `fd4df2d9bfcc1fcd3c4a6662764b90b09a8034fca9dbdbe84036b78f46cdd008` = `sha256:fd4df2d9…` | PASS |
| 6 | Свежесть кода относительно гейта (mtime) | исходники старше артефакта | `index.html` 00:16:09, `audit.js` 00:15:46, `test/audit.test.js` 00:15:56 < `browser-gate-fixed.json` 00:17:32 | PASS |
| 7 | Артефакт `.runs/M2/artifacts/AUDIT-001/browser-gate-fixed.json` | 10/10, консоль чистая, числа согласуются | `stepCount 10`, `passCount 10`, `ok true`, `consoleErrors []`, `events 20`, `counts {20,4,4}`; прирост относительно первого гейта (+7 событий) объясняется повторным профилем (RR-6) | PASS |
| 8 | Диффы `before/AUDIT-001/index.html → текущий` | только аудит-места | 35 хунков, −31/+284: CSS `.audit-json`, импорт `audit.js`+`APP_VERSION`, блок `Audit`, `Audit.log/error` в существующих местах, кнопки/обработчики, `showAuditTextarea`, отложенный `revokeObjectURL`, init; переписываний нет | PASS |
| 9 | Скоуп `Monitor`/`renderNote`/`renderTab`/`WordLearningService`/`resetToDefault`/`clearAll`/`planImport`/`mergeAll` | без переписывания | в diff только контекстные строки этих функций; единственные изменения — добавленные `Audit.log/error` (`renderTab` — строка в `catch`, `resetToDefault` — строка в `catch`); `renderNote`/`attachNoteHandlers`/`WordLearningService`/`clearAll`/`planImport`/`mergeAll` без хунков | PASS |
| 10 | `DB.addLog` только внутри `Audit` | 2 точки | `www/index.html:348`, `374` | PASS |
| 11 | Проба `audit.js` (R-1/R-2/R-7/R-10/R-11) | совпадает с требованиями | cm. §2: reject пробрасывается; `counts {3,2,2}`; `lost` при сбое и кольце; `flush` пишет до удаления, `left ["b"]`; dedup `["dup","p"]` | PASS |
| 12 | Тесты не тавтологичны | проверяют состояние/границы | `flush`: событие в очереди на момент `addLog`; `readAuditLogs`: `assert.rejects`; dedup: точный список `eventId`; `lost`: точные значения | PASS |
| 13 | Утверждения отчёта фикса | без ложных | числа тестов (203/32), `npm test`, `appHash`, номера строк R-1/R-6/R-7/R-10/R-11 совпадают; **размер inline 65 757 байт — ложный** (факт 68 685/68 690) → RR-1 | **FAIL (только документация)** |
| 14 | Повторный `Get-FileHash` после проверок | файл не изменён ревьюером | `fd4df2d9…d008` (тот же) | PASS |

## 5. Техдолги

1. **Поправить `AUDIT-001-fix.md:57`:** inline 68 685 байт (65 894 символа), а не 65 757 (RR-1).
2. **Интеграционный тест аудита** `Audit.log → fallback → flush → training_log` и «сбой `getAllLogs` → ошибка экспорта» (carry TD 5 первого ревью, RR-5).
3. **`lost`:** не завышать при неудачной записи с переполнением; при необходимости хранить счётчик между сессиями (RR-3, отчёт фикса L3-3).
4. **`pending`:** считать после дедупа либо явно назвать «размер очереди»; при желании показывать `lost` в тосте (RR-4).
5. **002c:** показывать `details.pending/lost/counts/method` в `renderLogs`, фильтры/теги для новых типов (carry TD 1, 2).
6. **002b/002d:** телефонная проверка скачивания (iOS Safari/Android) и сохранение аудита перед очисткой логов (carry TD 3, 4).
7. **Гейт:** читать `details.counts` у `APP_START`, изолировать профиль/логи между прогонами (RR-6).

## 6. НАХОДКИ (09)

Уровней 1 и 2 нет. Уровень 3 — 6 новых замечаний к фиксу (RR-1…RR-6) и 6 перенесённых (R-3, R-4, R-5, R-8, R-9, R-12); все неблокирующие.

- **L3-1 (RR-1):** отчёт фикса занижает размер inline-модуля (65 757 против 68 685 байт) — ложное числовое утверждение, код не затронут.
- **L3-2 (RR-2):** в сбойной ветке `flushAuditQueue` событие удаляется до `restore` — узкое окно потери при падении вкладки; возможны дубли при отказе `localStorage`.
- **L3-3 (RR-3):** `lost` завышается на вытеснённые, но оставшиеся в `localStorage` события при неудачной записи.
- **L3-4 (RR-4):** `pending` считается до дедупликации — тост «(+M в очереди)» может завышать число новых событий.
- **L3-5 (RR-5):** путь R-1 не покрыт ни гейтом, ни интеграционным тестом; при сбое чтения pending нельзя выгрузить.
- **L3-6 (RR-6):** гейт не доказывает `details.counts` у `APP_START`; счётчики кумулятивны из-за повторного профиля (арифметика сходится, дефекта нет).
- **L3-7…L3-12:** R-3 (дубль `CORRECT`+`BRANCH_CHANGE`), R-4 (лог до коммита ветки), R-5 (`APP_RESUME` на `pageshow`), R-8 (`ERROR/promise` без `noteId`), R-9 (дубль гарда `880/882`), R-12 (смещение строк в отчёте кодера) — вне контракта фикса, остаются открытыми.

## 7. Границы проверки и воспроизводимость

- Браузерный гейт не перезапускался; доверие к `browser-gate-fixed.json`, подтверждённое совпадением `appHash` и mtime исходников.
- Код не правился и не мутировался; sha256 `www/index.html` до и после проверок — `fd4df2d9…d008`; `www/js/audit.js` — `ea607eb3…3170`.
- Временные файлы: `C:\Temp\opencode\audit001-rr-inline.mjs` (inline), `audit001_rr_probe.mjs` (проба), `audit001-rr-diff.txt` (unified diff), `audit001_rr_diff.py` / `audit001_rr_inline_cmp.py` (сверка diff и inline).
- Команды: `npm test`; `node --test test/audit.test.js`; `node --check www/js/audit.js`; `node --check` inline; `node audit001_rr_probe.mjs`; `Get-FileHash`; python-diff; `Select-String 'DB\.addLog'`; чтение артефактов и `gate-audit-001-expr.js`.
