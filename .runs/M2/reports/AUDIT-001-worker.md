# AUDIT-001 — worker report

Карта: `M2-AUDIT-001` — аудит действий и ошибок + выгрузка.
Дата: 2026-11-24. Роль: `general` (руки оркестратора). Браузер не проверялся — гейт оркестратора.

## 1. Что сделано

### Новый `www/js/audit.js` (212 строк, чистые функции, `storage` инъектируется)

| Что | Строки |
|---|---|
| Константы `DEFAULT_DEVICE_KEY`, `DEFAULT_FALLBACK_KEY`, `DEFAULT_APP_VERSION`, `AUDIT_FORMAT`, `AUDIT_VERSION`, `LEGACY_FIELDS` | 4–11 |
| `newId()` — UUID v4 через `crypto.randomUUID`, иначе fallback на `getRandomValues`/`Math.random` | 31–39 |
| `createSessionId()` | 41–43 |
| `getOrCreateDeviceId(storage)` — читает/создаёт постоянный UUID, `storage=null`/бросает → id только в памяти | 45–59 |
| `truncateText(text, max=100)` | 61–70 |
| `makeEvent(payload, meta)` — схема `eventId/ts/sessionId/deviceId/type/source/result/appVersion/context/message/stack/details`, legacy-поля верхнего уровня, `details` дополняется `noteId/branch/action/counts`, текст режется до 100 | 72–104 |
| `normalizeError` — Error / строка / объект / null / прочее | 106–122 |
| `errorEvent(context, err, meta)` — `type:'ERROR'`, `result:'error'`, `message`, `stack`, `details.context` | 124–140 |
| `buildAuditExport(events, meta)` — `format/version/exportedAt/appVersion/sessionId/deviceId/userAgent/platform/counts/events`, сортировка по `ts`, `counts.errors` = события `type:'ERROR'` | 142–168 |
| `createFallbackQueue(storage, key, limit=200)` — ring buffer `push/drain/size`, битый JSON, `storage=null`/бросает не роняют | 170–212 |

### Новый `test/audit.test.js` (246 строк, 23 теста)

| Блок | Строки | Тесты |
|---|---|---|
| Хелперы (`fakeStorage`, `throwingStorage`, `META`) | 16–35 | — |
| `makeEvent`: схема, UUID, legacy-поля, details, обрезка текста, `truncateText` | 37–102 | 6 |
| `errorEvent`: Error, строка, объект, объект без message, null | 104–143 | 5 |
| `buildAuditExport`: формат/мета, counts/сортировка, мусор | 146–181 | 3 |
| `getOrCreateDeviceId` + `createSessionId`/`newId` | 183–203 | 4 |
| `createFallbackQueue`: push/drain, limit, null, бросает, битый JSON | 205–246 | 5 |

### `www/index.html`

| Что | Строки | Суть |
|---|---|---|
| Импорт аудита, `APP_VERSION = 'alpha v0.3'` | 238–243 | `makeEvent`, `errorEvent`, `createSessionId`, `getOrCreateDeviceId`, `truncateText`, `buildAuditExport`, `createFallbackQueue`, `DEFAULT_FALLBACK_KEY` |
| `Audit`-обёртка | 302–393 | `meta` (session/device/version), `event`, `log` (не блокирует UI, при `!DB.isReady()` — тихо в fallback, при сбое `addLog` — fallback + `console.error`), `error`, `flush`, `buildExport` (UA/platform), `copy` (JSON-строка) |
| `classify` — ошибка `effectiveBranch` | 449 | `Audit.error('note', …)` |
| `Corrections` | 485–486, 498 | `CORRECT` + `BRANCH_CHANGE` (оба с `from/to`), catch → `Audit.error('db', …)` |
| `addNote` | 562 | `CREATE`, `text: truncateText(trimmed)` |
| `toggleNote` | 578 | `COMPLETE`/`REOPEN` |
| `deleteNote` | 587 | `DELETE` |
| `restoreNote` | 596 | `RESTORE` |
| `undoDelete` | 600–612 | добавлен `UNDO_DELETE` (раньше не логировался), id захватывается до `hideGirl()` |
| `openBranchMenu` / `startEdit` / сохранение правки | 831, 868, 891 | `UI details.action = openBranchMenu/startEdit`; `EDIT` с обрезанным текстом |
| Ошибки ввода | 945, 958 | `Audit.error('note', …)` в hint и addNote |
| `Monitor.open` / `setTab` / `renderTab` | 996, 1013, 1029 | `UI monitorOpen/monitorTab`; catch → `Audit.error('render', …)` |
| Очистка обучения / логов | 1182, 1294 | `Audit.error('db', …)` |
| Вкладка «Логи» | 1227–1228, 1244–1289, 1315–1321 | кнопки «Скачать аудит»/«Копировать»; download → `downloadJSON` → `EXPORT_AUDIT ok`; copy → clipboard → `navigator.share` → textarea fallback, каждое — `EXPORT_AUDIT` с `details.method`; ошибки — `Audit.error('export', …)` + `EXPORT_AUDIT error` |
| CSS | 173 | только `.audit-json` для textarea-fallback |
| `exportAll/exportNotes/exportLearning/exportLogs` | 1344/1346, 1468/1470, 1483/1485, 1492/1494 | `EXPORT ok` с counts/mode после успешной выгрузки; catch → `Audit.error('export', …)` |
| `importAll` | 1363, 1370, 1379–1387, 1419, 1434 | parse/plan/merge catch → `Audit.error('import', …)`; отказ валидации и сбой слияния → `IMPORT result:error`; успех — `plan.logs.push(Audit.event(... IMPORT ok …))`; post-render catch → `Audit.error('render', …)` |
| Сброс | 1453, 1459 | seed catch и общий catch → `Audit.error` (логика сброса не менялась) |
| Полночь | 1530, 1532 | `MIDNIGHT` при состоявшемся rollover; catch → `Audit.error('render', …)` |
| Тик/возврат | 1542, 1550 | `Audit.error('render'/'window', …)` |
| `visibilitychange`/`pageshow` | 1553–1563 | `APP_HIDDEN` при скрытии, `APP_RESUME` при показе (onResume сохранён), `APP_RESUME` на `pageshow` с `details.via/persisted` |
| Глобальные обработчики | 1568–1574 | `error` → `Audit.error('window', …)`; `unhandledrejection` → `Audit.error('promise', …)` |
| Инициализация | 1584–1607, 1630 | после `DB.init`+`loadNotes`: counts (notes/evidence/meta/logs), `APP_START` с version/UA/platform, затем `Audit.flush()`; catch → `Audit.error('db', …)`; seed catch → `Audit.error('note', …)` |

`WordLearningService`-поведение, `DB.clearAll`, `resetToDefault`-логика, `clearAll`, фильтры/поиск логов не менялись. Прямых `DB.addLog` вне `Audit` не осталось (только 336 и 366 — внутри `Audit.log`/`Audit.flush`).

## 2. Проверки

| Проверка | Команда | Ожидание | Факт | PASS/FAIL |
|---|---|---|---|---|
| Тесты проекта | `npm test` | `# fail 0` | `# tests 194`, `# pass 194`, `# fail 0` | PASS |
| Синтаксис модуля аудита | `node --check www/js/audit.js` | exit 0 | exit 0 | PASS |
| Синтаксис inline-модуля по маркерам | извлечение между `<script type="module">` и `</script>` в `C:\Temp\opencode\app-check-audit001.mjs`, затем `node --check` | exit 0 | 67 419 байт; exit 0 | PASS |
| Новые тесты | `node --test test/audit.test.js` | ≥12, fail 0 | `# tests 23`, `# pass 23`, `# fail 0` | PASS |
| Нет прямых `DB.addLog` | `Select-String 'DB\.addLog' www/index.html` | только внутри `Audit` | строки 336, 366 — `Audit.log`/`Audit.flush` | PASS |
| Обрезка текста | тесты `makeEvent`/`truncateText` | ≤100 символов | 100 символов в событии и в `details.text` | PASS |
| Браузерный сценарий (инъекция `throw`/`Promise.reject`, выгрузка) | — | гейт оркестратора | не проверялся в браузере | N/A |

## 3. Техдолги

Не регистрировались (по карте).

## 4. НАХОДКИ (09)

- **L3-1.** Коррекция ветки пишет два события: `CORRECT` (совместимость с `renderLogs`/фильтрами) и `BRANCH_CHANGE` (видимый тип изменения ветки), оба с `noteId/from/to`. Карта допускала совмещение; выбраны два события, чтобы не ломать существующие фильтры. Уровень 3.
- **L3-2.** `counts.errors` в выгрузке считает только события `type:'ERROR'`, а не все `result:'error'` (например, неудачный `IMPORT`/`EXPORT`). Соответствует полю `ERROR` из схемы; если гейту нужно «все ошибки», счётчик придётся расширить. Уровень 3.
- **L3-3.** `Audit.log` намеренно не ждёт записи в БД; список «Логи» сразу после действия может показать событие с задержкой до перерисовки/переоткрытия вкладки. Требование «не блокирует UI» соблюдено. Уровень 3.
- **L3-4.** События до готовности БД (например, `pageshow` при первом запуске) молча кладутся в fallback без `console.error` и переносятся в БД на `APP_START`; это предотвращает ложный console-error на старте. Уровень 3.
- **L3-5.** `pageshow` логирует `APP_RESUME` и при первом запуске (не только при BFCache), поэтому каждый запуск даёт пару `APP_START` + `APP_RESUME` с разными `ts`. Уровень 3.
- **L3-6.** При сбое чтения `DB.getAllLogs()` `Audit.buildExport` отдаёт пустой список событий (best-effort), а не бросает ошибку; кнопка покажет «0 событий». Уровень 3.

Критических (уровень 1) и существенных (уровень 2) находок не было.

## 5. Неопределённости

Блокирующих нет. Спорные трактовки зафиксированы в §4 (L3-1…L3-6); они не мешают DoD карты.
