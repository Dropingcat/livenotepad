# Живой блокнот — прогресс

## Сейчас — docs-refresh (2026-12-16, v0.6.0)

- [x] M0 — фундамент: www/index.html, modules constants/time/stopwords/distance/stemmer/classifier/due-parser/due-state/live-sheet, 68 тестов
- [x] M1 — ядро листа: живой лист, тикер 60 с, полночь, resume, подпись срока, placeholder, «Просрочено (N)», спящие ветки, формы полосок, тёмная палитра
- [x] M2 — взаимодействие: свайп=выполнено, корзина дня, long-press 300 мс, правка текста, дедуп Enter, AUD-001 монитор
- [x] M3 — обучение: биграммы/стоп-лист, иерархия сигналов, guard/conflict ratio, distinctNotes, дебаунс 5 с/разрыв 30 с, userCurated/decay/JSONL
- [x] M4 — контекст: ContextSnapshot группа C, boot guard, fallback при textLikelihood < 0.4
- [x] M5 — граф и дайджест: entities/cooccurrence, IDF+ветка+время, кластеризация, дайджест при OVERDUE/DUE_TODAY
- [x] M6 — Capacitor (частично): оболочка, уведомления/share/haptics/splash; onResume нативный не добавлен, Preferences/бэкапы zip — нет
- [x] M7 — полировка (частично): настройки, 7 тапов, «что выучено», force dark, prefers-reduced-motion, AUDIT.log; APK — нет
- [x] M8 — листы веток (v0.4): SHT-001/002/003, порог 5, полоска, тост; SHT-004 — документация
- [x] ML-1..ML-16: adaptive-state, context-mood, capsule-ui, mood-bias, platform-adapter, service-monitor, ml-config, ml-calibration, bandit-policy, synthetic-events, training-audit, control, shortcuts, android-in-repo, render-note-row, docs-consistency
- [x] T1 — проводка хранителя в UI (app.js: pickPhrase/renderTemplate/recordReaction/saveMemory/loadMemory/computeDailyDigest/resolveKey/buildPayload/fetchGuardianReply)
- [x] T2 — приоритет в UI (comparePriority, .note-marker m0–m3, меню важности 0..2)
- [x] T3 — счётчики (postponeCount/bumpPostpone, stall_eval раз/сутки, salienceStats персист)
- [x] T4 — FLIP капсулы (resolveFlipDuration 200 мс) + контраст-матрица (5×5 ≥3:1)
- [x] Версия 0.6.0: package.json + APP_VERSION v0.60 + CACHE v0.60 (ML-13, sync-version.mjs)
- [x] ARCHITECTURE.md: 52 модуля, раздел Guardian & LLM channel (opt-in, runtime>файл, прокси, CORS text/plain, 2 с, кэш, агрегаты), убрано «no network API»
- [x] docs/ARCHITECTURE.md — короткий указатель на корневой
- [x] DESIGN.md — токены --surface/--text/--border/--label-mix/--mood-from/--mood-to/--flip-ms, палитры 5, .note-marker, свайп-подложка, hint, reduced-motion, FLIP 200 мс
- [x] docs/RELEASE.md — runbook gh-pages + guardian-key + ротация
- [x] docs/CHANGELOG.md — 2026-12-16 v0.60 + v0.51–0.54
- [x] openspec/changes/guardian-ml-finish/proposal.md + design.md
- [ ] Приёмка: node --test test/docs-consistency.test.js + test/version-sync.test.js (shell недоступен — файлы правлены напрямую)

## M0 — фундамент ✅

- [x] `www/index.html` создан из `блокнот_0_7.html`
- [x] Модули `www/js/*`: constants, time, stopwords, distance, stemmer, classifier, due-parser, due-state, live-sheet
- [x] Тесты `test/*`: 68 тестов
- [x] RED: 45 падений на кириллическом `\b`, относительных часах, `STALE`, глаголах в биграммах
- [x] GREEN: `npm test` → 68/68
- [x] Модули подключены к `www/index.html`, дубли удалены
- [x] Приложение открывается через `npm run dev`, ошибок в консоли нет
- [x] Проверено в браузере: seed-заметки, парсинг сроков, классификация веток, добавление заметки

## M1 — ядро листа

- [x] Живой лист (фильтр `filterLiveSheet`)
- [x] Тикер 60 сек
- [x] Полночь: перерисовка и сброс листа
- [x] Resume: `visibilitychange` / `focus` / `pageshow`
- [x] Подпись срока (`formatDue`)
- [x] Placeholder ввода
- [x] Блок «Просрочено (N)»
- [x] Спящие ветки (`SLEEPING_BRANCH_DAYS = 14`)
- [x] Формы полосок (solid/dotted/dashed/wavy/double)
- [x] Тёмная палитра

> M1-пункты «Полночь», «Resume», «Спящие ветки», «Тёмная палитра» подтверждены по коду 2026-11-23: `nextMidnight` + планировщик, `visibilitychange`/`pageshow`, `branchStatuses`/`SLEEPING_BRANCH_DAYS`, `prefers-color-scheme` с палитрой.

## M2 — взаимодействие

- [x] Свайп влево = выполнено/снять (без удаления) + Листик и undo 3.5 с на удаление из меню — UX-001, APPROVE ревьюера (3 раунда) и аудитора (2 раунда); real-touch 7/7
- [x] Корзина дня — свёрнутый блок внизу листа, «вернуть» до полуночи — UX-001, DOM-гейт 27/27
- [x] Long-press 300 мс — меню ветки и пункт «Удалить» (было 400) — UX-001, M-1/M-2 закрыты
- [x] Правка текста
- [x] Дедуп Enter
- [x] Фикс `Monitor.currentTab` — AUD-001: APPROVE ревьюера и аудитора, браузерная проверка 2026-11-23

> M2 закрыт. Все пункты выполнены: правка текста (note-edit.js), дедуп Enter (dedup.js), жесты/корзина/аудит/импорт-экспорт — APPROVE ревьюера и аудитора, браузерные проверки. 362 теста.

## M3 — обучение ✅

- [x] Биграммы и стоп-лист (22 seed bigrams, `SeedsClassifier`, `stopwords-*.js`)
- [x] Иерархия сигналов, `branchSource` (сигналы: SEED > LEARNED > CONTEXT > FALLBACK)
- [x] Guard, conflict ratio (`fallbackGuard`, порог конфликта, TIME_FALLBACK при textLikelihood < 0.4)
- [x] `distinctNotes` через `noteIds` (`computeMetaFromEvidence`)
- [x] Дебаунс 5 сек + разрыв 30 сек (`debounceTrain`, `MIN_GAP_MS`)
- [x] `userCurated`, decay, JSONL (`applyDecay`, JSONL-экспорт, userCurated при импорте)

## M4 — контекст ✅

- [x] `ContextSnapshot` группа C, web-срез (`collectContext`, `ContextSnapshot`)
- [x] Boot guard (`bootGuard`, не тренируется на старте)
- [x] Fallback только при тексте < 0.4 (`fallbackGuard`, textLikelihood < 0.4 → NONE)

## M5 — граф и дайджест ✅

- [x] Сущности, `note_entities`, `entity_cooccurrence` (`extractEntities`, `computeCooccurrence`, DBv3)
- [x] Рёбра IDF + ветка + время, порог 0.3 (`computeEdgeWeight`, IDF weight, branch bonus, temporal bonus)
- [x] Кластеризация листа (`clusterNotes`)
- [x] Дайджест только при OVERDUE/DUE_TODAY (digest показывается только для просроченных/сегодняшних)

## M6 — Capacitor (частично)

- [x] Оболочка, `www` как webDir (Capacitor init, android platform, `capacitor.config.json`, webDir: www)
- [~] `onResume`-планировщик — web resume (`visibilitychange`/`pageshow`/`focus`) работает, нативный `App.addListener('appStateChange')` не добавлен
- [ ] Preferences, бэкапы zip — не сделаны
- [x] Уведомления, share, haptics, splash; deep links не сделаны
- [ ] Release-подпись, APK — debug build attempt pending

## M7 — полировка (частично)

- [x] Настройки, диагностика 7 тапов (настройки темы, сброс обучения, диагностика 7 тапов)
- [x] Экран «что выучено» (`learned-words.js`, показывает все слова с evidence)
- [x] Доступность, логи (force dark theme, `prefers-reduced-motion`, `AUDIT.log`)
- [ ] Финальный APK — debug build attempt pending

## M8 — листы веток (v0.4)

- [x] SHT-001 — модель листов (sheets.js, порог 5, resolveSheetSwipe)
- [x] SHT-002 — интеграция: render, полоска, клавиатура, toast
- [x] SHT-003 — sheet-disappear toast, pointer events
- [ ] SHT-004 — документация, APK, тег v0.4.0
- [~] SHT-005 — extension sidebar (опционально)

`npm test` 390 тестов, порог `SHEET_OVERFLOW_THRESHOLD: 5`, лист при 6+ активных, полоска листов, тост с «Открыть» при добавлении на другой лист.

## M3-LEARN / P0 — явные overrides (v0.5)

- [x] `www/js/learning-service.js` — UserOverrideService.override() + findOverride()
- [x] `www/js/stemmer.js` — Tokenizer.tokens() с a: префиксом для аббревиатур
- [x] `www/js/constants.js` — BRANCH_SOURCES + USER_OVERRIDE
- [x] `www/js/idb.js` — applyDecay: Math.max(0, ...) вместо Math.max(1, ...)
- [x] `www/index.html` — новый classify (USER_OVERRIDE > SEED > learned), Corrections → UserOverrideService, toast с undo
- [x] `www/sw.js` — ASSETS + learning-service.js
- [x] `test/learning.test.js` — 16 тестов (tokenizer, override, findOverride)
- [x] `test/decay.test.js` — обновлён на Math.max(0, ...)
- [x] `docs/superpowers/specs/2026-11-28-m3-learn-design.md` — спека

`npm test` 406 тестов, все зелёные. P1/P2 отложены.

## ML-1 — ml-state-model (этап 1, 2026-12-08)

- `www/js/adaptive-state.js`: чистые функции ядра — `clip01`, `sigmoid`, `updateSStruct` (холодный старт держит `prior` ровно; после `minEvents` EMA с `decay`), `computeCTension` (сигмоида взвешенных due/action/entropy), `computeSalience` (срочность/рекентность/pin). Без DOM/IDB/UI.
- `test/adaptive-state.test.js`: 11 тестов. `npm test` 417/417.
- Контракт теста «холодный старт держит prior» = 0.5: ветка `< minEvents` возвращает `prior` (текущее S ненадёжно); decay-призменение остаётся на warm-пути (правка по факту теста, не строки кода).
- `www/sw.js`: ASSETS + `adaptive-state.js` (тест покрытия модулей).
- Коммит `18d9890` на `feat/ml-state-model` → fast-forward `main` → push `origin/main`.

## ML-13 — title сайта синхронизирован с APP_VERSION (2026-12-08, 66729e9)

Живая страница `dropingcat.github.io/livenotepad` при пробе отдавала `<title>Живой блокнот · v0.4</title>` при `APP_VERSION='v0.48'` (старый билд Pages; `#appVersion`-спан и window.__exportTraining в живой странице отсутствовали → рантайм-проверки на живом URL невалидны против v0.48, Pages-билд катится после пуша). Файл: title статический `v0.4`, в двух местах версии пасты §7 было три (const APP_VERSION, package.json, title). Правило (запись): bump версии касается `<title>`, `const APP_VERSION` и `package.json` вместе. Патч www/index.html: `<title>Живой блокнот · v0.48</title>` (статика под текущий const; 5f32141→66729e9, ff main, пуш main + feat/gh-title-version; gh-pages f85c191: title v0.48, bandit cold-arm уже в 793cb1b — origin/gh-pages: index.html title `v0.48` проверен `git show origin/gh-pages:index.html`). Тест-гейт: title вне node:test — 584/584 дерево кода не менялось (факт, прогон был до этой правки). Открыто: живой URL отдаст v0.48 после пересборки Pages (минуты) → рантайм-регрессия DL-002 + «баг добавления» на живом сайте — script браузерный готов (паттерн browser_exec подтверждён: Enter-путь добавляет 12 заметок — до ошибки `const d` redeclare; исправленный вариант без переобъявления переменной), прогон при следующем слове/уведомлении сборки Pages.

## ML-12 — test(bandit-policy): холодная рука исследуется (DL-006 fix по правилу пользователя, 2026-12-08, 7a23c01)

Правило пользователя: сначала тест, потом фикс `chooseArm`, не «на всякий случай». Тест красный на прежнем sentinel (№97: warm total>0, n=0 холодная 0.08 не исследовалась — выбиралась обученная 0.02). Фикс: Infinity только при `ctx.total===0` (первый шаг + нет NaN log(1)/0), иначе конечный UCB с полом `max(n,1)` — холодная исследуема конечным счётом, не перетирает обученный лучший (88/90/560 держатся; противоречие пасты §2 «Infinity sentinel» vs «после обучения лучший при живых n=0 руках» разрешено в пользу обоих, задокументировано в DL-006). Засев warm n=1 в `runSyntheticBandit` — не доказательство прод-сходимости, защита синтетики от sentinel (детерминизм сохранён). 584/584 факт прогона. Вне этапа: Apk сборка в фоне (proc_f15f6e7dcfe8); решение Releases/android/ по результату; ручная регрессия DL-002 — фаза браузера (файл:// заблокирован; нужен сервер + browser_exec — отдельная работа, не стартовала без решения пользователя).

## ML-11 — DL-002 ignore-capsule-toast + DL-006 contextual-bandits (совместный залив, 2026-12-08, v0.48)

Пользователь: «дои нтегрируем и занимаемся сборкой и актуализацией апк и версии на
сайте гита» — залиты обе пасты одним коммитом `8f076f1` (файлы index.html /
sw.js / ml-config.js / DEVELOPER_LOG пересекаются — хирургия не применялась;
одна запись истории, журнал DL-006; отклонение от двух веток паствы §8/§14 в
пользу «одна запись истории», не выдуманное).

- DL-002: www/js/capsule-ui.js — shouldEmitIgnore/markIgnoreEmitted/ignoreEmitted;
  toggleCapsule не сбрасывает appearedBranchKey; trackCapsuleAppearance сбрасывает
  ignoreEmitted при новом появлении; ml-config.js key capsule.ignoreWindowMs
  30000 [5000,120000]; index.html showCapsuleToast (UNDO_AUTO_COLLAPSE action /
  IGNORE_CAPSULE по таймеру windowMs+500, «Свернул в капсулу · N» с «Развернуть»),
  render() — переход «нет→есть капсула» вызывает тост, capsule===null чистит таймер,
  state.capsuleIgnoreTimer в init. 7 тестов (576→583: +7, +12 bandit, +10 synthetic,
  +10 training).
- DL-006: www/js/bandit-policy.js (UCB1 arms [0.02,0.05,0.08,0.12,0.2], контексты
  cold/warm/hot по eventsCount, loadBandit/saveBandit, 12 тестов); www/js/synthetic-events.js
  (mulberry32/uniform/normal/bernoulli/asymmetric/rewardForArm/runSyntheticBandit,
  детерминизм по seed, сходимость asymmetric→bestArmIndex, 10 тестов); www/js/training-audit.js
  (append-only журнал livenotepad.trainingLog кап 5000, summarizeTraining/exportTrainingLog,
  10 тестов); ml-config.js bandit.minEvents 100 [50,500], bandit.exploration 0.5 [0.1,2],
  training.maxRecords 5000 [100,20000]. index.html: state.bandit, applyMlEvent выбирает
  alpha через chooseArm при eventsCount>=minEvents (иначе sStruct.alpha — v0.47),
  запись в журнал обучения (S_before/S_after/config), saveBandit при reward≠0; вкладка
  «Обучение» +4 строки (записи/средняя награда/средняя α/контекстов);
  window.__exportTraining/__clearTraining (консоль браузера, 8.4); sw.js ASSETS +3 модуля.
- audit.js минимальная правка ядра: applyAuditEventTo принимает opts.alpha →
  updateSStruct (иначе выбор бандита не доходил до EMA — молчаливый отказ контракта;
  контракт updateSStruct(opts.alpha) v0.41 сохранён). Записано в журнал как отклонение.
- Версия: APP_VERSION 'v0.48', package.json 0.4.8 (sw.js не трогаем — мажорная строка
  версии живёт в index.html).
- Гейт `node --test` 583/583 (факт прогона; 576 + 7 capsule-ui DL-002 — патч теста
  приложен в этом же коммите; 544-база + 39 новых).
- Браузерный путь (showCapsuleToast/applyMlEvent/window-сводка) node:test не
  исполняет — флаг честности тот же: модули покрыты тестами пасты, интеграция
  wired по коду, runtime v0.48 откроет на странице.
- DL-002 paste §2'тесты вложены в конец test/capsule-ui.test.js (импорт +7).
- Не в этапе: DL-001..DL-005 (DONE v0.44-v0.47), DL-001-invariant (sheet байт-в-байт).
- Далее (после пуша): актуализация версии на сайте (gh-pages overlay www до v0.48)
  и APK-сборка — хост-возможность (Android SDK/gradle) проверяется отдельно.

## ML-10 — android/ в репо (решение пользователя, 2026-12-08, c2ed446)

Пользователь явно: «клади папку андроид в гит хаб» (после моего отчёта 2026-12-08
«0 путей android/* в origin/main»). `android/` снят с gitignore → отслеживается:
55 путей в `origin/main` (app/src MainActivity+AndroidManifest+res/, gradle-wrapper,
build.gradle/settings.gradle/variables.gradle/gradle.properties/proguard-rules,
capacitor.settings.gradle, capacitor-cordova-android-plugins/src, ассеты drawable/
mipmap/values/xml — splash/icon 18 png). В истории НЕ держим: `android/.gradle/`,
`android/.kotlin/`, `android/**/build/*` (регенерируемые кэши/сборки; app/build,
android/build/reports, plugins/build). Файлов >100M нет (макс <10M; 23M всего
локально, staged 56 файлов/1005 строк). Ветка `feat/android-in-repo` → ff `main`
→ push `main` + ветка. `.gitignore` правило `android/` заменено тремя точечными;
`extension/js/`, `extension/manifest.json` остаются ignored (не android). Тест-гейт
не менялся (android-контент вне node:test): 544/544. DL-000 Platforms строка
обновлена: Android IN repo (аннулирован фикс «build outside repo» от того же дня).

## ML-9 — DL-001 render-note-row (refactor, 2026-12-08, v0.47)

Рефактор, не фича: текущий sheet-шаблон `renderNote()` извлечён в чистый helper
`www/js/render-note-row.js` (`escapeHtml`, `renderNoteRow(note, opts)`); default-опции
дают базовую строку; sheet-строка перенесена побайтово через compat-опции
(classes.completed:'closed', swipeBg, branch+branchStyleFn, bodyWrap, dueHtml/diagHtml
closures из renderNote — рендер не менялся семантически, helper подстроен под текущий
вид, не наоборот — инвариант DL-001). Капсула — тот же helper `variant:'capsule'`
(class `capsule-note note--capsule`, CSS `.note--capsule` + алиас `.capsule-note`,
`.note--panel` заглушка). `sw.js` ASSETS + render-note-row.js. `APP_VERSION 'v0.46'→
'v0.47'`, package.json 0.4.6→0.4.7. `DEVELOPER_LOG.md`: DL-001 DONE (v0.47) + DL-000
Platforms строка — Android: build outside repo (gitignored, 0 путей в origin/main,
проверка 2026-12-08; локальная папка вне истории). `npm test` 544/544 (528 + 16).
Коммит `17920cc` (`refactor/render-note-row`, ветка refactor/render-note-row) →
ff `main` → push `origin main` + ветка.
- Вне этапа (по факту прогона, не строки кода): отклонения от буквы пасты, каждая
  сохраняет инвариант/гейт: (1) compat-опции helper'а добавлены сверх пасты §1 —
  чтобы sheet-вывод renderNote() был байт-в-байт текущего (паста §3.2 «helper
  подстраивается под текущий вид»); дефолт completed-класс оставлен 'completed'
  (тест пасты №5), реальный sheet передаёт classes:{completed:'closed'} — в
  sheet-строки 'completed' не попадает. (2) Капсула: data-id CSS.escape→escapeHtml
  (для реальных id `uuid`/`id-*` вывод идентичен; экранирование текста — строгое
  улучшение, паста §3.4 явно ведёт капсулу через helper). (3) `renderDeleted()`
  НЕ мигрировался — паста §3.3/3.4/3.8 покрывает только sheet-строку и капсулу;
  `.note.deleted`/data-deleted-id не менялись (3.5/3.6: обработчики не трогаем).
  (4) `node:test` не исполняет index.html — golden-сверка `.note` outerHTML в
  браузере остаётся ручным шагом пользователя (паста §3.1/§9), скриншот не выдуман.
- Журнал: DL-001 DONE; DL-002 (тост+IGNORE, ждёт DL-001), DL-006 — BACKLOG.

## ML-8 — ml-config + service-monitor refresh + ml-calibration (DL-004a/b + DL-005, 2026-12-08, v0.46)

Заход 1 (DL-004a+DL-004b, один пакет — конфиг нужен монитору для порогов) и Заход 2
(DL-005, калибровка) залиты одним коммитом этапа `43f5fae`
(`feat/user-prior-calibration`) — те же файлы index.html/sw.js/DEVELOPER_LOG нес
ли хунки обоих заходов, разделение потребовало бы хирургии истории; порядок
внедрения пасты сохранён пофайлово (config → monitor → mood-bias → sw → index.html →
версия → журнал; калибровка после монитора).

- `www/js/ml-config.js` (новый, чистые, без DOM): ML_DEFAULTS (version=1, 10 плоских
  ключей: moodBias.labelThreshold 0.6, salience.thetaSurface 1.5, collapse.base 4,
  collapse.range 8, sStruct.alpha 0.08/prior 0.5/minEvents 30/decay 1,
  calibration.minSamples 20/intervalEvents 20), ML_BOUNDS (по ключам; [0.3,0.9],
  [0.5,3.0], [2,8], [2,12], [0.01,0.3], [0.1,0.9], [10,100], [0.5,1], [5,100], [5,200]),
  STORAGE_KEY livenotepad.mlConfig, clampConfigValue (границы/нечисло→дефолт/
  неизвестный ключ как есть), resolveConfig (копия дефолтов, оверрайды клипуются,
  version не оверрайдится, неизвестные игнорируются), loadConfig (нет storage/пусто/
  битый JSON → дефолт), saveConfig (клипует перед записью, без storage не падает),
  getConfigValue (fallback на ML_DEFAULTS).
- `test/ml-config.test.js` (15): границы×2, clamp 3, resolve 3, load 3, save 2 (round-
  trip + клипует), getConfigValue 2. `npm test` — пайплайн ниже.
- `www/js/service-monitor.js` (переписан по Заходу 1 §3, поведение pushHistory/buildSpark
  linePath сохранено): import getConfigValue; buildMonitorData(state,{now,history,
  features,mood,capsuleCount,mlConfig}) — S_struct/eventsCount/lastReward/moodBias
  дефолты, C_tension null-safe, deltaH, capsuleCount приоритет opts, features null-safe,
  history копия + НОВЫЙ config-блок {thetaSurface (salience.thetaSurface), collapseBase,
  collapseRange, alpha (sStruct.alpha)} через getConfigValue(mlConfig,...), now.
- `test/service-monitor.test.js` (12 — те же имена; пустой state теперь `config.alpha
  0.08`, полный state+mlConfig config.thetaSurface/alpha 2.0/0.15, capsuleCount приоритет,
  sparkline 4 с `M 0.00 20.00`-литералом под фактический toFixed(2)-вывод вербатим-модуля;
  импортирован resolveConfig для cfg-фикстуры).
- `www/js/mood-bias.js`: biasToLabel(value, threshold=ML_DEFAULTS['moodBias.labelThreshold']),
  biasToAriaValueText(value, threshold=...) — порог из конфига, обратная совместимость
  0.6 сохранена (11 старых тестов без изменений; -0.5 → «Авто» по-прежнему).
- `www/index.html` (DL-004+DL-005 хунки, порядок внедрения по пасте):
  import {loadConfig,saveConfig,getConfigValue} + import {appendSalienceSample,
  shouldRecalibrate,computeCalibration}; state.mlConfig=loadConfig(localStorage),
  mlHistory (DL-004), salienceStats/lastCalibrationAtEvents (DL-005); render() после
  state.lastMood=mood — дельта-push mlHistory (HISTORY_MAX); ДО partitionNotes —
  openCountBefore, ПОСЛЕ capsuleCount — appendSalienceSample({openCount,surfacedCount,t:now})
  при openCountBefore>0 (SALIENCE_STATS_MAX капает); partitionNotes получает
  thetaSurface=getConfigValue(mlConfig,'salience.thetaSurface'); applyMlEvent(ev) —
  единая точка (applyAuditEventTo → state.S_struct/eventsCount/lastReward +
  shouldRecalibrate(eventsCount,lastCalibrationAtEvents,interval=getConfigValue
  (mlConfig,'calibration.intervalEvents')) → computeCalibration({config:mlConfig}) →
  state.mlConfig=cal.config, lastCalibrationAtEvents=eventsCount, saveConfig(localStorage));
  прямые applyAuditEventTo в switchSheetTo / UNDO_AUTO_COLLAPSE / openBranchMenu(REASSIGN)
  заменены на applyMlEvent(ev) (3 сайта); moodBias wiring (initial + oninput):
  threshold=getConfigValue(mlConfig,'moodBias.labelThreshold'), biasToLabel/biasToAria
  ValueText с порогом; renderLearningTab() — buildMonitorData(...,mlConfig:state.mlConfig),
  строки θ surface/α + строка «Калибровка»: `computeCalibration(state,{config:state.mlConfig})`
  `calCount` (0 → «без изменений», иначе «N правк.»); вкладка «Обучение» = M7-экран +
  ML-панель (append, не замена).
- `www/sw.js` ASSETS: + ml-config.js (DL-004a), + ml-calibration.js (DL-005) — тест
  покрытия модулей: 528/528 после добавления обеих строк (до C2-строки актива рабочий
  дерево падало на coverage — порядок пасты, не баг).
- Версия: `APP_VERSION 'v0.45'` → `'v0.46'`, package.json 0.4.5 → 0.4.6 (Заход 2 §5;
  v0.45 из DL-004 был на дереве после прошлого цикла — один видимый bump до v0.46).
- `DEVELOPER_LOG.md`: DL-004a/DL-004b DONE (v0.45) + DL-005 DONE (v0.46, ветка
  feat/user-prior-calibration, контракт §6 пасты 2). DL-001/002/006 остаются BACKLOG.
- `npm test`: 528/528 (497 база + 15 ml-config + 16 ml-calibration; 12 service-monitor
  без изменения счётчика). Арифметика паст «485+14+12=511» и «511+17=528» — устаревшие
  базлайны (после DL-003 было 485, после DL-004 цикла 497); факт 497+15+16=528 совпал
  с финальным числом пасты 2 по другой траектории.
- Вне этапа (правки по факту прогона, не строк кода): литерал sparkline-теста
  `startsWith('M 0 20.00')` → `'M 0.00 20.00'` (внутреннее противоречие пасты: модуль
  §3 x.toFixed(2); соседние ассертs того же теста уже .00-формат; модуль вербатим).
- Ручная регрессия (браузер не исполнялся, не выдумываю): ползунок «Характер листа»
  с порогом из mlConfig; вкладка «Обучение» — числа + θ/α + строка Калибровка + спарклайн;
  salience-сэмпл капает при render(openCountBefore>0); калибровка раз в intervalEvents
  событий через applyMlEvent (applyAuditEventTo-пути только через обёртку).

## ML-7 — service-monitor (DL-004, 2026-12-08, v0.45)

- `www/js/service-monitor.js` (новый, чистое, без DOM): `HISTORY_MAX=120`,
  `pushHistory(history,point,maxPoints)` (копия без мутации, не-объекты→без
  добавления, не-массив→пусто, срез по maxPoints), `buildMonitorData(state,opts)`
  (`S_struct/eventsCount/lastReward/moodBias` с дефолтами 0.5/0/0/0, `C_tension`
  null-safe, `deltaH`, `capsuleCount` с приоритетом `opts.capsuleCount`,
  `features` null-safe, `history` копия, `now`), `buildSparklinePath(values,w,h,opts)`
  (пусто→'', одна точка→горизонталь по центру, min/max/range||1, M/L c toFixed(2)).
- `test/service-monitor.test.js` (12): pushHistory 5 веток (порядок, мутация,
  срез maxPoints=3, не-объекты null/'x', не-массив→[{t:1}]), buildMonitorData
  дефолты / полный state+mood / opts.capsuleCount-приоритет, sparkline пусто /
  одна точка (M 0 10.00 L 100 10.00) / мульти (startsWith M 0, L 50.00, L 100.00)
  / кастомный min=-1 max=1 (M 0.00 20.00 … L 100.00 0.00).
- `npm test` 497/497 (485 + 12; правка одного ассерт-литерала в тесте по факту
  прогона — ниже).
- `www/index.html`: import `pushHistory/buildMonitorData/buildSparklinePath`;
  `state.mlHistory=[]` в init (пустой при старте); render() после `state.lastMood
  = mood` — дельта-push `{t:now,S,state.S_struct,C:mood.C_tension}` через
  pushHistory (только при изменении S или C, HISTORY_MAX капает историю; push на
  каждом render() по контракту пасты 3.3, не только при открытом мониторе);
  `renderLearningTab()` (ML-панель: S_struct, C_tension, moodBias 1 зн., ΔH ветки
  °, Капсула, События, Последняя награда 2 зн. + svg-спарклайн S по истории
  240×40 min0/max1, `path d=spark`) объявлена в IIFE монитора (hoist до
  renderTab); ветка learning в renderTab: `await renderLearning(body,footer)` +
  `body.insertAdjacentHTML('beforeend', renderLearningTab())` — панель добавлена
  к существующему экрану «выученные слова» M7, не заменяет его.
- CSS `.ml-panel/.ml-row/.ml-row b/.ml-spark` в `<style>` index.html (после
  `.setting-row` блока; `.ml-spark` цвет oklch(var(--accent-l) var(--accent-c)
  var(--accent-h)) — маркер в тон листа).
- `www/sw.js`: ASSETS + service-monitor.js (тест покрытия модулей).
- Версия `APP_VERSION 'v0.44'` → `'v0.45'`, package.json 0.4.4 → 0.4.5. Коммит
  `16c6cb7` (`feat/service-monitor`) → ff `main` → push `origin main` + ветка
  `feat/service-monitor`.
- `DEVELOPER_LOG.md`: DL-004 → DONE (v0.45).
- Вне этапа (правка по факту прогона, не строк кода): тест пасты §2
  `startsWith('M 0 20.00')` противоречил собственному модулю пасты §1
  (`x.toFixed(2)` → `'M 0.00 20.00'`; соседние ассертs `L 100.00 0.00`/`L 50.00`
  уже в .00-формате, тесты 453/454 с вербатим-модулем прошли) → литерал приведён
  к `'M 0.00 20.00'`; намерение (min=-1 → y=низ, max=1 → y=верх) сохранено.
  Модуль service-monitor.js дословно из пасты.
- Вне этапа: DL-005 user-prior-calibration (чистая математика decay 14 дней —
  следующая по плану), DL-001/002/006.

## ML-6 — mood-bias-slider (DL-003, 2026-12-08, v0.44)

- `www/js/mood-bias.js` (новый, чистое): `MOOD_BIAS_KEY='livenotepad.moodBias'`,
  `MOOD_BIAS_MIN/MAX` ±1, `clampBias` (NaN/нечисла→0), `loadBias(storage)`
  (getItem→parseFloat→клип, битое/пустое/null→0), `saveBias(storage,value)`
  (клип+setItem, без storage не падает, возвращает клип), `biasToLabel`
  (≤-0.6 Поток / ≥0.6 Фокус / иначе Авто), `biasToAriaValueText`.
- `test/mood-bias.test.js` (11): clamp диапазон/NaN/нечисла, loadBias 5 веток,
  saveBias пишет-клип/без storage, label крайние+середина, aria содержит метку.
- `npm test` 485/485 (474 + 11).
- `www/index.html`: import 4 функции; `state.moodBias = loadBias(window.localStorage)`
  (восстановление при старте, дефолт 0 без ползунка — поведение v0.43); в
  renderSettings `.setting-row` (label for, range -1..1 step 0.1, aria-label,
  `#moodBiasLabel`); wiring после monRefresh: value/label/aria-valuetext из
  state, oninput → saveBias(localStorage)+state.moodBias+render() (computeMood
  читает state.moodBias как bias — ползунок двигает oklch-маркер листа).
- CSS `.setting-row/.setting-label/.setting-value/#moodBiasSlider`
  (accent-color oklch(var(--accent-l) var(--accent-c) var(--accent-h))) — в
  index.html <style> (платформенный platform.css не тронут: ползунок — chrome
  настроек, не адаптер).
- `www/sw.js`: ASSETS + mood-bias.js.
- Версия `APP_VERSION 'v0.44'`, package.json 0.4.3 → 0.4.4. Коммит `5877ff6`
  (`feat/mood-bias-slider`) → ff `main` → push `origin main` + ветка.
- `DEVELOPER_LOG.md`: DL-003 → DONE (v0.44).
- Вне этапа: DL-001 renderNoteRow, DL-002 IGNORE_CAPSULE (Ждёт DL-001), DL-004
  service-monitor (ждёт DL-003 — теперь закрыт), DL-005, DL-006.

## ML-5 — platform-adapter (DL-000, 2026-12-08, v0.43)

- `DEVELOPER_LOG.md` (новый, корень репо): журнал контрактов DL-000..DL-006 с Platform
  Matrix (WEB-M/WEB-D/APK + EXT — browser-extension со своим хостом `extension/`,
  делит `www/js/*` где импортируется; различия только в `www/css/`, `www/js/platform.js`,
  точке входа) + Platform Invariant (нет `if(isPlatform)` в ядре, `npm test`
  платформенно-независим).
- `www/js/platform.js` (новый): чистые `detectPlatform/getPlatform/hapticLight/
  shareText/safeAreaInsets/applyPlatformClass` (env-инъекция для тестов).
- `test/platform.test.js` (15). `npm test` 474/474 (459 + 15).
- `www/css/platform.css` (новый): `:root --safe-area-* env()`, тост над safe-area
  (WEB-M/APK), `.sheet-panel` 420px + hover `.note-row` (WEB-D).
- `www/sw.js`: ASSETS + `platform.js`, `platform.css`.
- `www/index.html`: import + `<link platform.css>` в head; init до первого
  `render()` — `applyPlatformClass()` + `--safe-area-top/bottom` из
  `safeAreaInsets()`; прямые `window.__hapticLight` (toggleNote, switchSheetTo)
  → `hapticLight()`, `window.__shareNote` (share в меню ветки) → `await shareText()`,
  экспорт-аудит `navigator.share` → `await shareText(json)` (инвариант «только
  вызовы адаптера в index.html»).
- Версия: `APP_VERSION 'v0.43'`, package.json 0.4.2 → 0.4.3. Коммит `bfbf59e`
  на `feat/platform-adapter` → ff-merge `main` → push `origin main` + ветка.
- Вне этапа (явно): пустые backlog-ветки DL-001..006 из плана 1 НЕ создавались —
  порядок плана 3 («ветка заводится при старте контракта»); DL-003 — следующая.

## ML-4 — ui-polish-and-hide-debug (этап 4.1–4.3, 2026-12-08)

- `www/js/capsule-ui.js` (новый): чистое состояние аккордеона капсулы —
  `initialCapsuleState`, `toggleCapsule` (открытие сбрасывает `appearedAt`,
  повторное разворачивание не стреляет UNDO_AUTO_COLLAPSE повторно),
  `closeCapsuleOnSheetChange`, `trackCapsuleAppearance` (момент первого появления
  капсулы → окно UNDO), `shouldEmitUndo` (окно 30с, `appearedAt == null → false`).
- `test/capsule-ui.test.js` (11): initial, toggle открыть/закрыть ту же ветку,
  смена ветки, сброс appearedAt при открытии, закрытие при смене листа,
  не трогает при том же листе, trackAppearance появление/пропажа/повторное
  появление, shouldEmitUndo в окне/вне окна/без капсулы.
- `npm test` 459/459 (448 + 11).
- `www/sw.js`: ASSETS + `capsule-ui.js`.
- `www/index.html`: import capsule-ui; `state.capsuleUi = initialCapsuleState()`;
  `render()` после `partitionNotes` — `trackCapsuleAppearance(state.capsuleUi, !!capsule, activeKey, now)`;
  капсула рендерится `.capsule`/`.capsule-head[data-action="toggle-capsule"]` (chev поворот 90° при открытии) +
  `.capsule-body` с `.capsule-note` по `capsule.notes` при открытии; toggle-обработчик —
  `shouldEmitUndo` → `UNDO_AUTO_COLLAPSE` через `makeEvent`+`applyAuditEventTo`
  (мутация полей `state.S_struct/eventsCount/lastReward`); `switchSheetTo` перед
  `render()` — `closeCapsuleOnSheetChange`.
- 7 тапов по «Версия приложения» в настройках (`id="appVersion"`, onclick
  `window.handleVersionTap`): `state.diagMode = !state.diagMode` + toast
  «Монитор открыт/скрыт» + class diag-on при выключении снимается.
- CSS: `.capsule` (oklch-border левая 3px + transition 1.5s), `.capsule-head`,
  `.chev.open` rotate 90deg, `.capsule-body` (border-top `var(--border, …)`),
  `.capsule-note`; `@supports not oklch` → `var(--muted)` (закрывающая скобка
  второго @supports добавлена — иначе правила после него проваливались внутрь
  @supports и `#app` терял свои объявления).
- Версия: `APP_VERSION 'v0.42'`, package.json 0.4.1 → 0.4.2. Коммит `df79e88`
  на `chore/ui-polish-and-hide-debug` → ff-merge `main` → push `origin/main`.
- Вне этапа (явно): `IGNORE_CAPSULE` (нет тоста «капсула свёрнута»),
  ползунок moodBias (читается, UI позже), `renderNoteRow`-helper для капсулы,
  сервисный монитор как отдельная вкладка (только флаг diagMode).

## ML-3 — oklch-markers (этап 3, 2026-12-08)

- `www/js/context-mood.js` (новый): чистые функции настроения листа — `tokenize`, `computeFeatures` (`f_due`/`f_action`/`f_entropy`, горизонт 24ч, ACTION_VERBS), `hashString` (FNV-1a), `stableHueShift(branchKey, range)` — детерминированный сдвиг тона по хэшу ветки (граф M5/IDF не нужен для MVP), `moodToOKLCH` (поток→фокус: hue 145→195, хрома 0.04..0.07, lightness 0.72), `cssVarsForMood`, `computeMood` (композиция: features → C_tension → deltaH → oklch).
- `test/context-mood.test.js` (10): токенизация, пустые фичи, f_due, f_action, хэш детерминирован, stableHueShift в диапазоне + пустой ключ = 0, OKLCH сдвиг фокус/хрома, клип C_tension, CSS-строки, стабильность по branchKey.
- `npm test` 448/448.
- Внедрение (применение, не математика): `index.html` — import `computeMood`/`cssVarsForMood`; `render()` после `filterBySheet` вычисляет mood по `sheet` и ставит `--accent-h/c/l` на documentElement; `state.lastMood = mood`; state init + `moodBias: 0, lastMood: null, capsuleCount: 0`.
- CSS: `:root` fallback `--accent-h:145 --accent-c:0.04 --accent-l:0.72` (light/dark/force-dark); `.capsule-count` border-left через `oklch(var(--accent-l) var(--accent-c) var(--accent-h))` + transition 1.5s; `@supports not (color: oklch(0 0 0))` → `var(--muted)`.
- `www/sw.js`: ASSETS + `context-mood.js`.
- Версия: `APP_VERSION 'v0.41'`, package.json 0.4.0 → 0.4.1.
- Коммит `cfee0b8` на `feat/oklch-markers` → ff-merge `main` → push `origin/main`.
- Вне этапа (явно): UI-аккордеон капсулы, ползунок «Характер листа» (state.moodBias читается, UI позже), граф M5/IDF-центроиды, сервисный монитор под 7 тапов.

## ML-2 — branch-capsules (этап 2.1–2.3, 2026-12-08)

- `www/js/sheet-policy.js` (новый): `computeCollapseThreshold` (`T_collapse = round(4+(1-S)*8)`), `partitionNotes` (surfaced/hidden/capsule по `salience > thetaSurface`).
- `www/js/audit-rewards.js` (новый): `REWARDS` (`OPEN_BRANCH_SHEET +0.4`, `REASSIGN_BRANCH +0.3`, `UNDO_AUTO_COLLAPSE -0.5`, `IGNORE_CAPSULE -0.2`), `rewardForEvent`, `shouldCountEvent`, `applyAuditEvent` (композиция чистая через `updateSStruct`).
- `test/sheet-policy.test.js` (12), `test/audit-rewards.test.js` (9). `npm test` 438/438.
- `www/js/sheets.js`: `computeSheets(notes, opts={})` — при `opts.S_struct` порог = `computeCollapseThreshold` (применение; математика в sheet-policy). Дефолт `TUNING.SHEET_OVERFLOW_THRESHOLD` сохранён.
- `www/js/audit.js`: `applyAuditEventTo(state, event, opts)` — делегирование в audit-rewards, только применение результата.
- `www/index.html`: `state.S_struct/eventsCount/lastReward` (0.5/0/0); `render()` — `partitionNotes` для `open` (surfaced в рендер, `capsule.count` → DOM «Капсула · N», аккордеон — позже); `switchSheetTo` → событие `OPEN_BRANCH_SHEET` + применение к state; `openBranchMenu` (переназначение ветки) → `REASSIGN_BRANCH` + применение (`from` до `Corrections.correct`).
- `www/sw.js`: ASSETS + `sheet-policy.js`, `audit-rewards.js`.
- Коммит `56de552` на `feat/branch-capsules` → ff-merge `main` → push.
- Отдельно: `chore 5ad51e7` — «приложение блокноt/» исключена из индекса (root `.gitignore`), мусор не коммитится.

## Рамка «Что мы делаем» — 2026-12-08

## Рамка «Что мы делаем» — 2026-12-08

Зафиксировано в `CLAUDE.md` (не в коде): продукт = «Живой блокнот»; текст про поиск решений — методология-линза (инварианты → эвристики → ландшафт → тупик → переключение), не ТЗ плагина и не зависимость; `dom-memory-plugin`/`search_kernel` — не продукт. Этапы: `feat/ml-state-model` → `feat/branch-capsules` → `feat/oklch-markers` → `chore/ui-polish-and-hide-debug`.

## ML-14 — DL-007 control.js: система управления по платформам (2026-12-08, db968f1, v0.49)

`www/js/control.js` (новый) + `PLATFORMS.EXT` в platform.js + `test/control.test.js` (11 блоков факт, заголовок пасты «14») + интеграция index.html (импорт installControlSystem/getViewportMetrics; установка после applyPlatformClass c onBack/onPause/onResume → state.controlProfile; §5.4 инлайн-keydown Escape при input==='pointer+keyboard') + sw.js ASSETS control.js + версия v0.49 (title v0.49, const APP_VERSION v0.49, package.json 0.4.9 — три места, правило ML-13). 584→595 (факт `node --test` 595/595; paste-arithmetic §8 ошибочна дважды, сумма 595 совпала случайно — журнал DL-007). §5.3: букв `isTouch/isMouse` в index.html grep 0 — замена не требовалась (isCompatMouse — жесты DL-003, не тронут). Браузерный путь не исполняется node:test (флаг честности тот же; рантайм после пересборки Pages → v0.49: Esc-меню/капсула, N-фокус, Ctrl+M — отдельная фаза при слове). gh-pages: title v0.49 + control.js актив после пуша (проверка origin после заливки). Апк — фоновый proc. DL-008 (feat/control-shortcuts) — очередь пользователя (следующий: installShortcuts вместо §5.4 инлайна, v0.50).

## ML-15 — DL-008 shortcuts.js: клавиатурный слой (2026-12-08, 0637ff0, v0.50)

`www/js/shortcuts.js` (новый) + `test/shortcuts.test.js` (18 блоков факт) + index.html: import `SHORTCUT_ACTIONS/installShortcuts`, `focusNoteByDelta` + `installShortcuts` единая точка после `installControlSystem` (инлайн §5.4 DL-007 удалён — дубля Esc нет), `state.shortcutsActive:false` в init, CSS `.note.focused` (oklch accent outline) в head `<style>`; sw.js ASSETS `./js/shortcuts.js`; версия v0.50 тремя местами (const APP_VERSION 'v0.50', `<title>Живой блокнот · v0.50</title>`, package.json 0.5.0 — правило ML-13). `node --test` 595→**613/613** (заголовок пасты «18» = 18 блоков тела; арифметика пасты §7 «583+18=601» — база 583 ошибочна, факт 595+18). gh-pages: title v0.50 + shortcuts.js после пуша (проверка origin после заливки). Открыто: живой сайт v0.50 после пересборки Pages (DL-002 регламент + §9 DL-008: Esc-меню/капсула, ↑/↓ .note.focused, N→#draft/textarea, Ctrl+M, window.__undo — browser_exec при слове), APK фон (proc_f15f6e7dcfe8; решение Releases.v.android/ по факту), DL-009 feat/undo-stack (window.__undo с глубиной — очередь), chore/ui-polish.

## ML-16 — DL-007×APK сборка НЕ состоялась (2026-12-09, факт; Releases откладывается — артефакта нет)

Цепочка остановлена на факте (лог-факты, не память): npx-угадайка bin → «Unknown command» ×2; npm i -D --legacy-peer-deps cli/core/android@6 exit 0 (core 6.2.4, bin-файл `capacitor` — детерминированный node-вызов); eresolve: node_modules уже нёс android@8.6.3 (ранние npx@latest) — прошлая причина; `capacitor add android` success 104ms + gradlew.bat; `cap copy` exit 0, grep `APP_VERSION = 'v0.50'` ВНУТРИ assets/public/index.html — честный web-слой v0.50 в apk-to-be (не ярлык); assembleDebug: не-ASCII-гейт «Desktop/приложение блокнот» снят (overridePathCheck локальный gitignored — в историю не идёт), затем детерминированный ФАКТ `Failed to create Jar .../caches/jars-9/.../bcprov-jdk18on-1.79.jar` при GRADLE_USER_HOME → ASCII Temp/gh (тот же fail), rm кэша + предзагрузка ТОЧНОГО jar из Maven Central (8 575 537 б, имя из строки ошибки) → gradle всё равно «create Jar»; микропроба shell `.jar`-create в том же каталоге OK, путь 107 симв < MAX_PATH 260 → НЕ FS-ACL/длина: запись .jar падает на gradle-jvm уровне (предзагрузка игнорируется; write/rename temp→final блокируется процессом — вероятен Defender CFA/AV java.exe в USERPROFILE/Temp — гипотеза, помечена). «Caused by» в лог не попал; дальнейших дорогих прогонов нет (правило). Дата-порог (слово пользователя): (1) исключение java.exe из Defender CFA USERPROFILE/Temp (системная правка), (2) копия репо в ASCII C:/btn + сборка там, (3) Node 24 + cli@latest (cli@latest требует Node>=24 — блокирующий факт машины), (4) принять «apk на этой машине не собирается» (web v0.50 — честный артефакт; Releases ждёт машины где gradle пишет jar). Release v0.50-android НЕ создан (нет артефакта; пустой release-заголовок «v0.50» = та же ложь, что устаревший 4.2M от 27.11; origin/main apk не льётся — правило держится, в истории сессии ни одного apk-коммита). Локально для повтора (в историю НЕ идёт): android/ физически жив (gradlew.bat), capacitor.config.json СНЯТ с индекса (gitignored-правило в .gitignore — docs-коммит), package.json/lock восстановлены HEAD 0.5.0 (@capacitor/*@6 в node_modules физически gitignored), tracked android/* → `git checkout -- android` в HEAD (regen cap-шаблона и следы rm цепочек убраны из дерева; main web-чистый кроме docs-правила+журнала). ФАКТ-ИСПРАВЛЕНИЕ (git status --short авторитетнее): origin/main ОТСЛЕЖИВАЕТ android/* (c2ed446 «feat/android-in-repo» реально нёс дерево — «клади папку в гитхаб» исполнено историей; ранний «ls-tree 0 android/*» — сбой вложенного grep/MSYS, не факт; правило «android вне репо» (DL-000) нарушено происхождением — историю не переписываю ff-only/необратимо; судьба origin/android/* (оставить/вычистить revert'ом) — слово пользователя). DL-009 feat/undo-stack — очередь (после слова по APK-ветке).

## UI-1 — рассинхрон интерфейса и бекенда (2026-12-13, 2088566..ebf187f, origin/feature/fix-gh-pages-utf8-serve ff)

- 5 fix-коммитов волны: 2088566 fix(audit) pending после дедупа / lost только при фактической потере / flush не сдвигает сбойное событие до записи (R-10, TD-DEV-10/11) / DEFAULT_APP_VERSION из constants.js; 0629ae6 fix(app) токен рендера monitor+главный лист (TD-DEV-3 read-skew) + typeof-гарды renderLogs + APP_VERSION единственный источник constants.js (ML-13); 1311da4 fix(import) + 892a162 test(import) числовые text/branch/from/to в training_log — ошибка валидации (TD-DEV-4); 3e1c74f test(audit) R-1 цепь fallback→export дедуп→flush→training_log (4 теста, без devDep, fake-indexeddb отклонён — 85 пакетов, первая зависимость в нулевую серию); c58334d/ebf187f docs (регистр TD-DEV-3/4/10/11/28 + ARCHITECTURE §17, правка зонда window.Audit).
- node --test 673/673/0 — реальный вывод последнего прогона; check-diff по скоупу clean (после вычистки добавленных комментариев audit.js до бюджета); git status вне скоупа — harness-шум (.agents/.opencode regen, www/js/.megamemory), не мой.
- Доказательства живого origin (dropingcat.github.io/livenotepad): fetch no-store 200 — index.html(51602)/app.js(275610)/sw.js(6608) UTF-16LE (BOM ff fe, NUL ≈ половина, app.js байт-в-байт = артефакт fix-gh-pages-utf8-serve), constants.js/manifest чистые; дерево чистое (title «Живой блокнот · v0.54», APP_VERSION v0.54, sw cache livenotepad-v0.54). Браузер (firefox-2 dedicated через `browse firefox --dedicated`, вкладка закрыта после захвата): консоль живого origin `pageerror: SyntaxError: illegal character U+FFFD` при загрузке /js/app.js — единственный module-script на странице → именно он не парсится → оболочка рендерится, скрипты ею не управляют (#list 0 детей, SW .../sw.js активирован — свежая вкладка берёт битые сетевые байты, старый кэш маскировал). Правка зонда 2026-12-13: window.Audit UNDEFINED на ОБОИХ origin включая рабочий localhost (0 консольных ошибок, оболочка работает) — зондальный артефакт, НЕ доказательство; доказательство = U+FFFD живого origin против чистой консоли localhost на чистых байтах диска.
- Локальный смоук (node scripts/serve.js :8080 фон PID 11484 + firefox-2): загрузка 0 ошибок консоли, заголовок v0.54, статическая оболочка (Открыть монитор / Новая задача / Листик) на месте; #draft заполняется, Enter доходит до keydown-хендлера (значение очищается), boot-рендер списка в профиле не завершился (list 0 детей) — настоящий IDB-смоук R-1 через приложение отложен (TD-DEV-7).
- Открыто (правило репозитория: деплой только CI/CD; ручной деплой из сессии агента запрещён — «делай» не снимает): TD-DEV-28 — живой origin чинит `git subtree push --prefix www origin gh-pages` (ваш терминал/CI), затем мой байтовый пин (null-частоты BOM 0 у трёх файлов + title v0.54) → закрытие. TD-DEV-7 — idb-глобальная нога R-1: семантика закрыта test/audit-idb.test.js (4); настоящий IndexedDB-прогон после чистых байт origin (приложение загрузится → зонд R-1 add-note→reload persist + клик-гонка вкладок монитора как доказательство TD-DEV-3) или рабочего localhost boot — отдельная задача по слову.
- Паттерн browse закреплён для следующих волн: `browse firefox --dedicated` (ваши окна и приватные не трогает), relay 127.0.0.1:19988, вкладку закрывать после захвата, профиль остаётся. Память: megamemory fix-ui-backend-desync (дополнено доказательствами/коммитами/открытым).