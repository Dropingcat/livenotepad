# AUDIT-001 — отчёт аудитора

**Карта:** `M2-AUDIT-001` — аудит действий и ошибок + выгрузка.
**Дата:** 2026-11-24. **Роль:** auditor (процессный режим); фактический агент — `general`.
**Вход:** `AUDIT-001-worker.md`, `AUDIT-001-reviewer.md` (+ `.json`), `AUDIT-001-fix.md`, `AUDIT-001-rereview.md` (+ `.json`), `browser-gate-fixed.json`, спека `2026-11-23-audit-design.md`, план `M2-AUDIT-001`, снапшот `before/AUDIT-001/index.html`, `journal.jsonl`, `PROBLEMS_REGISTER.md`, код `www/js/audit.js`, `www/index.html`, `test/audit.test.js`.
**Границы:** код не правился; браузерный гейт не перезапускался (запрет карты); проверены `appHash`, свежесть кода, артефакт и соответствие шагов коду. В `docs/PROBLEMS_REGISTER.md` добавлены только новые TD (9–13).

## Секция 0 — «Сомнительное, что я проверил»

| Что показалось подозрительным | Как проверил | Что оказалось |
|---|---|---|
| `appHash` артефакта мог не совпасть с текущим файлом после фикса | `Get-FileHash -Algorithm SHA256 www/index.html`; сравнение с `browser-gate-fixed.json` | Совпал: `FD4DF2D9BFCC1FCD3C4A6662764B90B09A8034FCA9DBDBE84036B78F46CDD008` = `sha256:fd4df2d9…d008`. **ОК** |
| Код могли изменить после гейта | mtime `index.html` 00:16:09, `audit.js` 00:15:46, `audit.test.js` 00:15:56 против `ts` артефакта 00:17:32 (+03) | Исходники старше артефакта. **ОК** |
| Числа тестов могли быть завышены | `npm test`; `node --test test/audit.test.js` | `# tests 203`, `# pass 203`, `# fail 0`; `# tests 32`, `# pass 32`, `# fail 0`. **ОК** |
| Inline-модуль мог не проходить `node --check` или иметь другой размер | Извлёк между `<script type="module">` и `</script>` в `C:\Temp\opencode\aud001-aud-inline.mjs`; `node --check` | exit 0; **65 902** UTF-16 code units / **65 894** Unicode code points / **68 685** байт. **ОК** |
| В отчёте фикса inline «65 757 байт» — ложное число? | Сравнил с фактическим извлечением и temp-файлами | **Ложное**: факт 68 685 байт (67 419 было до фикса). RR-1 подтверждён → **TD-DEV-13** |
| RR-1 пере-ревью «65 894 символа» мог быть тоже неверным | Пересчитал code points (`[...s].length`) и байты | 65 894 code points и 68 685 байт — **верно** (8 astral-символов дают разницу с UTF-16). **ОК** |
| R-1: сбой чтения мог маскироваться пустым экспортом | `www/js/audit.js:143-147`, `www/index.html:379-398`, `1268-1272`; тест `test/audit.test.js:220-231` | `readAuditLogs` пробрасывает; `buildExport` делает `throw`; catch кнопки даёт toast + `EXPORT_AUDIT result:error`. **ОК**; гейтом не покрыто → **TD-DEV-12** |
| R-2: `counts.errors` мог считать только `type:'ERROR'` | `www/js/audit.js:178-180,192`; тест `181-195`; артефакт `counts {20,4,4}` | `errors = type==='ERROR' || result==='error'`, `failed` отдельно. **ОК** |
| R-6: `revokeObjectURL` мог остаться синхронным | `Select-String createObjectURL|revokeObjectURL`; `www/index.html:1320,1330` | Единственная пара — 1320/1330; отзыв в `setTimeout(...,1000)` внутри `try/catch`. **ОК** (факт на iOS/Android — только телефонный тест, `[UNVERIFIED]`, 002b) |
| R-7: результат `fallback.push` мог игнорироваться | `www/index.html:314-321,343-357`; `www/js/audit.js:229-241,279-281`; тест `325-340` | `queueEvent` возвращает `push`, warn один раз (`pushWarned`), `lost()` считается. **ОК**; `lost` завышается при `write=false` → **TD-DEV-11** |
| R-10: `flush` мог удалять до записи | `www/js/audit.js:288-311`; тест `342-360` | `peek → await addLog → shift`; тест проверяет, что на момент `addLog` событие ещё в очереди. **ОК** (успешная ветка); сбойная ветка делает `shift` до `restore` → **TD-DEV-10** |
| R-11: pending могли не попадать в выгрузку / не дедуплицироваться | `www/js/audit.js:152-168,181-194`; `www/index.html:389-397`; тест `197-218` | pending подмешиваются, дедуп по непустому `eventId`, копия из БД выигрывает. **ОК**; `pending` считается до дедупа → **TD-DEV-11** |
| F-11: не осталось ли `DB.addLog` до `init` | `DB.isReady` 267; `Audit.log` 343-346; `APP_START` 1616-1626 после `DB.init` 1604; `flush` 1627; артефакт `consoleErrors []` | До готовности БД — только `queueEvent`; `APP_START` после `init`, затем `flush`; консоль чистая. **ОК** |
| Прямые `DB.addLog` вне `Audit` | `Select-String 'DB\.addLog'` | Только 348 (`Audit.log`) и 374 (`Audit.flush`), оба внутри `Audit`. **ОК** |
| Скоуп: не переписаны ли `Monitor`/`renderNote`/`renderTab`/`WordLearningService`/`resetToDefault`/`clearAll`/`planImport`/`mergeAll` | `git diff --no-index` + `python difflib`; чтение всех строк, начинающихся с `-` | 35 хунков, +284/−31 (difflib; git даёт +282/−29 — инструменты по-разному считают строки, на вывод не влияет). Все удалённые строки — замена `DB.addLog`/`console.error` на `Audit.log/error`, добавление событий (`UNDO_DELETE`, `APP_HIDDEN/RESUME`) или отложенный `revoke`; тел функций нет. **ОК** |
| `renderTab` в `importAll` — не новый ли дефект | `www/index.html:1451`; grep в `before/AUDIT-001/index.html` | Строка `if (typeof renderTab === 'function')` уже была в baseline (1247), на module scope `renderTab` недостижим. Pre-existing → **002c** |
| Новые типы событий не фильтруются | `types` 1205 — 5 значений; `tagClass` 1225; детали 1228-1230 | `ERROR/UI/APP_*/EXPORT_AUDIT/BRANCH_CHANGE` видны только в `ALL`, тег `reopen`, `noteId` пустой. R-3 → **002c** |
| R-9: дубль гарда — внесён картой? | Строки 880/882; hunk `startEdit` в diff | Второй `if (!el) return;` добавлен вместе с `Audit.log` — мёртвая строка, внесена этой картой. Несущественно, убрать при касании (002c) |
| Журнал мог быть не отсортирован | Парсинг 19 JSON-строк, проверка монотонности `logged_at` | 19 записей, монотонно; для AUDIT-001 порядок `coder → reviewer 1 → coder-fix → reviewer 2`. **ОК по порядку** |
| Метки времени журнала соответствуют факту? | Сравнил `logged_at` с mtime отчётов и системным временем (00:22 +03) | **Нет**: AUDIT-001 — журнал 02:40/02:55/03:10/03:35, mtime 00:05/00:12/00:17/00:20; смещение +1…+3 ч → **TD-DEV-9** |
| Re-review мог менять код | `Get-FileHash` + mtime | `index.html` `FD4DF2D9…D008`, `audit.js` `EA607EB3…3170`; mtime 00:15–00:16 < rereview 00:20:52. **ОК** |
| Первое ревью заявило «42 хунка, −30/+264» — воспроизводимо? | Поиск pre-fix состояния `index.html` | Промежуточный файл не сохранён, есть только inline 67 419 байт и `appHash 9b7d78` в артефакте. **`[UNVERIFIED]`** → **TD-DEV-13** |
| Гейт проверяет counts у `APP_START`? | `gate-audit-001-expr.js:33-36` читает `event.counts`; код пишет `details.counts` (1620-1626); в артефакте `last` без `counts` | **Не проверяет**: шаг проходит по `starts.length >= 1`. Оценка DoD-1 опирается на код/тесты → **TD-DEV-12** |
| Счётчики `events 20 / errors 4` не дублируют ли логирование | Арифметика: первый гейт 13 событий/2 ошибки + второй прогон 7 событий | 13+7=20; +1 `APP_START`, +2 `ERROR`, +2 `UI`, +1 `EXPORT_AUDIT`, +1 `APP_RESUME` — сходится, дублей на загрузку нет. **ОК** |
| `AUD-001` и `AUDIT-001` — не одна ли карта дважды | `card_id` в журнале + старый отчёт `AUD-001-auditor.md` | `AUD-001` — «вкладки монитора», `AUDIT-001` — аудит; разные карты, не дубль. **ОК** |
| Snapshot `4690367F` без аудита — потеря фичи? | `Get-FileHash`; сравнение с `before/AUD-002a` | Snapshot равен baseline 002a (до аудита); карта `AUD-001` — вкладки. Потери фичи нет. **ОК** |
| `deviceId` при заблокированном `localStorage` | `www/js/audit.js:45-58`; тест `251-254` | UUID остаётся только в памяти на сессию — постоянство id не выполняется в этом режиме. Осознанная деградация, не блокер → 002d/наблюдение |

## 1. Вердикт

**APPROVE.**

DoD `M2-AUDIT-001` выполнен: `APP_START` после `DB.init` с мета/counts; действия идут через `Audit.log`; window/promise и явные catch дают `ERROR` с контекстом; «Скачать аудит» отдаёт валидный JSON с мета и событиями; «Копировать» имеет clipboard → share → textarea; fallback-очередь и `flush` реализованы; текст ≤100; скоуп соблюдён. Все шесть замечаний фикса (R-1/R-2/R-6/R-7/R-10/R-11) закрыты кодом, тестами и пробами; `npm test` 203/203, `test/audit.test.js` 32/32, оба `node --check` — exit 0, `appHash` совпадает с текущим `www/index.html`, гейт 10/10, `consoleErrors: []`.

Блокирующих дефектов уровня 1/2 в коде нет. Остатки — L3: пять новых TD (9–13) касаются учёта времени в журнале, узкого окна `flush`, метрик `pending/lost`, покрытия интеграционным тестом/гейтом и точности отчётов; остальные остатки отнесены к 002c/002d. Вердикт ревьюера не переписываю: он подтверждён фактами, а его пере-ревью реально проверяло фикс и не меняло код.

## 2. Проверки

| # | Команда / проверка | Ожидание | Факт | PASS/FAIL |
|---|---|---|---|---|
| 1 | `npm test` | `# fail 0` | `# tests 203`, `# pass 203`, `# fail 0`, `duration_ms 756.9717` | PASS |
| 2 | `node --test test/audit.test.js` | 32, fail 0 | `# tests 32`, `# pass 32`, `# fail 0`, `duration_ms 174.6261` | PASS |
| 3 | `node --check www/js/audit.js` | exit 0 | exit 0 | PASS |
| 4 | Извлечение inline по маркерам → `C:\Temp\opencode\aud001-aud-inline.mjs`; `node --check` | exit 0 | 65 902 UTF-16 / 65 894 code points / 68 685 байт; exit 0 | PASS |
| 5 | `Get-FileHash -Algorithm SHA256 www/index.html` vs `appHash` | совпадение | `FD4DF2D9…D008` = `sha256:fd4df2d9…d008` | PASS |
| 6 | Свежесть кода относительно гейта (mtime) | исходники старше артефакта | 00:16:09 / 00:15:46 / 00:15:56 < 00:17:32 | PASS |
| 7 | `.runs/M2/artifacts/AUDIT-001/browser-gate-fixed.json` (не перезапускался) | 10/10, консоль чистая | `stepCount 10`, `passCount 10`, `ok true`, `errors []`, `consoleErrors []`; `events 20`, `counts {20,4,4}` | PASS |
| 8 | `Select-String 'DB\.addLog' www/index.html` | только внутри `Audit` | 348, 374 | PASS |
| 9 | Diff `before/AUDIT-001/index.html` → `www/index.html` | только аудит-места | 35 хунков, +284/−31 (difflib); все `-`-строки — замена логов; переписываний нет | PASS |
| 10 | F-11: порядок `queue → APP_START → flush` | очередь до init, flush после | `Audit.log` 343-346; `APP_START` 1616-1626 после `DB.init` 1604; `flush` 1627; артефакт `consoleErrors []` | PASS |
| 11 | R-1: сбой чтения не маскируется | throw + toast/EXPORT_AUDIT error | `readAuditLogs` 143-147; `buildExport` 379-398; catch 1268-1272; тест 220-231 | PASS (гейт не покрывает — TD-12) |
| 12 | R-2: counts errors/failed | `result:error` учитывается | 178-180,192; тест 181-195; артефакт 20/4/4 | PASS |
| 13 | R-6: отложенный `revokeObjectURL` | `setTimeout` | 1330, `setTimeout(...,1000)`; синхронного нет | PASS (устройство — `[UNVERIFIED]`) |
| 14 | R-7: проверка `push`, warn, `lost` | да | 314-321,343-357; `lost()` 279-281; тест 325-340 | PASS |
| 15 | R-10: запись до удаления | `peek → addLog → shift` | 288-311; тест 342-360; сбойная ветка — TD-10 | PASS (успешная ветка) |
| 16 | R-11: pending + дедуп | события в выгрузке | 152-168,181-194; `index.html:389-397`; тест 197-218 | PASS (pending до дедупа — TD-11) |
| 17 | Re-review не менял код | те же SHA-256 | `FD4DF2D9…D008`, `EA607EB3…3170`; mtime до rereview | PASS |
| 18 | Журнал: валидность и порядок | 19 записей, монотонно | 19, `monotonic true`; AUDIT-001: coder → reviewer 1 → coder-fix → reviewer 2 | PASS (метки — TD-9) |
| 19 | Утверждения отчётов | без ложных | числа тестов/SHA/гейта совпали; ложный inline 65 757 в fix-отчёте → TD-13; pre-fix diff `[UNVERIFIED]` | PASS с TD-13 |
| 20 | Гейт: `details.counts` у `APP_START` | проверяется | Читает `event.counts`; в артефакте `last` без counts; шаг проходит по `count>=1` | **FAIL (только доказательство)** → TD-12 |

## 3. DoD карты

| # | Требование | Факт | PASS/FAIL |
|---|---|---|---|
| 1 | `APP_START` с sessionId/deviceId/appVersion/UA/counts после `DB.init` | 1616-1626, мета из `makeEvent` (`audit.js:84-97`); артефакт: sessionId/deviceId/appVersion есть | PASS (counts в артефакте не проверены — TD-12) |
| 2 | Все действия через `Audit.log` (CREATE/COMPLETE/REOPEN/EDIT/DELETE/RESTORE/UNDO_DELETE/BRANCH_CHANGE/CORRECT/IMPORT/EXPORT/EXPORT_AUDIT/UI) | 28 вызовов; `DB.addLog` только 348/374 | PASS |
| 3 | window.onerror и unhandledrejection → `ERROR`, проверено инъекцией | 1588-1594; артефакт `contexts ['window','promise']`; `audit-export-has-errors` pass | PASS |
| 4 | Ошибки DB/import/export/render с контекстом | 28 `Audit.error`; catch-точки в DB/render/import/export/note | PASS (гейт — только export happy-path, TD-12) |
| 5 | «Скачать аудит» — валидный JSON с мета; «Копировать» — fallback | 1258-1273; gate парсит Blob: format/version/events/meta; copy 1274-1305 (clipboard→share→textarea) | PASS (copy в браузере не проверялась — TD-12) |
| 6 | Fallback-очередь не теряет события, при следующем старте в БД | ring 200 + `flushAuditQueue`; тесты queue/flush; интеграционного теста нет | PASS (окно сбойной ветки — TD-10; тест — TD-12) |
| 7 | `npm test` зелёный; гейт: инъекция ошибки → ERROR в БД и JSON | 203/203; гейт 10/10, `consoleErrors []` | PASS |
| 8 | Скоуп: `Monitor`/`renderNote`/`renderTab` не переписаны, CSS минимальный | diff 35 хунков — только лог/кнопки/`showAuditTextarea`/`.audit-json`; тела не менялись | PASS |

### F-11 отдельно

- `Audit.log` (`www/index.html:339-360`): при `!DB.isReady()` — только `queueEvent(ev)` (343-346), `DB.addLog` не вызывается.
- `DB.init()` 1604 → `APP_START` 1616-1626 → `await Audit.flush()` 1627; `flushAuditQueue` пишет по одному событию и удаляет только после успеха.
- Артефакт: `consoleErrors: []`, шаг `no-audit-internal-errors` = 0, в журнале нет `[audit] DB addLog failed: DB not initialized`.
- Ограничение: шаг гейта смотрит ERROR-события в БД, а не `consoleErrors`; чистая консоль подтверждается полем артефакта `consoleErrors: []`, а не этим шагом (TD-12).

## 4. Закрытие R-1/R-2/R-6/R-7/R-10/R-11

| # | Требование | Доказательство | PASS/FAIL |
|---|---|---|---|
| **R-1** | Сбой чтения не маскируется пустым экспортом | `audit.js:143-147` (`throw`), `index.html:379-398` (`console.error` + `throw`), `1258-1272` (catch → `Audit.error` + `EXPORT_AUDIT result:error` + toast); тест `220-231` (`assert.rejects`) | **PASS** |
| **R-2** | `counts.errors` включает `result:'error'`, `failed` отдельно | `audit.js:178-180,192`; тест `181-195` (`{1,1,1}`, `{4,2,2}`); артефакт `{20,4,4}` | **PASS** |
| **R-6** | `downloadJSON` отзывает URL через `setTimeout` | `index.html:1330`; синхронного `revoke` нет; общий хелпер используется всеми экспортами | **PASS** (синтаксис; устройство — 002b) |
| **R-7** | `fallback.push` проверяется, warn один раз, `lost` в мета | `index.html:314-321,343-357`; `audit.js:204,229-241,279-281`; тест `325-340`; `index.html:396` | **PASS** (завышение `lost` — TD-11) |
| **R-10** | Запись до удаления; сбойные возвращаются; API `snapshot/peek/shift/restore` | `audit.js:246-274,288-311`; тесты `304-323,342-360,362-377,379-391` | **PASS** (окно сбойной ветки — TD-10) |
| **R-11** | pending в выгрузке, дедуп по `eventId`, `pending/lost` в мета, тост | `audit.js:152-168,181-194`; `index.html:389-397,1262-1267`; тесты `197-218` | **PASS** (`pending` до дедупа — TD-11) |

## 5. Скоуп

`python difflib` (и `git diff --no-index`) от `before/AUDIT-001/index.html` к текущему: **35 хунков, +284/−31** (`git` показывает +282/−29; инструменты по-разному считают строки, смысл тот же). Все строки с `-` — это `DB.addLog(...)`/`console.error(...)`, заменённые на `Audit.log/error`; добавление событий `UNDO_DELETE`/`APP_HIDDEN`/`APP_RESUME` вместо однострочных обработчиков; сохранение `id` до `hideGirl()` в `undoDelete`; отложенный `URL.revokeObjectURL(url)`. Добавлены: `.audit-json`, импорт `audit.js`, `APP_VERSION`, блок `Audit` (302-406), `Audit.log/error` в существующих catch, кнопки/обработчики аудита, `showAuditTextarea`, init/глобальные обработчики.

Не переписаны: `WordLearningService` (408-455) — 0 хунков; `renderNote` — 0 хунков; `renderTab` — только `catch` 1041-1044; `attachNoteHandlers` — 0; `resetToDefault` — только `Audit.error` в seed-catch (1473) и общем catch (1479), `DB.clearAll` (279-287) не менялся; `planImport`/`mergeAll` — не менялись, `mergeAll` по-прежнему вызывает `applyMergePlan`; `Monitor.renderOverview/Notes/Learning` — тела без изменений (только `Audit.log/error` в catch и футер `renderLogs`).

## 6. Техдолги

Зарегистрированы в `docs/PROBLEMS_REGISTER.md` (проверены на дубли; предыдущий максимум — `TD-DEV-8`):

1. **TD-DEV-9 (MEDIUM)** — журнал: `logged_at` в будущем относительно системного времени/mtime (записи 9–19), порядок верный, но метки как доказательство недостоверны.
2. **TD-DEV-10 (LOW)** — `flushAuditQueue`: сбойная ветка удаляет событие до `restore`, возможны потеря/дубли при отказе `localStorage`.
3. **TD-DEV-11 (LOW)** — `pending` считается до дедупа, `lost` завышается при неудачной записи.
4. **TD-DEV-12 (MEDIUM)** — нет интеграционного теста `Audit.log → fallback → flush → DB`; R-1 не покрыт гейтом; гейт не проверяет `details.counts`/`consoleErrors`/«Копировать».
5. **TD-DEV-13 (LOW)** — ложный inline 65 757 в fix-отчёте, смещения строк, несохранённый pre-fix снапшот (diff первого ревью `[UNVERIFIED]`).

## 7. Остатки и решения

| Остаток | Решение | Почему |
|---|---|---|
| R-3 (дубль `CORRECT`+`BRANCH_CHANGE`) | **002c** | Политика журнала/фильтров; reviewer TD 1-2, объём мал, данные не искажаются |
| R-4 (лог до `DB.putNote`) | **002c** (приоритет) | Для аудита важно не утверждать `ok` до коммита; унифицировать с R-3 |
| R-5 (`APP_RESUME` на каждом `pageshow`) | **002c** | Шум в журнале, не ошибка; менять условие на `persisted` |
| R-8 (`ERROR/promise` без `noteId/action`) | **002c** | DoD формально закрыт; не хватает контекста для разбора |
| R-9 (дубль `if (!el) return;` 880/882) | **несущественно** | Мёртвая строка, поведение не меняет; удалить при касании |
| R-12 (смещение строк в отчёте кодера) | **TD-DEV-13** | Документальная точность |
| RR-1 (inline 65 757) | **TD-DEV-13** | Ложное число в fix-отчёте; факт 68 685 байт |
| RR-2 (окно сбойной ветки `flush`) | **TD-DEV-10** | Нарушает абсолютную гарантию «не теряется» |
| RR-3 (`lost` завышается) | **TD-DEV-11** | Метрика вводит в заблуждение |
| RR-4 (`pending` до дедупа) | **TD-DEV-11** | Тост завышает число новых событий |
| RR-5 (R-1 не покрыт гейтом) | **TD-DEV-12** | Ключевой failure-path без интеграционного теста |
| RR-6 (гейт не читает `details.counts`, кумулятивные счётчики) | **TD-DEV-12** | Доказательность DoD-1 |
| `renderTab` в `importAll` недостижим (1451) | **002c** | Pre-existing (baseline 1247), не дефект карты |
| Новые типы не фильтруются | **002c** | R-3; UI-разбор, не потеря данных |
| `classify` пишет DB-сбой как `context:'note'` | **002c** | Размывает контекст DB-ошибок (тот же класс, что R-8) |
| `deviceId` при недоступном `localStorage` | **002d/наблюдение** | Постоянство id не гарантируется, но деградация безопасна и покрыта тестом |
| pending-only экспорт при сбое чтения невозможен | **TD-DEV-12** | Осознанный выбор R-1; данные остаются в очереди |

## 8. НАХОДКИ (эскап-хэтч по 09)

| Уровень | Что нашёл | Что сделал | Где зафиксировано |
|---|---|---|---|
| 1 | — | — | — |
| 2 | `journal.jsonl`: `logged_at` в будущем относительно mtime и системного времени (записи 9–19) | TD-DEV-9 | `PROBLEMS_REGISTER.md`, отчёт §0/§6 |
| 2 | `flushAuditQueue`: удаление сбойного события до `restore`, возможны потеря/дубли | TD-DEV-10 | `PROBLEMS_REGISTER.md`, §0/§6 |
| 2 | `pending`/`lost` недостоверны (до дедупа, завышение при `write=false`) | TD-DEV-11 | `PROBLEMS_REGISTER.md`, §0/§6 |
| 2 | Нет интеграционного теста аудита; R-1/`details.counts`/copy не покрыты гейтом | TD-DEV-12 | `PROBLEMS_REGISTER.md`, §0/§6 |
| 2 | Ложный inline 65 757, смещения строк, несохранённый pre-fix снапшот | TD-DEV-13 | `PROBLEMS_REGISTER.md`, §0/§6 |
| 2 | R-3/R-4/R-5/R-8 — остатки политики журнала; новые типы не фильтруются; `renderTab` в `importAll` недостижим | Отнёс к 002c (без нового TD), чтобы не дублировать scope карты | Отчёт §7; rereview TD 1-2 |
| 3 | — | Конфликта с вердиктом ревьюера нет, эскалация не требуется | — |

## 9. Процессная оценка

**Пайплайн:** `worker → reviewer 1 (APPROVE) → coder-fix (6 L3) → re-review (APPROVE)` соблюдён; фактический порядок подтверждён mtime и содержимым: worker 00:05:08, гейт 00:06:27 (`9b7d78`), reviewer 00:12:37, fix 00:17:10, гейт 00:17:32 (`fd4df2d9`), re-review 00:20:52. Все четыре отчёта существуют; `reviewer.json`/`rereview.json` есть. Браузерный гейт выполнял оркестратор (зона оркестратора по карте), аудитор его не перезапускал.

**Журнал:** 19 валидных JSON-записей, порядок монотонный, последовательность AUDIT-001 правильная. Дефект — метки `logged_at` в будущем (TD-DEV-9); это учётная, не функциональная проблема. Записи аудитора AUDIT-001 пока нет — она появится после этого отчёта.

**Пере-ревью:** реально проверяло фикс — цитирует конкретные строки/тесты, нашло RR-1…RR-6, часть которых я воспроизвёл (RR-2/3/4/6). Код не меняло: SHA-256 `index.html`/`audit.js` те же, mtime исходников раньше отчёта.

**Отклонения/наблюдения:**

- Ревьюер 1 дал `APPROVE` с 12 L3, затем оркестратор добровольно исправил 6 и назначил пере-ревью. Канонический путь 06 §4.13 предполагает re-review после `REQUEST_CHANGES`; здесь цикл строже (APPROVE → фикс → re-review), нарушения нет.
- Ревьюер не зарегистрировал 12 L3 как TD, а перечислил их как «не регистрируются» — отклонение от 05 §4. Я зарегистрировал только 5 существенных новых TD, остальные явно распределил по 002c/002d/«несущественно» (§7), без замалчивания.
- Вердикт-JSON записан в `.runs/M2/reports/`, а не в `HARNESS_ROOT` по 05 §4.5 — это конвенция карт M2 и требование постановки; для всех вердиктов M2 одинаково. Не дефект блока, но расхождение с 05 стоит зафиксировать на уровне процесса.
- Ложное число в fix-отчёте (inline) обнаружено самим пере-ревью — это признак независимой проверки, а не ложного PASS.

## 10. Границы и воспроизводимость

- Код не правился и не мутировался; после всех проверок `www/index.html` = `FD4DF2D9BFCC1FCD3C4A6662764B90B09A8034FCA9DBDBE84036B78F46CDD008`, `www/js/audit.js` = `EA607EB33B44C7CC8E2A0D59E1B2AFE9E584DC5A6333FD3650FF3DD9D5983170`, `test/audit.test.js` = `45858E8878126ED620382FC0BEF8AABB6D54F93C85916E2C210ACEF3C7782F81`.
- Браузерный гейт не перезапускался; доверие к `browser-gate-fixed.json` подтверждено `appHash`, mtime и чтением `gate-audit-001-expr.js`.
- Временные файлы: `C:\Temp\opencode\aud001-aud-inline.mjs` (inline), `C:\Temp\opencode\aud001-auditor-diff.txt` (unified diff), `C:\Temp\opencode\aud001-*.js` (извлечение, статистика, журнал).
- Команды: `npm test`; `node --test test/audit.test.js`; `node --check www/js/audit.js`; `node --check C:\Temp\opencode\aud001-aud-inline.mjs`; `Get-FileHash -Algorithm SHA256`; `git diff --no-index`; `python difflib`; `Select-String`; чтение `browser-gate-fixed.json`, `gate-audit-001-expr.js`, `journal.jsonl`, `PROBLEMS_REGISTER.md`.
