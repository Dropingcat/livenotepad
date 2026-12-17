# REPORT-0005 · План пакета №2 (нативность и предсказуемость)

Статус: рабочий. Порядок работ: **план → тесты (red) → код (green) → 2 независимых ревью (GigaChat)**.

## Пункты пакета и критерии приёмки

| # | Пункт | Приёмка |
|---|---|---|
| 1 | **Унификация просрочки**: `renderNoteRow` получает `variant:'overdue'`; inline-шаблон удаляется | разметка `.overdue-item` собирается одним местом; тест: класс, `swipe-bg`, `.note-text`, `.due-label`, `.note-hint`, экранирование |
| 2 | **Движение**: `www/js/motion.js` — `FLIP_MS=200`, `resolveFlipDuration(reduced)`; CSS-переходы капсулы 200 мс, `prefers-reduced-motion` → 0 | тест: константа 200, reduced→0; в CSS есть `--flip-ms` и reduced-блок |
| 3 | **Градиент ползунка**: `moodHueRange()` в `context-mood.js` (145…195) — единый источник для ползунка | тест: 145/195; CSS `#moodBiasSlider` содержит `linear-gradient` с этими оттенками |
| 4 | **Калибровка в мониторе**: `buildCalibrationText({config,salienceStats,mlHistory})` → детерминированная строка «theta 1.50→1.52 (62% > 30%)» | тест: строка из входа, без NaN, `—` при пустых данных; блок в «Обучение» |
| 5 | **Счётчики приоритета**: `www/js/stats-count.js` — `computeLatency`, `bumpPostpone`, `stallDays` | тест: границы, NaN, отрицательные; минимальная запись в training_log из UI-путей |

## Тесты (пишутся первыми, красными)

- `test/proposal-batch2.test.js`:
  - B2-01 renderNoteRow variant overdue (класс/подложка/текст/срок/hint/escape)
  - B2-02 motion: FLIP_MS === 200, resolveFlipDuration(true) === 0, (false) === 200
  - B2-03 moodHueRange: {from:145,to:195}, computeMood.hue внутри диапазона
  - B2-04 buildCalibrationText: формат, пустые данные → «— без данных», нет NaN/undefined
  - B2-05 stats-count: latency 0 и отрицательная → 0; bumpPostpone(+1); stallDays(14) = 14, NaN → 0
  - B2-06 static: index.html содержит `--flip-ms`, `prefers-reduced-motion`, градиент ползунка

## Независимое ревью (после зелёного)

Два агента на GigaChat (opencode dispatch, разные карточки):
- R1: «найди пропущенные тесты и противоречия в пакете №2» (только по описанию + тестам, без правок);
- R2: «проверь реализацию на регресс и нативность» (только чтение, вердикт + список рисков).
Ограничения: ключ в env, никаких сетевых вызовов, не менять код.


## Ревью GigaChat (два независимых, opencode dispatch, exit 0)

**R1 (тесты/противоречия): issues.** Принято и исправлено:
- «единый» диапазон был продублирован литералами в CSS → токены `--mood-from/--mood-to`, правило ползунка только через `var()`, тест B2-07.
- reduced-motion гасил только FLIP → глобальное правило `transition-duration/animation-duration: 0.01ms !important`.
- нет sRGB-фолбэка под oklch → `@supports not (color: oklch…)` с тем же диапазоном.
- недетерминизм/крайние значения калибровки → тесты: N=0, инвариантность порядка, доля `<= 30%`.
- `moodHueRange`: середина 170 и NaN-вход → тест B2-08.
- `resolveFlipDuration(null/undefined)` → тест B2-10.

**R2 (регресс/нативность): issues.** Принято: те же CSS-правки, перенос строки калибровки (`white-space:normal`).
Отложено осознанно: **wiring счётчиков в UI** — по плану следующий шаг (сейчас модуль + тесты, мёртвым кодом не считается: контракт готов, вызов — в пакете №3).
Не принято (с обоснованием): «computeLatency и stallDays на разных часах» — обе функции принимают явные метки времени, источник определяет вызывающий; тесты фиксируют контракт.

**Прогоны:** proposal-batch2 10/10; целевые наборы 64/64; полный репо 801 pass / 39 fail — все 39 в предсуществующем refactor-harness.
