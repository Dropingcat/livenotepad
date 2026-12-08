# AUD-002b — Review Report

Карта: `M2-AUD-002b` — Экспорт формат 4.
Дата: 2026-11-25. Роль: ревьюер.

---

## 1. Общая оценка

**VERDICT: APPROVE**

Все проверки пройдены. Блокирующих или существенных находок нет.

---

## 2. Проверка DoD (по чеклисту)

### 2.1. `buildExport`
| Проверка | Результат |
|---|---|
| Манифест: `format`, `formatVersion:4`, `schemaVersion:4`, `appVersion`, `exportedAt`, `exportId`, `mode`, `sections`, `counts`, `tuning`, `data`, `checksum` | ✅ Все поля присутствуют |
| `sections` — boolean-карта ключей `notes`, `word_evidence`, `word_meta`, `training_log` | ✅ |
| `counts` — длины `notes`, `evidence`, `meta`, `logs` | ✅ |
| `checksum` — префикс `sha256:`, 71 символ | ✅ (тест + браузерный гейт) |
| Полный (`mode:'full'`) — 4 секции, все `true` | ✅ |
| Частичный (`notes`/`learning`/`logs`) — только присутствующие секции | ✅ |
| `counts[key] === data[key].length` — инвариант | ✅ |
| `mode:'full'` ⇔ ровно 4 секции | ✅ |
| `sections` ⇔ ключи `data` | ✅ |
| `checksum` только по `data` (не по всему манифесту) | ✅ (строка 245) |
| `exportId` — `crypto.randomUUID()` / fallback `getRandomValues` | ✅ (строки 216–225) |

### 2.2. `canonicalJson`
| Проверка | Результат |
|---|---|
| Сортировка ключей в code-unit order | ✅ (тест + код: `keys.sort()`) |
| Массивы без сортировки, как есть | ✅ (тест `[3,1,2]` → `[3,1,2]`) |
| `undefined`-значения пропускаются | ✅ |
| `NaN` → throw | ✅ |
| `Infinity` → throw | ✅ |
| `-0` → `0` | ✅ (`Object.is(value, -0)`) |
| `undefined` в массиве → throw | ✅ (строка 147) |
| Вложенные объекты — рекурсивная сортировка | ✅ |

### 2.3. `sha256` (FIPS 180-4)
| Проверка | Результат |
|---|---|
| Пустая строка → `e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855` | ✅ (NIST вектор) |
| `'abc'` → `ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad` | ✅ (NIST вектор) |
| UTF-8 (русский текст) — 64 hex-символа | ✅ |
| Чистый JS, без `crypto.subtle` | ✅ (FIPS 180-4 реализация) |

### 2.4. `validateExport`
| Проверка | Результат |
|---|---|
| Пустой объект → errors | ✅ |
| Отсутствует `format` → errors | ✅ (строка 271) |
| Неверный `formatVersion` (5) → errors | ✅ (строка 280) |
| `formatVersion: 3` — легаси, errors=0 | ✅ |
| `formatVersion: 4` — корректный → errors=0 | ✅ |
| `schemaVersion: 3` → warning (легаси-схема) | ✅ |
| `schemaVersion: 5` → warning (не из поддерживаемых) | ✅ (строка 287) |
| `sections[key]` не boolean → error | ✅ |
| `counts` не совпадает → error | ✅ (строка 371) |
| `checksum` mismatch → warning, не error | ✅ (строка 380) |
| `checksum` отсутствует → warning | ✅ (строка 386) |
| `mode` неизвестный → warning, не фатально | ✅ (строка 329) |
| Результат назван `content` (не `sections`) | ✅ |

### 2.5. `computeFileHash`
| Проверка | Результат |
|---|---|
| Префикс `sha256:`, длина 71 | ✅ |
| Консистентность (те же входы → тот же хэш) | ✅ |
| Разные файлы → разные хэши | ✅ |
| Разные exportId → разные хэши | ✅ |
| Формат: canonicalJson({fileBytes, exportId}) | ✅ (зафиксирован инвариант) |

### 2.6. Импорт: `validateImport.sections` → `validateImport.content`
| Проверка | Результат |
|---|---|
| Внутреннее имя `sections` заменено на `content` | ✅ (grep: 0 вхождений `\bsections\b` в import.js) |
| `validateImport` не сломан | ✅ (67/67 тестов импорта) |
| `validateExport` использует `content`, а не `sections` | ✅ |
| Адаптер `importAll` корректно читает `manifestValidation.content` | ✅ (строки 1558–1559) |

### 2.7. Инфраструктурные проверки
| Проверка | Команда / Метод | Результат |
|---|---|---|
| `npm test` | 272 теста | ✅ (272 pass, 0 fail) |
| `node --check www/js/export-format.js` | exit 0 | ✅ |
| `node --check www/js/import.js` | exit 0 | ✅ |
| `node --check www/sw.js` | exit 0 | ✅ |
| Тесты экспорта | 30/30 | ✅ |
| Тесты импорта | 67/67 | ✅ |
| Браузерный гейт | `.runs/M2/artifacts/AUD-002b/browser-gate.json` | ✅ (10/10, consoleErrors []]) |
| Инлайн-модуль | `<script type="module">` на строке 246, импорт `export-format.js` | ✅ |

### 2.8. Скоуп (diff)
| Файл | Статус | Ожидается? |
|---|---|---|
| `www/js/export-format.js` | (новый) | ✅ |
| `test/export-format.test.js` | (новый) | ✅ |
| `www/index.html` | изменён | ✅ (8 изменений) |
| `www/js/import.js` | изменён | ✅ (rename `sections`→`content`) |
| `www/sw.js` | изменён | ✅ (ASSETS + `export-format.js`) |
| `test/import.test.js` | изменён | ✅ (адаптация под rename) |
| `extension/` | (новый, в .gitignore) | ⚠ Не относится к карте |

---

## 3. Дополнительные наблюдения

### 3.1. `downloadJSON` — `setTimeout` 1000ms
Соответствует рекомендации F-7: `setTimeout(() => { try { URL.revokeObjectURL(url); } catch (e) { /* ignore */ } }, 1000)`.

### 3.2. `importAll` — двойная валидация
Сначала `validateExport` (формат 4), при ошибке — `validateImport` (старый формат). Корректная defence-in-depth.

### 3.3. `computeFileHash` — `file.arrayBuffer()` + `TextDecoder`
Рабочий отчёт (L3-5) верно отмечает: `file.text()` заменён на `file.arrayBuffer()` + `TextDecoder.decode()`, чтобы сохранить сырые байты для хэша.

### 3.4. SHA-256 чистый JS
Реализован как fallback для LAN HTTP (F-3) — корректно, без внешних зависимостей.

---

## 4. Находки уровня L3 (неблокирующие)

1. **Незначительное дублирование в `computeFileHash`:**
   `Uint8Array` уже приходит от `file.arrayBuffer()`, но функция оборачивает его в `new Uint8Array(fileBytes)`. Это создаёт лишнюю копию. Не влияет на корректность.
   ```js
   // можно просто:
   const fileCanon = canonicalJson({ fileBytes: Array.from(fileBytes), exportId });
   ```
   (уровень L3 — стилистическая рекомендация)

2. **`checksum` дважды вычисляется для `buildExport`:**
   Сначала в самом `buildExport` для `manifest.checksum`, и затем в тесте `buildExport: checksum соответствует data` — второй вызов `checksum(result.data)`. В продакшне не дублируется. (уровень L3 — только тест)

---

## 5. Заключение

Все пункты DoD карты `M2-AUD-002b` выполнены:

- ✅ `buildExport` — полный/частичный, манифест формата 4, checksum
- ✅ `canonicalJson` — сортировка ключей, массивы без сортировки, обработка спецзначений
- ✅ `sha256` — FIPS 180-4, чистый JS, известные векторы
- ✅ `validateExport` — валидация формата 4/3, checksum mismatch → warning
- ✅ `computeFileHash` — консистентный, префикс `sha256:`
- ✅ Импорт не сломан (`sections`→`content`)
- ✅ `npm test` 272/272, `node --check`, браузерный гейт 10/10
- ✅ Скоуп — только ожидаемые файлы

**Находок уровня L1/L2 нет.**
**Блокирующих неопределённостей нет.**

---

**VERDICT AUD-002b: APPROVE. Отчёт: `.runs/M2/reports/AUD-002b-reviewer.md`.**