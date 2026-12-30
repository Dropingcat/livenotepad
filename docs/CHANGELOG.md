# Изменения

## 2026-12-30 — Android 0.69-preview.4

- [Картотека на телефоне](GETTING_STARTED.md#картотека-на-android) занимает весь экран. Календарь открывается по дате, поиск и фильтры — по кнопке в шапке.
- В горизонтальной ориентации время, текст и ветка короткой записи помещаются в одну строку. Прокрутка позволяет дойти до последней записи.
- Стикеры в стопке можно перелистывать и переносить по одному. При возврате на панель стикер сохраняется в списке для повторного использования.

Сайт остаётся на версии 0.69.2. Сценарии Android проверены в браузере, проверка на телефоне ещё впереди.

## 2026-12-29 — сайт 0.69.2

[Открыть блокнот](https://dropingcat.github.io/livenotepad/) · [Как пользоваться](GETTING_STARTED.md) · [Публикация](https://github.com/Dropingcat/livenotepad/commit/df6ba9dd1cf9a3582af0a1404d00fefd5c82daba)

- На основном адресе теперь одна версия. Старая ссылка открывает записи превью. Если браузер хранит оба набора записей, между ними можно [переключаться](PWA.md#где-записи-из-превью).
- «Вид» оставляет под рукой бумагу и маркер. Остальные настройки открываются на отдельном листе.
- На телефоне завершить дело можно свайпом влево или через меню записи. Обычное касание больше не меняет статус.
- Семь нажатий на версию открывают монитор. Диагностика включается отдельно.
- Стили и код встроены в стартовую страницу. После успешной установки кеша лист доступен без сети.

## 2026-12-28 — предварительная версия 0.69

- В Картотеке появились «История» и «Поток», переход по датам, поиск и фильтры.
- На запись можно приклеить несколько стикеров, выбрать главные и поменять их порядок.
- Появились сохранение черновика, настройка веток и отдельная сверка записи через Cloud.ru.
- Для Android подготовлена тестовая сборка 0.69-preview.2.

## 2026-12-18 — v0.67: регистры роли и контекст заметок
- `ROLE_REGISTERS`: утро/день/вечер/забота у каждой роли; `pickRegister` — по времени и просрочке ≥2 дней.
- `computeGuardianContext`: серия дней, завершено за неделю, любимая ветка, возраст просрочки (только агрегаты).
- Промпт разрешает упомянуть один факт; payload несёт `streakDays/maxOverdueDays/weekCompleted/favoriteBranch`.
- Тесты 33/33 в guardian-наборе (регистры с фиксированным временем, агрегаты, приватность).

## 2026-12-18 — v0.66: «домик» хранителя
- Постоянная кнопка-домик в правом нижнем углу: аватар роли, мягкое покачивание, `aria-label`, `aria-pressed`; клик — пузырёк, повторный клик или Esc — закрыть.
- Пузырёк поднят над домиком (bottom 78px); при `off` домик скрыт; смена роли меняет иконку.
- Замер длительности: модель генерирует 535–1090 completion-токенов (reasoning), 6.3–12.2 с; параметры подавления не действуют, 37B/3-Ultra на ключе → 402. Решение — prefetch+кэш (следующая капсула).

## 2026-12-18 — v0.65: таймаут под реальную задержку 7 с
- Замер из браузера: запрос 7.1 с (модель отдаёт reasoning), 6.5 с обрывал его; `TIMEOUT_MS` → 10000, пузырёк с ключом ждёт до 9.5 с.
- Промпт ужат до 4 строк, `max_tokens` 48 — короче генерация; правило «без рассуждений».

## 2026-12-18 — v0.64: голос хранителя вместо отчёта
- Промпт LLM по ролям: одна живая фраза ≤90 символов, без списков цифр, нулей и «+N», ветки словами (было «Вечер. Быт впереди: +6, сделано 0, 1 просрочена»).
- Шаблон и payload получают имя ветки (`быт`), а не ключ (`byt`); при смене роли кэш ответов очищается.
- Индикатор «думаю…» на время ожидания LLM; тесты 33/33 (промпт ролей, роль в ключе кэша, имена веток).

## 2026-12-18 — v0.63: LLM-канал доживает до ответа cloud.ru
- Замер живьём: 200 за 4443 мс, клиентский таймаут 2000 мс отбрасывал все ответы — LLM в браузере был выключен.
- `TIMEOUT_MS` 2000 → 6500; пузырёк с ключом ждёт ответ до 6 с и продлевает показ на 3.7 с после подмены.
- Регресс `R-LAT`: медленный ответ 3 с принимается и кэшируется; деплой v0.63.

## 2026-12-18 — v0.62: title/footer в index.html синхронизируются
- `scripts/sync-version.mjs` теперь пишет display-версию в `<title>` и `<footer id="footer">` — раньше они дрейфовали (v0.54 при v0.61).
- Bump 0.6.1 → 0.6.2 (v0.62), package-lock выровнен.

## 2026-12-18 — v0.61: деплой пакета №4 + приватность публичных доков
- Bump 0.6.0 → 0.6.1 (display v0.61): sync-version и docgen в релизном гейте.
- Санитизация: LAN-адрес → `http://<IP-компьютера>:8080`, имя Wi-Fi и подсеть убраны; локальные пути (`C:\Users\...`, путь скрипта) вычищены из README, `docs/PREVIEW.md`, `docs/GETTING_STARTED.md`, `docs/PWA.md`, `docs/PROBLEMS_REGISTER.md` и архивных dispatch-логов; `scripts/release.mjs` и `scripts/llm-live-check.mjs` берут `.env` через `os.homedir()` / `HERMES_PROFILE_ENV`.
- Гейт: шаг очистки gh-pages — `.runs`, `node_modules`, `android`, `dist`, `extension`, `test-*.log`, `deepseek_html_*.html`, html с кириллицей в имени; `.github`/`.gitignore` сохраняются.

## 2026-12-18 — guardian-batch4-verify: независимое ревью пакета №4
- Два ревью на `cloudru/GigaChat/GigaChat-4-708B-A41` (A — LLM-клиент; B1/B2 — шаблоны, память, дайджест); 8 находок: 5 принято, 3 отклонены с причиной (`review-a.md`, `review-b.md` в архиве change).
- Исправлено: поздняя запись кэша после таймаута (флаг `settled`), `…` сверх лимита 40 в `truncateNote`, `NaN`/`Infinity` в `renderTemplate`, ссылка на `favorites` в `recordReaction`.
- Регресс +5 тестов: guardian-наборы 51/51; полный прогон 903 теста — 865 pass / 38 fail, те же 38 посторонних падений, что и до правок (baseline 898/860/38).

## 2026-12-16 — docs-refresh: v0.6.0 (features)
- Версия 0.5.4 → 0.6.0: хранитель ML (шаблоны/память/дайджест/LLM-клиент, режимы cloud|proxy), палитры (5 токенов --surface/--text/--border/--label-mix/--mood-from/--mood-to/--flip-ms), приоритет+маркеры (.note-marker m0–m3), счётчики (stats-count/postpone/stall_eval), движение/FLIP (resolveFlipDuration 200 мс), контраст-хелпер (test/helpers/contrast.js, 5 палитр × 5 веток ≥3:1), санитайзер импорта (sanitize.js), единый источник версии (sync-version.mjs + version-sync.test.js D-01..D-04).
- v0.54 (2026-12-13): fix(audit) pending/дедуп/lost (TD-DEV-10/11), токен рендера monitor+лист (TD-DEV-3), числовые text/branch/from/to в training_log (TD-DEV-4), R-1 цепь fallback→export, docs регистр TD-DEV-3/4/10/11/28. 673/673.
- v0.53 (2026-12-12): docs-consistency + version-sync гейт; 52 модуля в ARCHITECTURE.md.
- v0.52 (2026-12-11): guardian-templates/memory/digest/llm модули (проводка в app.js — T1), приоритет comparePriority/markerFor (T2), stats-count wiring (T3), FLIP капсулы + контраст-матрица (T4).
- v0.51 (2026-12-10): sync-version.mjs displayForm (однозначный патч), APP_VERSION/CACHE из package.json.

## 2026-12-08 — feat(control-shortcuts): DL-008 shortcuts.js (клавиатурный слой), v0.50 (0637ff0)
- `www/js/shortcuts.js` (новый): `SHORTCUT_ACTIONS`, `isEditableTarget`, `resolveShortcut(profile,event,context)` (чистая резолюция; editable — только Escape, Ctrl+Z/стрелки нативные; Ctrl+Shift+Z null; UNDO/Esc/↑/↓/n/Ctrl+M/?), `installShortcuts(env,handlers,getContext)→{active,uninstall}` (touch→active:false без listener).
- Интеграция index.html: импорт + `focusNoteByDelta` + `installShortcuts` единой точкой после `installControlSystem` (Esc: branchMenu.visible → diagMode → капсула; UNDO точка window.__undo; ↑/↓ фокус .note.focused scrollIntoView nearest; NEW_NOTE #input/textarea; TOGGLE_MONITOR diagMode; HELP toast), `state.shortcutsActive`, CSS `.note.focused`.
- sw.js ASSETS + `./js/shortcuts.js`. Версия v0.50 в трёх местах (const APP_VERSION, `<title>`, package.json 0.5.0 — правило ML-13).
- `node --test` 613/613 (595+18; паста §7 «583+18=601» — база 583 ошибочна, факт 595+18=613; заголовок «18» верный).
- Инлайн §5.4 DL-007 (keydown Escape) удалён — дубля обработчиков нет.
- Открыто: живой сайт v0.50 после Pages (DL-002 регламент + §9 DL-008 — browser_exec при слове), APK фон (proc; решение Releases/по факту), DL-009 feat/undo-stack (очередь), chore/ui-polish.

## 2026-12-08 — feat(control-system): DL-007 control.js (платформенные input/navigation/lifecycle/viewport), v0.49 (db968f1)

## 2026-12-08 — feat(control-system): DL-007 control.js (платформенные input/navigation/lifecycle/viewport), v0.49 (db968f1)
- `www/js/control.js` (новый): detectControlProfile (APK: hardware-back/capacitor/touch/long-press; WEB-M: history/address-bar/touch; WEB-D: fixed-panel/keyboard/right-click; EXT: host='extension'), installControlSystem (единственная точка listeners, uninstall), getViewportMetrics (usableHeight, не 100vh). `PLATFORMS.EXT` в platform.js (хост говорит сам). Контракт: никаких if(isAPK) вне control.js.
- `test/control.test.js` — 11 блоков пасты (заголовок «14» — факт 11, в журнале DL-007); index.html: импорт + установка после applyPlatformClass (onBack/onPause/onResume → state.controlProfile) + §5.4 инлайн-Esc при input==='pointer+keyboard' (DL-008 заменит на installShortcuts — без дубля обработчиков); sw.js ASSETS +control.js.
- `node --test` 595/595 (584+11; paste-arithmetic §8 ошибочна дважды — сумма 595 совпала случайно, задокументировано).
- Версия v0.49 в трёх местах (const APP_VERSION, `<title>Живой блокнот · v0.49</title>`, package.json 0.4.9 — правило ML-13/третьим местом title).
- §5.3: букв `isTouch/isMouse` в index.html grep 0 → замена не требовалась (isCompatMouse — слой жестов DL-003, не тронут).
- Открыто: живой сайт v0.49 после пересборки Pages (DL-002 регламент + §9 DL-007 — Esc/капсула, N-фокус, Ctrl+M — browser_exec при слове), APK фон (proc_f15f6e7dcfe8; решение Releases.v.android/ по факту сборки), DL-008 в очереди пользователя (installShortcuts вместо §5.4, v0.50), publish карточки при факте apk.

## 2026-12-08 — chore(index): title сайта `Живой блокнот · v0.48` синхрон с APP_VERSION (66729e9)

## 2026-12-08 — chore(index): title сайта `Живой блокнот · v0.48` синхрон с APP_VERSION (66729e9)
- Живая страница (Pages) отдавала `<title>v0.4` при `APP_VERSION='v0.48'` (плюс в живой served-сборке нет window.__exportTraining и #appVersion — проба шла по старому билду; Pages катит 793cb1b/66729e9 после пуша). Правило bump: <title> + const APP_VERSION + package.json — три места. gh-pages f85c191 title v0.48 проверен на origin.
- Заливка gh-pages ранее (793cb1b): www-оболочка v0.48 + bandit cold-arm fix (DL-006) — дельта 1 файл (js/bandit-policy.js n-floor).

## 2026-12-08 — test(bandit-policy): холодная рука в warm-контексте исследуется (7a23c01, DL-006 красный→зелёный)
- По правилу пользователя («сначала тест, потом фикс chooseArm, не „на всякий случай“»): добавлен тест (test/bandit-policy.test.js) — warm-контекст total>0, обученная 0.02 (mean -1, n=5), холодная 0.08 (n=0), exploration 0.5 → выбор 0.08; на прежнем sentinel красный (№97: выбиралась обученная 0.02, холодная не исследовалась).
- Фикс www/js/bandit-policy.js chooseArm: n=0 → Infinity только при ctx.total===0 (первый шаг контекста обязан взять руку + без NaN log(1)/0); при total>0 конечный счёт с полом max(n,1) — холодная исследуема, но не перетирает обученный лучший (тесты 88/90/560 держатся; противоречие пасты §2 «Infinity sentinel» vs тест 90 разрешено в пользу обоих).
- Не доказательство прод-сходимости: засев warm n=1 в runSyntheticBandit только защита синтетики от sentinel (детерминизм seed сохранён) — записано в DEVELOPER_LOG DL-006.
- `node --test` 584/584 (583 + 1; красный→зелёный факт прогона: 583/584 до фикса, 584/584 после).
- Вне этапа: DL-001..DL-006 (DONE v0.44-v0.48), ML-9..ML-11.

## 2026-12-08 — feat(contextual-bandits): DL-002 ignore-capsule-toast + DL-006 bandit/synthetic/training, v0.48 (8f076f1)
- Совместный залив двух паст (index.html/sw.js/ml-config.js/DEVELOPER_LOG пересекаются — одна запись истории, журнал DL-006; ветка feat/contextual-bandits → ff main → push main + ветка).
- DL-002: capsule-ui.js shouldEmitIgnore/markIgnoreEmitted/ignoreEmitted (toggleCapsule не сбрасывает appearedBranchKey — видимость≠открытие; trackCapsuleAppearance сбрасывает ignoreEmitted); ml-config.js capsule.ignoreWindowMs 30000 [5000,120000]; index.html showCapsuleToast («Свернул в капсулу · N»/«Развернуть» → UNDO_AUTO_COLLAPSE; таймер windowMs+500 → IGNORE_CAPSULE, markIgnoreEmitted), render() — тост только при переходе «нет→есть», capsule===null чистит таймер; state.capsuleIgnoreTimer. +7 тестов (capsule-ui.test.js).
- DL-006: bandit-policy.js (UCB1 arms [0.02..0.2], cold/warm/hot, load/saveBandit, 12 тестов); synthetic-events.js (mulberry32 + 4 распределения + runSyntheticBandit, 10 тестов; холодный 'warm' засевается n=1/рука — отклонение от пасты §3, журнал DL-006: sentinel Infinity только при ctx.total===0, иначе n=0-руки не исследовались бы после первого шага и сходимость asymmetric не достигалась); training-audit.js (append-only журнал, кап 5000, summarizeTraining/exportTrainingLog, 10 тестов); ml-config.js bandit.minEvents 100 [50,500], bandit.exploration 0.5 [0.1,2], training.maxRecords 5000 [100,20000]; index.html state.bandit + applyMlEvent (alpha из chooseArm при eventsCount>=100, иначе sStruct.alpha v0.47; журнал обучения S_before/S_after/config; saveBandit при reward≠0; калибровка DL-005 сохранена); renderLearningTab +4 строки; window.__exportTraining/__clearTraining (8.4). sw.js ASSETS +3 модуля.
- audit.js: applyAuditEventTo принимает opts.alpha → updateSStruct (минимальная правка ядра в том же коммите; контракт v0.41 сохранён; без неё выбор бандита не доходил до EMA — молчаливый отказ контракта; в DEVELOPER_LOG DL-006 зафиксировано).
- Версия: index.html v0.48, package.json 0.4.8 (sw.js без изменений).
- `node --test` 583/583 (544 + 39; факт прогона). Браузерный путь (тост/applyMlEvent/сводка) node:test не исполняет — флаг честности: модули покрыты тестами пасты, интеграция wired по коду, runtime откроет v0.48.
- DEVELOPER_LOG: DL-002→DONE(v0.48), DL-006→DONE(v0.48); дубли BACKLOG DL-002/DL-006 вычищены; DL-003/004a/b/004/005 не тронуты.

## 2026-12-08 — feat(android): папка android/ в репозиторий (c2ed446)
- Явное решение пользователя («клади папку андроид в гит хаб»): корень `.gitignore`
  снимает `android/` → `android/.gradle/`, `android/.kotlin/`, `android/**/build/`
  остаются вне истории (регенерируемые кэши/сборки), исходники APK-сборки льются:
  55 путей в `origin/main`, 56 файлов/1005 строк, 0 файлов >100M (max<10M).
- `extension/js/`, `extension/manifest.json` — остаются gitignored (не android).
- DL-000 Platforms: Android IN repo (аннулирован «build outside repo» 2026-12-08).
- Коммит `c2ed446` (feat/android-in-repo) → ff `main` → push `main` + ветка.
- Тест-гейт не менялся (android вне node:test): 544/544.

## 2026-12-08 — refactor(render-note-row): DL-001 извлечение строки заметки в helper, v0.47
- `www/js/render-note-row.js` (новый, чистый, без DOM/IDB): `escapeHtml` (5 спецсимволов),
  `renderNoteRow(note, opts)` — variant sheet/capsule/panel, бейджи branch/due/pin
  (опции showBranch/showDue/showPin), compat-опции для байт-идентичного sheet-вывода
  текущего `renderNote()` (classes.completed:'closed', swipeBg+swipeBgText, branch+
  branchStyleFn, bodyWrap, dueHtml/diagHtml closure); капсула через variant:'capsule'
  (class `capsule-note note--capsule`, showBranch/showDue/showPin=false).
- `test/render-note-row.test.js` (16): escapeHtml 5 символов + null/undefined → '',
  renderNoteRow null/undefined/'x' → '', базовый sheet (байт-эталон), completed-класс,
  capsule/panel variant, экранирование текста, branch badge со style и null, due badge
  и null, pinned, showPin=false, showCompleted=false, кастомные классы.
- `www/index.html`: import { renderNoteRow }; `renderNote()` return → renderNoteRow(
  {variant:'sheet', now, classes:{completed:'closed'}, swipeBg:true, branch:true,
  branchStyleFn:branchStyle, bodyWrap:true, dueHtml:()=>dueHtml, diagHtml:()=>diagHtml});
  капсульный цикл → renderNoteRow({variant:'capsule', now, classes:{base:'capsule-note',
  capsule:'note--capsule'}, showBranch:false, showDue:false, showPin:false}).
- CSS: `.note--capsule` (значения старого `.capsule-note`), `.note--panel` (заглушка);
  `.capsule-note` правило сохранено алиасом.
- `www/sw.js` ASSETS + `./js/render-note-row.js`.
- `APP_VERSION 'v0.46'→'v0.47'`, package.json 0.4.6→0.4.7. `DEVELOPER_LOG.md`:
  DL-001 DONE (v0.47, ветка refactor/render-note-row, 16 тестов, инвариант sheet-строки
  WEB-M); DL-000 Platforms — Android: build outside repo (gitignored, 0 путей в
  origin/main 2026-12-08, локальная папка вне истории).
- `npm test` 544/544 (528 + 16). `git ls-tree origin/main | grep -cE '^www/'` = 42 (+1
  render-note-row.js после пуша).
- Коммит `17920cc` (`refactor/render-note-row`) → ff `main` → push `main` + ветка.
- Вне этапа: capsule data-id CSS.escape→escapeHtml (реальные id идентичны), текст
  капсулы экранируется (строгое улучшение; инвариант — sheet-строка); renderDeleted
  не мигрировался (паста 3.3-3.4 scope); golden-сверка `.note` — ручной шаг, браузер
  не исполнялся (не выдумываю); DL-002 (тост+IGNORE), DL-006 — BACKLOG.

## 2026-12-08 — feat(service-monitor): DL-004a ml-config + DL-004b монитор + DL-005 калибровка, v0.46
- `www/js/ml-config.js` (новый): ML_DEFAULTS/ML_BOUNDS (10 ключей, version=1),
  clampConfigValue/resolveConfig/loadConfig/saveConfig/getConfigValue (STORAGE_KEY
  livenotepad.mlConfig, клип при save, битый JSON→дефолт, fallback). 15 тестов.
- `www/js/service-monitor.js` (переписан §3 Захода 1): buildMonitorData с config-блоком
  (thetaSurface/collapseBase/collapseRange/alpha из state.mlConfig), 12 тестов.
- `www/js/ml-calibration.js` (новый Заход 2 §1): appendSalienceSample (валидность
  open>0/surfaced≤open, SALIENCE_STATS_MAX=200), shouldRecalibrate (разность событий,
  i<=0/NaN→false), calibrateThetaSurface (ratio vs targetRatio 0.3, step 0.1,
  minSamples из конфига, reasons insufficient/no-data/calibrated),
  calibrateAlpha (std S_struct vs targetStdDev 0.03, low→рост/high→падение),
  computeCalibration (resolveConfig-клип обоих ключей, changes[] с from/to/reason/
  actualRatio/stdDev, не мутирует вход). 16 тестов.
- `www/js/mood-bias.js`: biasToLabel/biasToAriaValueText с threshold (дефолт 0.6 из
  ML_DEFAULTS, обратная совместимость).
- `www/index.html`: import ml-config+ml-calibration; state.mlConfig/mlHistory/
  salienceStats/lastCalibrationAtEvents; render() дельта-push mlHistory (120) +
  salience-сэмпл после partition (200); thetaSurface из mlConfig в partitionNotes;
  applyMlEvent (единая точка: applyAuditEventTo + shouldRecalibrate по intervalEvents →
  computeCalibration → saveConfig localStorage, lastCalibrationAtEvents); 3 прямых
  applyAuditEventTo → applyMlEvent; moodBias wiring с threshold; renderLearningTab:
  config-строки θ surface/α + строка «Калибровка» (0 → без изменений).
- `www/sw.js` ASSETS: ml-config.js, ml-calibration.js.
- Версия `v0.45`→`v0.46`, package.json 0.4.5→0.4.6. Коммит `43f5fae`
  (`feat/user-prior-calibration`, ветка feat/user-prior-calibration) → ff `main` →
  push `main` + ветка.
- `DEVELOPER_LOG.md`: DL-004a/DL-004b DONE (v0.45), DL-005 DONE (v0.46).
- `npm test` 528/528 (497+15+16; 12 service-monitor без изменения счётчика).
- Правка по факту прогона: sparkline-литерал `'M 0 20.00'`→`'M 0.00 20.00'`
  (внутреннее противоречие пасты §3 toFixed(2), модуль вербатим, намерение сохранено);
  одна строка-теста, не код.
- Заходы 1 и 2 залиты одним коммитом этапа: index.html/sw.js/DEVELOPER_LOG несли
  хунки обоих заходов — разделение = хирургия истории; порядок внедрения пасты
  соблюдён пофайлово. Вне этапа: DL-001 renderNoteRow, DL-002 IGNORE_CAPSULE, DL-006.

## 2026-12-08 — feat(service-monitor): DL-004 вкладка «Обучение» (монитор ML), v0.45
- `www/js/service-monitor.js` (новый, чистые функции, без DOM): `HISTORY_MAX=120`,
  `pushHistory` (без мутации, не-объекты/не-массив→пусто, срез по maxPoints),
  `buildMonitorData(state,opts)` (дефолты, C_tension|null, capsuleCount приоритет
  opts, features null-safe, history-копия), `buildSparklinePath` (пусто/одна
  точка/мульти/кастомный min-max, toFixed(2)).
- `test/service-monitor.test.js` (12); `npm test` 497/497.
- `www/index.html`: import, `state.mlHistory=[]`, render() дельта-push истории
  после `state.lastMood=mood` (HISTORY_MAX=120 капает), `renderLearningTab()`
  (числа + svg-спарклайн S по истории, вкладка «Обучение» = M7 экран + панель,
  append не замена), CSS `.ml-panel/.ml-row/.ml-spark` (oklch-маркер).
- `www/sw.js`: ASSETS + service-monitor.js. `APP_VERSION 'v0.45'`, package.json
  0.4.4 → 0.4.5. `DEVELOPER_LOG.md` DL-004 → DONE (v0.45).
- Коммит `16c6cb7` (`feat/service-monitor`) → ff `main` → push `main` + ветка.
- Правка по факту прогона: литерал теста `startsWith('M 0 20.00')` →
  `'M 0.00 20.00'` (внутреннее противоречие пасты: модуль §1 toFixed(2); модуль
  вербатим, намерение теста сохранено).
- Вне этапа: DL-005 (decay полураспад 14 дней, чистая математика) следующая.

## 2026-12-08 — feat(mood-bias-slider): DL-003 ползунок «Характер листа», v0.44
- `www/js/mood-bias.js` (новый, чистый): `clampBias`/`loadBias`/`saveBias`
  (storage-инъекция, клип ±1, битое→0), `biasToLabel` (Поток/Авто/Фокус),
  `biasToAriaValueText`.
- `test/mood-bias.test.js` (11); `npm test` 485/485.
- `www/index.html`: state.moodBias = loadBias(window.localStorage) при старте
  (0 без ползунка = v0.43); renderSettings .setting-row + wiring (value/label/
  aria-valuetext, oninput → saveBias+state.moodBias+render() → oklch-маркер
  листа двигается через computeMood bias).
- CSS .setting-row/.setting-label/.setting-value/#moodBiasSlider (accent-color
  oklch(var(--accent-l) var(--accent-c) var(--accent-h))).
- `www/sw.js`: ASSETS + mood-bias.js. `APP_VERSION 'v0.44'`, package.json
  0.4.3 → 0.4.4. `DEVELOPER_LOG.md` DL-003 → DONE (v0.44).
- Коммит `5877ff6` (`feat/mood-bias-slider`) → ff `main` → push `main` + ветка.
- Вне этапа: DL-001/002/004/005/006 по плану (DL-004 теперь разблокирован).

## 2026-12-08 — feat(platform-adapter): DL-000 (адаптер платформ), v0.43
- `DEVELOPER_LOG.md` (новый): журнал контрактов DL-000..DL-006; Platform Matrix
  WEB-M/WEB-D/APK + EXT (browser-extension, собственный хост `extension/`);
  Platform Invariant (без `if(isPlatform)` в ядре, различия только css/platform.js/вход).
- `www/js/platform.js` (новый): detectPlatform/getPlatform/hapticLight/shareText
  (share→clipboard→none)/safeAreaInsets/applyPlatformClass; env-инъекция.
- `test/platform.test.js` (15); `npm test` 474/474.
- `www/css/platform.css` (новый): `:root --safe-area-*`, тост над safe-area (WEB-M/APK),
  `.sheet-panel` 420px + `.note-row:hover` (WEB-D).
- `www/sw.js`: ASSETS + platform.js + platform.css.
- `www/index.html`: import, head link, init до первого render() (applyPlatformClass +
  `--safe-area-top/bottom`), прямые navigator.share/window.__hapticLight/window.__shareNote
  → hapticLight()/await shareText(); `APP_VERSION 'v0.43'`.
- package.json 0.4.2 → 0.4.3. Коммит `bfbf59e` (`feat/platform-adapter`) → ff `main` → push.
- Вне этапа: пустые backlog-ветки DL-001..006 (порядок плана 3: ветка при старте контракта).

## 2026-12-08 — chore(ui-polish-and-hide-debug): этап 4 (капсула-аккордеон, 7 тапов, v0.42)
- `www/js/capsule-ui.js` (новый): чистое состояние аккордеона (toggleCapsule,
  closeCapsuleOnSheetChange, trackCapsuleAppearance, shouldEmitUndo 30с).
- `test/capsule-ui.test.js` (11); `npm test` 459/459.
- `www/index.html`: капсула-аккордеон в render() (`.capsule/.capsule-head/.capsule-body`),
  toggle → `UNDO_AUTO_COLLAPSE` в окне 30с через applyAuditEventTo; switchSheetTo
  closeCapsuleOnSheetChange; «Версия приложения» в настройках — 7 тапов → state.diagMode
  (монитор открыт/скрыт); state init capsuleUi; `APP_VERSION 'v0.42'`.
- `www/sw.js`: ASSETS + capsule-ui.js.
- CSS: .capsule (oklch-border-left + transition), chev.open rotate 90°, .capsule-body/note,
  @supports not oklch → var(--muted).
- package.json 0.4.1 → 0.4.2. Коммит `df79e88` → ff-merge `main` → push.
- Вне этапа: IGNORE_CAPSULE (нет тоста сворачивания), ползунок moodBias (UI позже),
  renderNoteRow-хелпер капсулы, сервисный монитор-вкладка.

## 2026-12-08 — feat(oklch-markers): этап 3 (настроение листа → oklch-маркеры)
- `www/js/context-mood.js` (новый): чистые функции — tokenize, computeFeatures (f_due/f_action/f_entropy), hashString (FNV-1a), stableHueShift (детерминированный тон по branchKey), moodToOKLCH (поток→фокус: hue 145→195, хрома 0.04..0.07, lightness 0.72), cssVarsForMood, computeMood (композиция).
- `test/context-mood.test.js` (10); `npm test` 448/448.
- Внедрение без математики: `index.html` render() — computeMood(sheet) → setProperty `--accent-h/c/l`; state.lastMood; init + moodBias/lastMood/capsuleCount.
- CSS: `:root` fallback `--accent-h:145 --accent-c:0.04 --accent-l:0.72` (light/dark/force-dark); `.capsule-count { border-left: 3px solid oklch(var(--accent-l) var(--accent-c) var(--accent-h)); transition: border-color 1.5s }`; `@supports not (color: oklch(0 0 0))` → `var(--muted)`.
- `www/sw.js`: ASSETS + `context-mood.js`.
- Версия: APP_VERSION 'v0.41', package.json 0.4.0 → 0.4.1.
- Коммит `cfee0b8` на `feat/oklch-markers` → ff-merge `main` → push.
- Вне этапа: аккордеон капсулы, ползунок moodBias, граф M5/IDF, монитор 7 тапов.

## 2026-12-08 — feat(branch-capsules): этап 2.1–2.3 (данные капсул + события аудита)
- `www/js/sheet-policy.js` (новый): `computeCollapseThreshold`, `partitionNotes` (surfaced/hidden/capsule).
- `www/js/audit-rewards.js` (новый): `REWARDS`, `rewardForEvent`, `shouldCountEvent`, `applyAuditEvent` (чистая композиция с `updateSStruct`).
- `test/sheet-policy.test.js` (12), `test/audit-rewards.test.js` (9); `npm test` 438/438.
- `www/js/sheets.js`: `computeSheets(notes, opts)` — порог из `opts.S_struct` через `computeCollapseThreshold`; дефолт TUNING сохранён.
- `www/js/audit.js`: `applyAuditEventTo` (делегирование, без математики).
- `www/index.html`: init state ML-полями; `render()` — `partitionNotes` (surfaced → лист, `capsule.count` → «Капсула · N»); `switchSheetTo` → `OPEN_BRANCH_SHEET`; `openBranchMenu` → `REASSIGN_BRANCH` (from до Corrections.correct).
- `www/sw.js`: ASSETS + `sheet-policy.js`, `audit-rewards.js`.
- `chore 5ad51e7`: «приложение блокноt/» — в root `.gitignore`, из индекса убрана.
- 2.4 (UI-аккордеон), thetaSurface в настройки, Contextual Bandits, буфер холодного старта — не входили (этап 3/позже).

## 2026-12-08 — feat(ml-state-model): этап 1 (чистые функции ядра)
- `www/js/adaptive-state.js` (новый): `clip01`, `sigmoid`, `updateSStruct` (холодный старт = `prior`, EMA после `minEvents` с `decay`), `computeCTension`, `computeSalience`.
- `test/adaptive-state.test.js` (новый): 11 тестов; `npm test` 417/417.
- Правка по факту теста: ветка `< minEvents` возвращает `prior` (контракт «холодный старт держит prior», `DEFAULTS.decay` остаётся 1 = без забывания на warm-пути).
- `www/sw.js`: ASSETS + `adaptive-state.js` (тест покрытия модулей).
- Коммит `18d9890` на `feat/ml-state-model` → ff-merge `main` → push `origin/main`.

## 2026-12-08 — Рамка «Что мы делаем» (CLAUDE.md)
- Зафиксирована рамка: продукт = «Живой блокнот» (`www/js/`, `sheets.js`, `adaptive-state.js`, `context-mood.js`, CSS-переменные, UI-аккордеон, капсулы, палитра).
- Текст про поиск решений = методология (линза: инварианты → эвристики → ландшафт → тупик → переключение), НЕ ТЗ отдельного плагина и НЕ код для встраивания.
- «Не продукт»: `dom-memory-plugin`, `search_kernel` — не тащим в блокнот как зависимость.
- Инварианты (чистый лист/local-first, математика в чистых функциях, 100% покрытие ядра `node:test`, без «декорации из if-else», UX-трение не растёт), эвристики, тупик типа B и порядок этапов (`feat/ml-state-model` → `feat/branch-capsules` → `feat/oklch-markers` → `chore/ui-polish-and-hide-debug`) записаны в `CLAUDE.md`.

## 2026-11-27 — M8: листы веток (v0.4)
- SHT-001 — модель листов: `www/js/sheets.js`, порог 5, `resolveSheetSwipe` (385 тестов)
- SHT-002 — интеграция: полоска листов, фильтрация рендера, клавиатура ←/→, тост с «Открыть» (390 тестов)
- SHT-003 — тост при исчезновении листа (390 тестов)
- SHT-004 — документация, APK, тег v0.4.0

## 2026-11-27 — M3/M4/M5/M6/M7

### M3 — обучение (362 теста)
- **M3-001** — noteIds, decay, JSONL (77b8530): `distinctNotes` через `noteIds`, `applyDecay`, JSONL-экспорт при импорте.
- **M3-002** — JSONL export, 22 seed bigrams (9930d5c): `SeedsClassifier`, 22 seed bigrams, `fallbackGuard`, `computeMetaFromEvidence`.
- **M3 complete** — thresholds, guard (9f6cc4c): иерархия сигналов (SEED > LEARNED > CONTEXT > FALLBACK), `branchSource`, дебаунс 5 с, разрыв 30 с, conflict ratio.

### M4 — контекст
- **M4-001** — ContextSnapshot, boot guard (ae2519d): `collectContext` группа C, web-срез, `bootGuard`, fallback только при textLikelihood < 0.4.

### M5 — граф и дайджест
- **M5-001** — entities, cooccurrence, DBv3 (22c7536): `extractEntities`, `computeCooccurrence`, `note_entities`, `entity_cooccurrence`, миграция DBv3.
- **M5-002** — IDF, clustering, digest (ad6d0fb): `computeEdgeWeight` (IDF + ветка + время, порог 0.3), `clusterNotes`, дайджест только при OVERDUE/DUE_TODAY.

### M6 — Capacitor
- **M6-001** — Capacitor init, plugins (fc07a35): оболочка, `www` как webDir, android platform, `capacitor.config.json`, native bridge.
- **M6-002** — share, haptics, notifications (5e16ec9): share menu, haptics, overdue notifications, splash screen.
- **M6-003** — icons, splash, build script: иконки, splash-экран, скрипт сборки Capacitor.

### M7 — полировка
- **M7-001** — settings, accessibility, force dark (88e732d): настройки темы, диагностика 7 тапов, экран «что выучено», `prefers-reduced-motion`, force dark theme, `AUDIT.log`.

### M0 — фундамент
- `www/index.html` из `блокнот_0_7.html`.
- Модули: constants, time, stopwords, distance, stemmer, classifier, due-parser, due-state, live-sheet.
- Тесты: 94/94.
- Приложение открывается через `npm run dev`.

### M1 — ядро листа
- Живой лист, тикер 60 сек, полночь (`nextMidnight`), resume (`visibilitychange`/`pageshow`/`focus`).
- Подпись срока, «Просрочено (N)», спящие ветки (14 дней), формы полосок, тёмная палитра.

### M2 — взаимодействие
- **AUD-001** — вкладки монитора: `setTab` вместо записи в свойство; APPROVE ревьюера и аудитора, браузерная проверка.
- **AUD-002a** — безопасный импорт:
  - `validateImport` (структура, типы, `createdAt`, `branchConfidence`, дубли, `logs`-алиас);
  - `planImport` (upsert заметок, max-слияние обучения, пересчёт meta, `userCurated` ИЛИ, дедуп логов);
  - `DB.mergeAll` — одна транзакция, `applyMergePlan` + `promTx` в `www/js/idb.js`, `tx.abort()` при синхронном сбое;
  - 171/171 тестов, браузерный гейт 10/10, `appHash`.
- **AUDIT-001** — аудит действий и ошибок + выгрузка: **закрыт**.
  - `APP_START`, действия, `ERROR` (window/promise/DB/render/import/export), `EXPORT_AUDIT`.
  - «Скачать аудит»/«Копировать», fallback-очередь, `pending`/`lost`, `counts.errors/failed`.
  - 203/203 тестов, браузерный гейт 10/10, `appHash fd4df2d9…`.
  - TD-DEV-9…13 — остаточные окна/покрытие; фильтры новых типов — 002c.
- **AUD-002a-fix2** — целостный `DB.getSnapshot()` для импорта (F-2): **закрыт**, APPROVE ревьюера и аудитора, 210/210 тестов, гейт 10/10 (битый импорт данные не меняет, `IMPORT result:error` пишется).
- **AUD-002b** — экспорт формат 4 (следующая).
- **AUD-002c** — журнал/фильтры монитора.
- **AUD-002d** — резервные копии, «заменить всё», сброс, восстановление.
- **AUD-003** — потеря ввода при Enter.
- **AUD-006** — CSS корзины/правки.
- **VERIFY-007** — браузерная проверка M2 с артефактами.
- **M6-PWA-001** — manifest/service worker/иконки, установка на Android, офлайн: **закрыт**.
  - Manifest `id/start_url/scope "./"`, standalone, иконки 192/512/maskable; SW network-first, offline fallback, `skipWaiting`/`claim`.
  - 217/217 тестов, `node --check`, PWA-гейт 6/6 на `localhost` и на Pages.
  - MIME Pages: `manifest.webmanifest` → `application/manifest+json`, `sw.js` → `application/javascript`.
  - TD-DEV-15/16 закрыты; TD-DEV-17 (точность отчёта) — OPEN, не блокирует.

### Документация
- **`docs/GETTING_STARTED.md`** — подробное руководство: что за приложение, открытие на компьютере, что значит «Установить приложение», отличия от вкладки, **жесты (выполнено/удаление/меню)**, проверка офлайна, сохранение аудита, где хранятся данные, разбор типовых проблем.
- README: раздел «Телефон» с шагами установки, актуальные 242 теста, ссылки на все доки.
- `docs/PWA.md` §2: пошаговая установка, таблица «вкладка ↔ приложение», признаки installability, troubleshooting.

### M2-UX-001 — жесты, мышь, корзина
- Свайп влево = **выполнено/снять**, удаление свайпом убрано.
- Удаление — только пункт **«Удалить»** в меню (long-press 300 мс): Листик + undo 3.5 с, события `UI{menuDelete}` + `DELETE`/`UNDO_DELETE`.
- Мышь: ЛКМ = выполнено, ПКМ = только меню, протяжка мышью ничего не делает (`e.button`/`e.buttons` проверяются).
- **Compatibility mouse events** после `touchend` подавлены: `touchend` с `{passive:false}` + `preventDefault()`, guard `sourceCapabilities.firesTouchEvents`/`lastTouchTs<700` во всех мышиных обработчиках, `user-select:none` на `.note`.
- Корзина — отдельный **свёрнутый** блок «Корзина · N» внизу листа; раскрытие не сбрасывает прокрутку; текст контрастный (4.83:1 / 7.36:1).
- Меню: `placeMenu` (раскрытие вверх, кламп по фактической высоте, `max-height` + прокрутка); клик-хвост после открытия/отпускания гасится окном 150 мс, осознанный тап по пункту работает.
- Новый `www/js/gestures.js` (`resolveTouchAction`/`resolveMouseAction`/`placeMenu`) + 25 тестов; `npm test` 242/242.
- Гейты: DOM **27/27**, real-touch **7/7** (`Input.dispatchTouchEvent`, mobile 390×844), `appHash 8268dc14…`, `consoleErrors: []`.
- Побочно: `gestures.js` в `ASSETS`, SW кэш `v2`, `toggleNote` пишет `reopenedAt`, `render()` без раннего `return`, `restoreNote`/`undoDelete` без ложного `UNDO_DELETE`.
- TD-DEV-18…21 — остаточные UX/гейт-вопросы (просроченные без меню, семантика окна меню, геометрия шага, мультитач вне заметки); не блокируют.

### Git / Pages
- Публичный репозиторий: `https://github.com/Dropingcat/livenotepad`.
- Live: `https://dropingcat.github.io/livenotepad/` (ветка `gh-pages`, содержимое `www/`).

### Техдолги
- `TD-DEV-1…8` — см. `docs/PROBLEMS_REGISTER.md`.

### Ресерч AUD-002a (Q1–Q9)
- `crypto.subtle` есть на localhost/Pages HTTPS и в Node; на LAN HTTP — нет; нужен JS fallback.
- Канонизация JSON зафиксирована; хэш только `data` + инварианты `counts/mode/sections`.
- Версии: `schemaVersion=4`, принимать 3/4, `formatVersion` отдельно.
- Старая сборка на формате 4 стирает базу (F-1) — релиз-нота, откат только снапшотом.
- Импорт читает baseline 4 транзакциями (F-2) — карта `AUD-002a-fix2` с `DB.getSnapshot()`.
- LAN HTTP без `subtle/randomUUID` (F-3) — fallback в приложении/аудите, checksum — в 002b.

## 2026-11-23 — процесс
- Гибридная фабрика: `docs/superpowers/specs/2026-11-23-factory-hybrid-design.md`.
- План M2: `docs/superpowers/plans/2026-11-23-m2-plan.md`.
- Дизайн импорта/экспорта: `docs/superpowers/specs/2026-11-23-import-export-design.md`.
- Дизайн аудита: `docs/superpowers/specs/2026-11-23-audit-design.md`.
- Git: публичный `Dropingcat/livenotepad`, GitHub Pages из `www/` (после AUDIT-001).
