# M3-LEARN: Обучаемая эвристика классификации

**Дата:** 2026-11-28
**Версия:** v0.4.0 → v0.5.0 (P0)
**Статус:** УТВЕРЖДЕНА

## Цель

Сделать обучение работающим: одна явная правка пользователя = эффект на классификацию.
После P0: ГОСТ больше не классифицируется как `ljudi`, «написать статью» и «дочитать отчёт»
работают через override. 390/390 тестов зелёные.

## Подход

**C — гибрид поэтапно:**
- **P0 (текущий):** явные overrides + toast с undo + аббревиатуры + applyDecay fix
- **P1 (отложен):** статистическое обучение по content-словам, IDF, conflict
- **P2 (отложен):** learned-биграммы, контекст

## Ключевые решения

| Решение | Значение |
|---------|----------|
| Вынос в модуль | `www/js/learning-service.js` |
| Объём P0 | Только overrides (P1/P2 отдельно) |
| Регистр аббревиатур | Сохранять: `a:ГОСТ` ≠ `w:гост` |
| Retire-период | 90 дней (evidence=0 → удалить) |
| Decay для override | Нет (только ручное «Забыть») |
| applyDecay | Исправлен на `Math.max(0, ...)` в P0 |

## Архитектура

### Приоритет сигналов в `classify()`

1. **USER_OVERRIDE** — userCurated=true в meta (макс. приоритет)
2. SEED bigrams — без изменений
3. Learned CONFIRMED — без изменений
4. SEED words/fuzzy — без изменений
5. Learned PROVISIONAL — без изменений
6. TIME_FALLBACK / NONE — без изменений

### Модель данных

- `word_meta.stem` с префиксами: `w:`, `b:`, `a:` (старые без префикса = `w:`)
- `word_meta.userCurated: true` для override
- `word_meta.updatedAt: number` — время последней правки
- evidence для override: обычный инкремент (как в onCorrection)

### Tokenizer.tokens()

Новый метод, не меняющий существующие. Возвращает массив `{ type, value, stem }`:
- Аббревиатуры (`[А-Я]{2,}`): `{ type: 'abbr', stem: 'a:ГОСТ' }`
- Слова: `{ type: 'word', stem: 'w:<стем>' }`

## Файлы (P0)

| Файл | Изменение |
|------|-----------|
| `www/js/learning-service.js` | **Создан** — `UserOverrideService.override()` + `findOverride()` |
| `www/js/stemmer.js` | **Изменён** — добавлен `Tokenizer.tokens()` |
| `www/js/constants.js` | **Изменён** — `BRANCH_SOURCES` + USER_OVERRIDE |
| `www/js/idb.js` | **Изменён** — `applyDecay` → `Math.max(0, ...)` |
| `www/index.html` | **Изменён** — import, classify, Corrections, toast/undo, loadNotes retire, monitor |
| `test/learning.test.js` | **Создан** — тесты override, tokenizer, приоритетов |

## Тест-план

- `Tokenizer.tokens()`: различает аббревиатуры и слова, не ломает существующие
- `UserOverrideService.override()`: пишет evidence + meta с userCurated
- `UserOverrideService.findOverride()`: находит override
- `classify` с override: USER_OVERRIDE возвращается раньше SEED
- `applyDecay` `Math.max(0, ...)`: evidence уходит в 0
- Retire: evidence=0 + >90d → удаляется
- Regression: `npm test` = 390/390 зелёных