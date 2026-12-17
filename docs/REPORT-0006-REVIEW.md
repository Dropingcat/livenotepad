# REPORT-0006 · Ревью диспатча GigaChat по пакету №3

Статус: рабочий. Лимит для агентов: ≤4000 токенов, файлы не читать/не писать.

## G1 · Wiring счётчиков (proc_ff54dbc79c32, exit 0)

**Принято:**
- `computeLatency` — единственное место: `toggleNote` после установки `completedAt`, с ранним `return` для уже завершённой заметки (дубли отсекаются в функции, не в кнопке).
- `bumpPostpone` — только при `newDueAt !== oldDueAt && newDueAt > oldDueAt`; `prev = note.postponeCount ?? 0`.
- `stallDays` — расчётный слой; `lastUsed = max(updatedAt, completedAt)`; «активность» только явные действия, не скролл.
- Схема лога: `{type:'priority_metric', noteId, event:'completed'|'postpone'|'stall_eval', payload:{...}, clientEventId, ts}` — новые event types не ломают `training-audit`.
- Fire-and-forget с `catch`: сбой лога не откатывает завершение/правку.
- In-flight — **per-note**, не глобальный.

**Скорректировано (координатор):**
- «Единый контракт ms» уточнён: `computeLatency` — ms; `stallDays` — дни (по имени функции); тест B2-05 уже фиксирует `14` для 14 суток.
- Retry-queue в v1 **не делаем**: сбой лога ловим и считаем (метрика пересчитываема при восстановлении), очередь усложняет критический путь.
- `stall_eval` раз в сутки — оставляем, но dedupe реализуется ключом `clientEventId = noteId:event:tsDay` до записи.

**Отклонено/поправлено:**
- «stallDays при ceil» — реализация `floor`, тест на диапазон `>=3 && <=4` не нужен: контракт — floor (B2-05 это уже проверяет).
- «performance.timing не нужен» — согласны, только `Date.now()`.

## G2 · matchMedia/TZ (proc_6b77353464ed, exit 0) — принято в код

**Принято:** именованный слушатель + флаг `disposed` + идемпотентный init + fallback `addListener/removeListener`; токен `data-reduced-motion` без перерисовки; in-flight анимацию не прерывать; TZ-тесты **только spawn** (process.env.TZ после старта не работает — ложно-зелёные тесты).

**Реализовано:** `createMotionWatcher` (init/dispose/isReduced, один слушатель, поздние события после dispose игнорируются), `applyReducedMotionToken`, инициализация в `app.js`; 4 spawn-теста: 23:59:59.999 локально «сегодня» (UTC уже завтра), 00:00 того же дня, DST-весна NY 2026 = 23 часа, DST-осень = 25 часов.

**Отклонено/отложено:** OpenSpec-спека Given/When/Then до кода — у нас формат REPORT и порядок «план→тест→код»; megamemory-record не применим; DevTools-эмуляция вручную — вне агента; due-parser TZ-тесты — следующий шаг (сейчас проверены Date/time.js-границы).

## G3 · Полнота тестов пакета №2 (proc_a33fedd498c4, exit 0) — top5 принято

**Принято:** (1) полная матрица `resolveFlipDuration` (true→0 приоритет; false/0/1/-5/999/Infinity/'200'/{}→200); (2) edges moodHueRange: кламп -1→145, 1.5→195, монотонность 0.25<0.5<0.75; (3) abuse renderNoteRow: null/undefined→'', мультивекторный XSS (script/svg/img/кавычки в id); (4) stats happy path + границы 13/14/15 дней.

**Отложено:** (5) runtime-проверка каскада градиента и эмуляция «нет @supports» — нужен браузер/vision (статический уровень покрыт B2-07).

**Отклонено:** контракт «hue 0..360» — `moodHueRange` описывает шкалу C_tension 0..1 (не CSS-градусы), клампится в этой шкале; типы TS — проект на чистом JS.

## Что внедрено в код (пакет №3)

- `motion.js`: `REDUCED_ATTR`, `applyReducedMotionToken`, `createMotionWatcher` (init/dispose/идемпотентность/fallback).
- `app.js`: инициализация watcher на старте; **счётчик латентности** в `toggleNote` — единственное место после `DB.putNote`, dedupe по `clientEventId`, fire-and-forget `try/catch`.
- Отложено осознанно: postpone-wiring (нужна точка правки dueAt), `stall_eval` с суточным dedupe, retry-queue (отклонён для v1).

## Прогоны

- `proposal-batch3`: **10/10 pass** (включая 4 spawn-TZ).
- Весь репо: **815 pass / 39 fail** — все 39 в предсуществующем refactor-harness.
