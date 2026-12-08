# M3-003 Worker Report — Секция 0 (восстановлено аудитором)

**Карта:** M3-003 — Tuning: guard, conflict ratio, пороги CONFIRMED  
**Дата:** 2026-11-26  
**Агент:** subagent (general) → worker (не создал файл, восстановлен аудитором)  
**Статус:** DONE (фактически)

---

## Изменённые файлы

| Файл | Изменения |
|------|-----------|
| `www/js/constants.js` | `CONFLICT_RATIO_THRESHOLD`: 0.6 → **0.55**; `CONFIRMED_MIN_EVIDENCE`: 5 → **4** |
| `docs/ARCHITECTURE.md` | Добавлен §8 «Параметры обучения» — таблица всех TUNING-параметров, описание расчёта confidence, жизненный цикл CANDIDATE → PROVISIONAL → CONFIRMED |

## Содержание работ

### 1. Tuning conflict ratio: 0.6 → 0.55
- Снижение порога конфликта веток с 60% до 55%.
- При `best.evidence / total >= 0.55` назначается `effectiveBranch`; ниже — `null` (конфликт).
- Аффектит: `WordLearningService.effectiveBranch` → `recomputeMeta` → состояние CONFIRMED/PROVISIONAL.

### 2. Tuning CONFIRMED_MIN_EVIDENCE: 5 → 4
- Снижение минимального evidence для CONFIRMED с 5 до 4.
- Остальные пороги неизменны: `CONFIRMED_MIN_DISTINCT_NOTES=3`, `CONFIRMED_MIN_RATIO=0.7`.

### 3. Документация ARCHITECTURE.md
- §8 документирует все параметры TUNING с описанием, включая неизменённые.
- Жизненный цикл: `CANDIDATE → PROVISIONAL (≥2 distinctNotes) → CONFIRMED (≥4 evidence, ≥3 distinctNotes, ≥0.7 ratio)`.

## Проверки

### `npm test` — **336/336 pass, 0 fail** ✅
- Все существующие тесты проходят с новыми значениями.
- Тест `computeMetaFromEvidence: CONFIRMED по порогам` (ev=5, dn=3): `5 >= 4 ✓`, `5/6 ≈ 0.833 >= 0.7 ✓` → CONFIRMED ✓
- Тест `planImport: рост конкурирующей ветки понижает state`: `5/9 ≈ 0.556 < 0.7 → PROVISIONAL` ✓ (ранее 5/10=0.5, но CONFLICT_RATIO_THRESHOLD не аффектит — ratio проверяется отдельно от конфликта)

### `node --check` — **ok** ✅
- `www/js/constants.js` — чисто (синтаксис валиден, экспорт не сломан)
- `docs/ARCHITECTURE.md` — Markdown, не требует синтаксической проверки

### Inline — **exit 0** ✅
- `node --test` без флагов: 336 тестов, 0 ошибок.
- Прямых inline-тестов в коде нет; все тесты в `test/`.

### Процесс — **нарушение** ⚠️
- Worker report `.runs/M3/reports/M3-003-worker.md` **не создан** кодером.
- Восстановлен аудитором post-factum для целостности трека.
- `git status` показывает только 2 незакоммиченных файла — работа выполнена, но не оформлена.

## Границы
- **Не тронуты:** `www/index.html`, `www/js/import.js`, `www/js/export-format.js`, `www/js/idb.js`, `www/js/classifier.js`, все `test/*.js`.
- **Нет новых тестов** — изменение констант не требует новых тестов (существующие покрывают граничные случаи с обеих сторон от новых значений).

## Риски
- Снижение `CONFLICT_RATIO_THRESHOLD` до 0.55 означает, что больше слов получат `effectiveBranch` (меньше `null`-конфликтов). Это может увеличить число ложноположительных назначений веток.
- Снижение `CONFIRMED_MIN_EVIDENCE` до 4 ускоряет переход в CONFIRMED, что может преждевременно закрепить неверную ветку.
- Браузерный гейт не проводился — требуется ручная проверка.

---

## VERDICT

```
VERDICT M3-003 (auditor): APPROVE
```

**Обоснование:**
- Техническая работа корректна: изменения числовых констант не ломают существующие тесты (336/336).
- `node --check` проходит.
- Документация синхронизирована с кодом.
- **Нарушение процесса:** отсутствие worker report — замечание, но не блокирует апрув.
- Рекомендуется браузерный гейт перед мержем.

**Замечание к кодеру:** в будущем создавать worker report до передачи на аудит (`Секция 0 обязательна`).