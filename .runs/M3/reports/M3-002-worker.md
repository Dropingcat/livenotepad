# M3-002 Worker Report

**Дата:** 2026-11-26  
**Карта:** M3-002 — JSONL-экспорт обучения + пополнение биграмм  
**Статус:** DONE

---

## Выполненная работа

### 1. JSONL-экспорт обучения
- **Файл:** `www/index.html`
- Добавлена кнопка «⬇ Экспорт JSONL» во вкладке «Обучение» монитора
- Функция `exportLearningJSONL()`:
  - Читает `DB.getAllEvidence()` и `DB.getAllMeta()`, объединяет по `stem`
  - Каждая строка — валидный JSON с полями: `ts`, `type`, `stem`, `branch`, `evidence`, `distinctNotes`, `noteIds`, `lastSeenAt`, `state`, `userCurated`
  - Выгрузка через Blob с типом `application/jsonl`, имя `livenotepad-learning-jsonl-{timestamp}.jsonl`
  - Логирование через `Audit.log`

### 2. Пополнение `SEEDS_DATA.bigrams`
- **Файл:** `www/js/classifier.js`
- `rabota`: +5 биграмм (`проверить почта`, `согласовать бюджет`, `подготовить презентация`, `написать письмо`, `отправить отчёт`)
- `byt`: +5 биграмм (`сходить магазин`, `купить продукт`, `оплатить счёт`, `помыть посуда`, `вынести мусор`)
- `ljudi`: +4 биграммы (`купить подарок`, `пригласить гости`, `навестить бабушка`, `поздравить друг`)
- `zdorovie`: +4 биграммы (`сдать кровь`, `записаться массаж`, `купить витамины`, `пройти осмотр`)
- `ucheba`: +4 биграммы (`сдать сессия`, `подготовить доклад`, `написать курсовой`, `посетить лекция`)

### 3. Тесты
- **Новый файл:** `test/classifier.test.js`
  - Проверяет наличие каждой новой биграммы в `SEEDS_DATA.bigrams`
  - Проверяет классификацию `SeedsClassifier.classify` для одной биграммы на каждую ветку
- **Расширен:** `test/export-format.test.js`
  - `JSONL: каждая строка — валидный JSON с нужными полями` — проверяет структуру JSONL-строк, слияние с meta, типы полей
  - `JSONL: evidence без meta — CANDIDATE, userCurated false` — проверяет fallback для записей без meta

### 4. Проверки
- `npm test`: **336/336 pass, 0 fail** ✓
- `node --check www/js/classifier.js`: чисто ✓
- `node --check www/js/export-format.js`: чисто ✓
- `node --check www/js/idb.js`: чисто ✓

---

## Затронутые файлы (4)

| Файл | Изменение |
|------|-----------|
| `www/js/classifier.js` | Добавлены 22 новые биграммы в `SEEDS_DATA.bigrams` |
| `www/index.html` | Добавлена кнопка «⬇ Экспорт JSONL» и функция `exportLearningJSONL` |
| `test/classifier.test.js` | **Новый файл** — тесты биграмм и классификации |
| `test/export-format.test.js` | Добавлены 2 теста JSONL-формата |

## Итог

**WROTE M3-002: 4 файла. npm test: fail 0.**