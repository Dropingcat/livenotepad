# REPORT-0003 · Мой спец тестов (для сверки с суб-агентами)

Статус: рабочий. Оценки — только в §«Мнение». База: REPORT-0002-PROPOSALS, код www/js, прогоны 69/69.
red_now = упадёт сейчас, потому что фича ещё не реализована (TDD-красный).

## A. Данные/импорт/миграции

| id | режим | вход | asserts | red_now |
|---|---|---|---|---|
| M-01 | routine | `sanitizeNote({id:'x',text:'ok',branch:'rabota',createdAt:1,dueAt:null})` | все поля сохранены, типы валидны | да |
| M-02 | hard | NaN/Infinity/null в createdAt/dueAt/completedAt; branch='zzz'; text=1e6 chars; emoji+cyrillic | 0 NaN; branch→null; text≤10000; id string | да |
| M-03 | hard | round-trip export→import→export | байт-идентичность отсортированного JSON | да |
| M-04 | routine | `migrateBandit({version:1,...})` | версия 2, руки полные, данные сохранены | да |
| M-05 | hard | version:999 / битый contexts / null | backup-ключ записан; initialBandit; не бросает | да |
| M-06 | hard | двойная миграция | результат идемпотентен (deepEqual) | да |
| M-07 | routine | SW: `sw.js` cache-версия vs package.display | равенство 'v'+display(package.version) | да |

## B. Объяснимость ML + бандит

| id | режим | вход | asserts | red_now |
|---|---|---|---|---|
| M-08 | routine | classify('сдать отчёт') → reason | фраза «сид: биграмма «сдать отчёт»»; source SEED | да |
| M-09 | routine | findOverride → reason | «ты поправил N раз»; conf 1.0 | да |
| M-10 | routine | learned hit → reason | «обучено на K заметках» | да |
| M-11 |  routine | conf 0.65 | бейдж ✎ видим; conf 0.85 → скрыт | да |
| M-12 | hard | контексты cold/warm/hot, 300 наград | chooseArm/updateArm устойчивы (уже зелёные) | нет |

## C. Сортировка/приоритет/маркеры

| id | режим | вход | asserts | red_now |
|---|---|---|---|---|
| M-13 | routine | priorityScore({due:+2h, importance:2, age:3d, stall:false, postpone:0}, NOW) | rank выше, чем due:+5d, importance:1 | да |
| M-14 | hard | NaN/Infinity/отрицательные компоненты | score конечный, в [0,1] | да |
| M-15 | routine | равные score | tie-break dueAt → createdAt; порядок стабилен | да |
| M-16 | routine | markerLevel(due 3h) | уровень 0 (сегодня) | да |
| M-17 | routine | markerLevel(due 20d) | уровень 3 (позже) | да |
| M-18 | static | CSS `.note-marker` | есть 4 класса/веса; цвет через var(--branch-*) | да |
| M-19 | routine | просроченная заметка | класс marker→overdue (красный), aria «срок: просрочен» | да |
| M-20 | hard | сдвиг dueAt трижды | postpone counter = 3 в training_log | да |

## D. Дизайн/консистентность

| id | режим | вход | asserts | red_now |
|---|---|---|---|---|
| M-21 | unit | 5 палитр × 5 веток | contrast(accent, branch) ≥ 3:1 | да |
| M-22 | static | рендер капсулы | accent не используется как background капсулы | нет/да |
| M-23 | e2e | просрочка | рендерится `.note.overdue` (тот же renderNote), DOM-паритет | да |
| M-24 | e2e | overdue + swipe-left | подложка «выполнено», toggle факт | да |
| M-25 | static | range#moodBiasSlider | background содержит linear-gradient; aria-valuetext | да |
| M-26 | e2e | первый визит | шеврон ⋮ виден; после 3 сессий скрыт (флаг) | да |
| M-27 | e2e | закрытие задачи при капсуле | FLIP-класс 200мс + diag-тост «капсулы 1→5» | да |
| M-28 | unit | calibrationText(stats) | «theta 1.50→1.52 (62%>30%) · alpha …» детерминированно | да |

## E. Хранитель

| id | режим | вход | asserts | red_now |
|---|---|---|---|---|
| M-29 | routine | 4 роли | по 8–12 фраз, свои стили | да |
| M-30 | routine | шаблон со слотами | {branch}{count}{time}{note} заполнены, нет «{}» | да |
| M-31 | hard | 50 прогонов seeded RNG | нет повтора одной фразы 3 раза подряд | да |
| M-32 | routine | реакции «вернуть»/«удалить» | частоты фраз меняются (память) | да |
| M-33 | routine | избранные фразы в настройках | появляются в выборе | да |
| M-34 | unit | computeDailyDigest(stats) | «закрыто 3, просрочено 2, учёба спит 5 дней» | да |

## F. LLM-хранитель (GigaChat)

| id | режим | вход | asserts | red_now |
|---|---|---|---|---|
| M-35 | llm-mock | proxy ответ 200 | реплика ≤120 символов | да |
| M-36 | llm-mock | timeout/500/offline | fallback на шаблоны; без ошибки в UI | да |
| M-37 | llm-mock | payload | только текст действия + агрегаты; нет базы/полей | да |
| M-38 | llm-mock | повтор контекста | ответ из кэша (0 сетевых вызовов) | да |
| M-39 | unit | opt-in off | сетевой вызов не выполняется | да |
| M-40 | routine | 3 кнопки-аналитика | «что горит/итоги/заброшено» строят агрегаты | да |

## G. Нативность/регресс

| id | режим | вход | asserts | red_now |
|---|---|---|---|---|
| M-41 | e2e | настроение → акцент | точка-индикатор в заголовке с title | да |
| M-42 | e2e | монитор → меню | «Хранитель»/«Палитра» доступны из главного меню | да |
| M-43 | регресс | 69 текущих сюит | зелёные (уже факт) | нет |

Итого 43 теста (после сверки с агентами часть сольётся/добавится).

## Мнение

- Самые дешёвые и проверяемые первыми: M-01…M-07 (данные) и M-18…M-20 (маркеры) —
  чистая логика без UI-зависимостей.
- UI-тесты (M-23…M-28) требуют либо e2e-харнесс, либо static-греп по index.html/app.js —
  лучше static + один e2e на жест.
- LLM-блок тестируется только mock-прокси; в проде ключ в env, поэтому CI без сети.


## Сверка с независимым планом opencode (REPORT-0004)

- opencode (GigaChat dispatch, proc_25124264fec4, exit 0) дал **17 тестов O-01…O-17** и **23 gaps** («забыто»).
- Принято в исполняемый набор **7**: пустой импорт; вложенный объект в text; конфликт unknown-полей (drop — приватность);
  conf null/undefined; дедлайн ровно сейчас; стабильность после мутации; 10k-сортировка <2с.
- Конфликт зафиксирован: opencode предлагал сохранять неизвестные поля, наше решение — отбрасывать (приватность).
- Остались в плане **20 gaps** (не-UTF8, OOM/вложенность, обрыв v1/backup, идемпотентность дня, reason=default,
  SW кэш-ключ, aria-atomic/фокус, переполнение счётчиков, 3-й повтор, вытеснение памяти, гонка дня, PII-кириллица,
  кэш TTL/параллельность, offline+таймаут, opt-in-согласие, high-contrast ОС, градиент концы, touch RTL, 10k бюджет).
- Факты прогонов: proposal-core **28/28**, регресс модулей **67/67**.
- Суб-агенты Hermes: 3/3 failed — инфра-блокер (`cloudru` rejects reasoning_effort xhigh); ждут решения по конфигу.


## Сверка с тремя суб-агентами (deepseek, deleg_4355bc2e)

Все 3 вернулись (✓), дали ≈150 тестов и ≈79 gaps; полные файлы:
`cache/delegation/subagent-summary-{0,1,2}-20261216_072222_*.txt`.

**Реальные дефекты, найденные ими в моём коде → исправлено по факту причины:**
1. `sanitize.js` не был подключён к импорту (юнит-зелёное при отключённой санитизации) → wired в `app.js` (plan.notes через `sanitizeNotes` + BRANCH_KEYS).
2. Обрезка 10000 резала суррогатную пару эмодзи → `truncateByCodePoints`.
3. `importance` выбрасывался санитайзером — политика трёх уровней была недостижима → поле в NOTE_FIELDS, clamp 0..2.
4. `weight: true` давал 1 (Number(true)) → только настоящие числа.
5. `--surface/--text/--border` не объявлены — капсула была прозрачной → токены в light/dark/force-dark; факт: `rgb(255,255,255)`.
6. Подпись капсулы в тёмной теме нечитаема (≈1.8–2.2:1) → `color-mix` с `var(--label-mix)`; факт: L 0.565 → 0.807.
7. SW: ASSETS не содержал priority/reason/sanitize, версии 0.55/0.54/0.5.4 расходились → `scripts/sync-version.mjs` (единый источник из package.json), CACHE v0.54, 44 модуля в ASSETS; тест SW-версии впервые зелёный.
8. Подложка свайпа могла рисоваться поверх текста → `z-index` слоёв.

**Прогоны:** proposal-набор 46/46; весь репо 834 теста, 800 pass, 34 fail — все 34 в предсуществующем refactor-harness.
