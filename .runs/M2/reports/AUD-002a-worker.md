# AUD-002a — worker report

Карта: `M2-AUD-002a` — безопасный импорт: валидация, слияние, атомарность.
Дата: 2026-11-23. Роль: `general` (руки оркестратора). Браузер не проверялся — гейт оркестратора.

## 1. Результат

### Новый `www/js/import.js` (406 строк)

| Что | Строки |
|---|---|
| `CURRENT_VERSION`, `CURRENT_SCHEMA_VERSION` | 6–7 |
| `validateImport(input)` — чистый валидатор, старый и новый формат, errors/warnings/sections/counts | 56–213 |
| `computeMetaFromEvidence(evidenceRows, existingMeta)` — пороги `recomputeMeta` без БД | 220–257 |
| `planImport(current, incoming)` — upsert заметок, max-слияние обучения, пересчёт meta, дедуп логов, `stats` | 263–405 |

Ключевые решения внутри модуля:

- `validateImport` принимает новый формат `{data:{...}}` и старый верхнеуровневый; `logs` — алиас `training_log` с warning.
- `branch: ''` — валидный ключ evidence, не даёт warning; `branch:null`/отсутствие — error; неизвестные `branch`/`branchSource` — warning.
- `branchConfidence` (F1) проверяется как конечное число, строка `'0.9'` — error.
- Заметки валидируются по `id`, `text.trim()`, `createdAt`, `completedAt/reopenedAt/dueAt/deletedAt` (`null|число`), `branchConfidence`.
- `planImport` не мутирует входы; evidence сливается по ключу `stem + '\u0000' + branch`, `evidence/distinctNotes/lastSeenAt = max`, `userCurated` — ИЛИ.
- `word_meta` не принимается на веру: `state`/`distinctNotes` пересчитываются по объединённым evidence; `stateChanges` фиксирует реальные переходы существующих meta-строк.
- Логи: дедуп по `eventId`, иначе по `id`, иначе append; исходный `id` сохраняется, если целое `>= 0`; при конфликте `id` с другим `eventId` id снимается.
- `stats`: `notesAdded/Updated/Unchanged`, `evidenceAdded/Updated/Unchanged`, `metaRecomputed`, `logsAdded`, `stateChanges`, `legacyEvidence`.

### Новый `test/import.test.js` (530 строк, 59 тестов)

| Блок | Строки | Тесты |
|---|---|---|
| Валидация | 41–228 | 29 |
| Слияние заметок | 232–259 | 2 |
| Слияние evidence | 263–327 | 6 |
| Слияние meta/state | 331–389 | 8 |
| Слияние журнала | 393–431 | 7 |
| Границы, чистота, идемпотентность | 435–499 | 5 |
| `computeMetaFromEvidence` | 503–529 | 4 |

### `www/js/constants.js`

| Что | Строки |
|---|---|
| `export const BRANCH_SOURCES = Object.freeze([...])` — шесть значений: `SEED`, `NONE`, `LEARNED_CONFIRMED`, `LEARNED_PROVISIONAL`, `TIME_FALLBACK`, `USER_CORRECTED` | 47–54 |

### `www/index.html`

| Что | Строки | Суть |
|---|---|---|
| Импорт функций | 235 | `import { validateImport, planImport } from './js/import.js'` |
| `DB.promTx` | 239–248 | `req.onerror` → `req.error || tx.error || new Error('Request failed')`; `tx.onerror` → `tx.error || new Error('Transaction failed')`; `tx.onabort` → `tx.error || new Error('Transaction aborted')`. `null` больше не реджектится |
| `DB.mergeAll(plan)` | 290–312 | Одна `readwrite`-транзакция по 4 store; синхронные циклы без `await`; `catch` → синхронный `tx.abort()` → `throw`; результат `promTx(tx, notes.count())`, `0` — валидный результат |
| `importAll` | 1194–1263 | parse → `validateImport` → errors/warnings confirm → `Promise.all` текущих данных → `planImport` → сводка confirm → `IMPORT`-событие → `DB.mergeAll` → `loadNotes/render/renderTab`/toast; сбой → toast + best-effort `IMPORT result:error`; `DB.clearAll` не вызывается |

`DB.clearAll` (строки 280–288) и `resetToDefault` (1214+) не изменялись. `Monitor` кроме тела `importAll` не тронут. `renderNote`, `renderTab`, CSS, `WordLearningService` не тронуты.

## 2. Проверки

| Проверка | Команда | Ожидание | Факт | PASS/FAIL |
|---|---|---|---|---|
| Тесты проекта | `npm test` (в `C:\Users\Arhys\Desktop\приложение блокнот`) | `# fail 0` | `# tests 153`, `# pass 153`, `# fail 0` | PASS |
| Синтаксис модуля импорта | `node --check www/js/import.js` | exit 0 | exit 0 | PASS |
| Синтаксис inline-модуля | извлечение между `<script type="module">` и `</script>` в `C:\Temp\opencode\app-check-002a.mjs`, затем `node --check` | exit 0 | извлечено 57 326 байт; exit 0 | PASS |
| `clearAll` не в импорте | `Select-String -Pattern 'DB\.clearAll' www/index.html` | только `resetToDefault` | единственное совпадение — строка 1268 (`resetToDefault`); в `importAll` (1194–1263) вызовов нет | PASS |
| `BRANCH_SOURCES` | чтение `www/js/constants.js` | ровно шесть значений | стр. 47–54, шесть значений | PASS |
| Браузерный сценарий | — | гейт оркестратора | не проверено в браузере | N/A |

## 3. Техдолги (не регистрировались)

1. `DB.mergeAll` переписывает весь план (все заметки/evidence/meta/логи), а не дельту. Для текущих объёмов приемлемо, но при росте журнала это O(n) на каждый импорт.
2. `counts` в событии `IMPORT` содержит `plan.stats` целиком, включая `stateChanges`; запись журнала может разрастаться. Карта 002c может уплощить.
3. `checksum` не проверяется — по карте это 002b.
4. При отказе на parse/`validateImport` событие `IMPORT result:error` не пишется (только toast). Дизайн §7.1 допускает оба варианта; решение оставить 002c.
5. `stateChanges` не содержит `reason` (дизайн §7.6 упоминает `{stem, from, to, reason}`); в 002a оставлено `{stem, from, to}` по тех-карте.
6. Max-политика для легаси-evidence без провенанса — сознательно до M3; объединение по `noteCounts`/`corrections` не делалось (за границей карты).
7. Если в файле одновременно `logs` и `training_log`, приоритет у `training_log`, `logs` только warning. Поведение не задано картой; стоит зафиксировать тестом в 002b.
8. `planImport` включает в пересчёт meta-stems, пришедшие только из `incoming.meta` (см. находку L3-1), чтобы не терять `userCurated` по §7.6. Формулировка карты говорит только о «текущих meta и слитых evidence».

## 4. НАХОДКИ (09)

- **L3-1.** Карта: meta пересчитывается для «объединения текущих meta и слитых evidence». Дизайн §7.6: `word_meta` без evidence — сирота, `state:'CANDIDATE'`, `userCurated` по ИЛИ, строка сохраняется. Реализовано расширение: в объединение включены также stems только из `incoming.meta`, иначе импорт `word_meta` терял бы ручную метку. Уровень 3, не блокирует.
- **L3-2.** `stats.stateChanges` фиксирует только переходы существующих meta-строк. Для новой meta-строки «from» нет, запись не создаётся. Уровень 3.
- **L3-3.** Дубли `(stem,branch)`/`stem` в файле: warning + last-wins при слиянии (соответствует `put`). Уровень 3, согласовано с F5 ресерчера.

Критических (уровень 1) и существенных (уровень 2) находок не было.

## 5. Неопределённости

Блокирующих неопределённостей нет. Спорные трактовки зафиксированы в §3 (п. 7, 8) и §4 (L3-1…L3-3); они не мешают выполнению DoD карты.
