# AUD-002b — worker report

Карта: `M2-AUD-002b` — экспорт формат 4 с манифестом, счётчиками, checksum.
Дата: 2026-11-25. Роль: `general` (руки оркестратора). Браузер не проверялся — гейт оркестратора.

## 1. Результат

### Новый `www/js/export-format.js` (~310 строк)

| Функция/Символ | Строки | Суть |
|---|---|---|
| `sha256(message)` | 14–100 | Чистый JS SHA-256 по FIPS 180‑4, Uint8Array → hex, без `crypto.subtle` |
| `canonicalJson(data)` | 112–141 | Ключи code-unit sort, массивы как есть, `undefined` пропущен, `NaN/Infinity` reject, `-0→0`, без normalize |
| `checksum(data)` | 149–153 | `sha256(canonicalJson)`, префикс `sha256:` |
| `buildExport(opts)` | 160–223 | Манифест формата 4: mode, sections, counts, checksum, data |
| `validateExport(data)` | 229–323 | Валидация импортируемого файла: формат/версия/sections/counts/checksum; formatVersion 3 — легаси |
| `computeFileHash(fileBytes, exportId)` | 329–333 | SHA-256 байтов файла + exportId |
| `CURRENT_SCHEMA_VERSION` | 8 | `4` |
| `SUPPORTED_SCHEMA_VERSIONS` | 9 | `[3, 4]` |

### Изменённый `www/js/import.js` (1 изменение)

| Что | Строки | Суть |
|---|---|---|
| `validateImport` → `content` | 3 замены | Внутреннее имя `sections` переименовано в `content`, чтобы не путать с манифестом |

### Изменённый `www/sw.js` (1 изменение)

| Что | Строки | Суть |
|---|---|---|
| ASSETS + `./js/export-format.js` | 24 | Новый модуль в кэш SW |

### Изменённый `www/index.html` (8 изменений)

| Что | Строки | Суть |
|---|---|---|
| Импорт `buildExport, validateExport, computeFileHash` | 259 | Новый модуль |
| `exportAll` | 1504-1520 | `buildExport({mode:'full', dbSnapshot})` вместо ручного JSON |
| `exportNotes` | 1637-1644 | `buildExport({mode:'notes'})` |
| `exportLearning` | 1646-1659 | `buildExport({mode:'learning'})` |
| `exportLogs` | 1661-1668 | `buildExport({mode:'logs'})` |
| `importAll` | 1522-1613 | `validateExport` для формата 4 + `validateImport` fallback; `computeFileHash` для IMPORT-события; checksum confirm |
| `downloadJSON` | 1470-1484 | `setTimeout(revokeObjectURL, 1000)` (было 0, теперь по рекомендации F-7) |
| `getSnapshot` | 299-303 | Уже был — не менялся |

### Новый `test/export-format.test.js` (30 тестов)

| Блок | Тесты |
|---|---|
| canonicalJson | 8 |
| sha256 | 3 |
| checksum | 3 |
| buildExport | 6 |
| validateExport | 7 |
| computeFileHash | 4 |

## 2. Проверки

| Проверка | Команда | Ожидание | Факт | PASS/FAIL |
|---|---|---|---|---|
| Тесты проекта | `npm test` | `# fail 0` | `# tests 272`, `# pass 272`, `# fail 0` | PASS |
| Синтаксис модуля экспорта | `node --check www/js/export-format.js` | exit 0 | exit 0 | PASS |
| Синтаксис модуля импорта | `node --check www/js/import.js` | exit 0 | exit 0 | PASS |
| Синтаксис sw.js | `node --check www/sw.js` | exit 0 | exit 0 | PASS |
| Тесты экспорта | `node --test test/export-format.test.js` | 30/30 | 30/30 | PASS |
| Браузерный сценарий | — | гейт оркестратора | не проверено | N/A |

## 3. Техдолги (не регистрировались)

1. `downloadJSON` уже использует `setTimeout(revokeObjectURL, 1000)` — соответствует рекомендации F-7.
2. `importAll` теперь проверяет и `validateExport`, и `validateImport` — двойная страховка.
3. SHA-256 fallback реализован — для LAN-http (F-3) checksum будет вычисляться, хоть и медленнее native.

## 4. НАХОДКИ (09)

- **L3-4.** `getSnapshot` уже существовал в `idb.js` (AUD-002a-fix2), изменений не потребовалось.
- **L3-5.** `importAll` теперь требует `file.arrayBuffer()` + `TextDecoder.decode()` для вычисления `fileHash` (байты файла). Это замена `file.text()`, изменён порядок чтения файла.
- **L3-6.** Для легаси-файлов (formatVersion 3) `validateExport` принимает данные с верхнего уровня, для формата 4 — из `data`. `importAll` делает последовательную проверку: сначала манифест, при ошибке — `validateImport`.

Критических (уровень 1) и существенных (уровень 2) находок не было.

## 5. Неопределённости

Блокирующих неопределённостей нет.