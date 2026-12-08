# Developer Log — «Живой блокнот»

## Platform Matrix

| Код | Исполнение | Ввод | Особенности |
|-----|-----------|------|-------------|
| WEB-M | web, телефон | touch | PWA, safe-area, share API, haptics |
| WEB-D | web, десктоп-панель | mouse + keyboard | узкий viewport, hover, shortcuts |
| APK   | Capacitor APK | touch | WEB-M API + нативный статус-бар |
| EXT   | browser-extension (sidebar) | mouse + keyboard | собственный хост `extension/`, делит `www/js/*` где импортируется; окно/ввод — вне `www/js/*` |

## Platform Invariant

- `www/js/*` — общий для всех трёх (WEB-M, WEB-D, APK) и, где импортируется, для EXT. Никаких `if (isAPK)` в ядре.
- Различия — только в `www/css/` (breakpoints, hover), в `www/js/platform.js` (адаптер haptics/share/safe-area) и в точке входа. EXT имеет собственный хост (`extension/js/`) — платформенные проверки живут там, не в `www/js/*`.
- Любая новая фича обязана работать во всех трёх (WEB-M/WEB-D/APK); EXT — по контракту записи. Если где-то не работает — это баг, а не «позже».
- `npm test` не зависит от платформы. Платформенные проверки — ручные + smoke на APK.

Формат записи DL:
- ID, статус: BACKLOG | IN_PROGRESS | DONE | WONTFIX
- Platforms: WEB-M | WEB-D | APK (все три по умолчанию); EXT — если запись применима
- Контракт: что считается готовым (тесты + поведение)
- Ветка, зависимости, инвариант

---

## DL-000 — platform.js: адаптер платформы
- Статус: DONE (v0.43)
- Ветка: feat/platform-adapter
- Platforms: WEB-M, WEB-D, APK (EXT — собственный хост, вне `www/js/*`). Android: **IN repo** с `c2ed446` (2026-12-08, решение пользователя «клади папку андроид в гит хаб»): `android/` отслеживается (55 путей в `origin/main`: `app/src`, gradle-wrapper, build.gradle/settings.gradle/variables.gradle, capacitor.settings.gradle, capacitor-cordova-android-plugins/src, drawable/mipmap/values/xml) — APK-сборочные исходники видны кодеру; в истории НЕ держим регенерируемое: `android/.gradle/`, `android/.kotlin/`, `android/**/build/` (проверка пуша: 0 файлов >100M, максимум <10M; 23M локально, в историю вошло 56 файлов/1005 строк локально-измеренных; до заливки 0 путей `android/*` — фикс «build outside repo» от 2026-12-08 аннулирован: папка в репо). extension/js/ и extension/manifest.json остаются gitignored (не android).
- Контракт:
  - `www/js/platform.js` — чистые функции: `detectPlatform`, `getPlatform`, `hapticLight`, `shareText`, `safeAreaInsets`, `applyPlatformClass`.
  - Никаких `if (platform)` в `index.html` — только вызовы адаптера (прямые `navigator.share`/`window.__hapticLight` заменены на `shareText`/`hapticLight`).
  - CSS: `www/css/platform.css` — `:root { --safe-area-*: env(...) }`, классы `platform-web-mobile` / `platform-web-desktop` / `platform-apk` на `<html>`; тост над safe-area (WEB-M/APK), ширина панели (WEB-D), hover.
  - Инициализация до первого `render()`: `applyPlatformClass()` + `--safe-area-top/bottom` из `safeAreaInsets()`.
  - Тесты: `test/platform.test.js` (15): detectPlatform apk/coarse/default/приоритет, getPlatform без env, hapticLight через hapticFn/Capacitor.Haptics/false, shareText share/clipboard/none, safeAreaInsets чтение css/нули, applyPlatformClass ставит класс/снимает старые.
- Инвариант: без адаптера всё работает как в v0.42 (no-op).

## DL-001 — renderNoteRow как общий helper
- Статус: DONE (v0.47)
- Ветка: refactor/render-note-row
- Platforms: WEB-M (инвариант: вид строки не меняется), WEB-D, APK (EXT — делит www/js/*, где импортируется)
- Контракт:
  - `www/js/render-note-row.js` — `escapeHtml`, `renderNoteRow(note, opts) -> string` (без DOM/IDB).
  - `opts.variant: 'sheet' | 'capsule' | 'panel'`; default-опции дают HTML базовой строки (тест 4: `class="note"` data-id + `.note-text`, без обёрток/бейджей).
  - Sheet-строка render() перенесена побайтово: опции compat {classes:{completed:'closed'}, swipeBg:true, branch:true, branchStyleFn, bodyWrap:true, dueHtml, diagHtml} — отличий от шаблона до DL-001 нет (escapeHtml на style не меняет вывод: branchStyle отдаёт цвет/пусто).
  - Капсула: тот же helper `variant:'capsule'` (class `capsule-note note--capsule`, data-id escapeHtml; текст экранируется — строгое улучшение, инвариант DL-001 про sheet-строку WEB-M).
  - CSS: `.note--capsule` (значения .capsule-note), `.note--panel` (заглушка-алиас); `.capsule-note` правило сохранено алиасом.
  - 16 тестов: escapeHtml 5 спецсимволов + null/undefined, renderNoteRow null/undefined/'x' → '', базовый sheet, completed-класс, capsule/panel variant, экранирование текста, branch badge со style, branchName null, due badge, due null, pinned, showPin=false, showCompleted=false, кастомные классы.
- Зависимости: нет (новый модуль + 1 строка ASSETS + точечные правки render(); обработчики note-edit/swipe/long-press не трогались — структура `.note[data-id]`/`.note-text` сохранена).
- Инвариант: вид sheet-строки в WEB-M не меняется — helper подстроен под текущий шаблон (render() не менялся семантически; золотая сверка `.note` outerHTML — ручной шаг пользователя, браузер не исполнялся).
- Вне этапа: DL-002 (тост «Свернул в капсулу · N» + IGNORE_CAPSULE через applyMlEvent — ждёт DL-001), DL-006.

## DL-002 — IGNORE_CAPSULE: тост «капсула свёрнута»
- Статус: DONE (v0.48)
- Ветка: feat/contextual-bandits (совместный коммит DL-002 + DL-006: файлы index.html/sw.js/ml-config.js/DEVELOPER_LOG пересекаются — история без хирургии)
- Platforms: WEB-M, APK (тост над safe-area), WEB-D (тост в углу панели)
- Контракт:
  - `www/js/capsule-ui.js`: `shouldEmitIgnore(state, now, windowMs)`, `markIgnoreEmitted(state)`, поле `ignoreEmitted` в состоянии; `toggleCapsule` НЕ сбрасывает `appearedBranchKey` (видимость капсулы ≠ открытость аккордеона); `trackCapsuleAppearance` сбрасывает `ignoreEmitted` при новом появлении/исчезновении.
  - `www/js/ml-config.js`: ключ `capsule.ignoreWindowMs` (default 30000, bounds [5000, 120000] — generic-тесты границ покрывают).
  - `www/index.html`: `showCapsuleToast(count, branchKey)` — тост «Свернул в капсулу · N» с действием «Развернуть» (`UNDO_AUTO_COLLAPSE` через applyMlEvent + toggleCapsule + render); таймер `windowMs+500` → `IGNORE_CAPSULE` (`applyMlEvent(makeEvent({type:'IGNORE_CAPSULE', source:'system'})`), `state.capsuleUi = markIgnoreEmitted(...)`); `render()`: переход «капсулы не было → капсула появилась» вызывает тост, `capsule === null` чистит таймер; открытие/закрытие аккордеона повторно тост не показывает. `state.capsuleIgnoreTimer` в init.
  - 7 новых тестов в `test/capsule-ui.test.js` (shouldEmitIgnore края/окно/ignoreEmitted/не мутирует, markIgnoreEmitted, trackCapsuleAppearance сброс, toggleCapsule не сбрасывает appearedBranchKey).
- Зависимости: DL-001 (строка уже в helper; appearedAt/appearedBranchKey контракт v0.42 сохранён — appearedAt очищается при toggle, appearedBranchKey нет).
- Инвариант: без тоста капсула работает как v0.47; IGNORE_CAPSULE — только событие (ML-журнал), UI не меняется.

## DL-003 — Ползунок «Характер листа» (state.moodBias)
- Статус: DONE (v0.44)
- Ветка: feat/mood-bias-slider
- Platforms: WEB-M, APK (touch-слайдер), WEB-D (range + клавиатура ←/→)
- Контракт:
  - `<input type="range">` с `aria-label`, работает с клавиатуры в WEB-D.
  - Сохранение в `localStorage` (`livenotepad.moodBias`), восстановление при старте.
  - `clampBias` в `context-mood.js` + тесты монотонности.
- Инвариант: `bias = 0` → поведение идентично v0.42.

## DL-004a — ml-config.js: единые дефолты и границы ML
- Статус: DONE (v0.45)
- Ветка: feat/service-monitor
- Platforms: все (ядро, без UI)
- Контракт: ML_DEFAULTS, ML_BOUNDS, clampConfigValue, resolveConfig, loadConfig, saveConfig, getConfigValue + 15 тестов (границы у каждого ключа, дефолт внутри границ, клип, нечисло→дефолт, неизвестный ключ как есть, resolve без/с оверрайдами/неизвестные ключи, load пусто/чтение/битый JSON, round-trip, save клипует, getConfigValue из конфига/fallback).
- Инвариант: без конфига все модули работают на дефолтах (обратная совместимость).
- Зависимости: нет. Заложен под DL-004b (монитор показывает пороги) и DL-005 (калибровка клипует результат).

## DL-004b — service-monitor.js: вкладка «Обучение» показывает пороги
- Статус: DONE (v0.45)
- Ветка: feat/service-monitor
- Platforms: WEB-M, APK (вкладки сверху), WEB-D (вкладки слева), EXT — свой хост
- Контракт: buildMonitorData возвращает config-блок (thetaSurface/collapseBase/collapseRange/alpha из state.mlConfig через getConfigValue) + 12 тестов; вкладка «Обучение» = M7-экран «выученные слова» + ML-панель (S_struct, C_tension, moodBias, ΔH, Капсула, События, Последняя награда, θ surface, α, спарклайн S по mlHistory, HISTORY_MAX=120 дельта-push в render()).
- Зависимости: DL-004a. Инвариант: монитор только читает state.mlConfig, не мутирует ML.

## DL-004 — Сервисный монитор как отдельная вкладка
- Статус: DONE (v0.45)
- Ветка: feat/service-monitor
- Platforms: WEB-M, APK (вкладки сверху, скролл), WEB-D (вкладки слева, панель шире), EXT — свой хост
- Контракт:
  - `www/js/service-monitor.js` — `buildMonitorData(state, opts)`.
  - Вкладка «Обучение»: числа + мини-график `S_struct` (SVG, без библиотек).
  - Layout вкладок — CSS-grid, один HTML, три breakpoint-раскладки.
  - Тесты: `buildMonitorData` чистые.
- Зависимости: DL-003 (нужен `moodBias` для отображения).

## DL-005 — ml-calibration.js: калибровка по статистике
- Статус: DONE (v0.46)
- Ветка: feat/user-prior-calibration
- Platforms: все три (ядро; UI не меняется — только счёт правок калибровки во вкладке «Обучение»), EXT — ядро делит
- Контракт:
  - `appendSalienceSample`, `shouldRecalibrate`, `calibrateThetaSurface`, `calibrateAlpha`, `computeCalibration` + 16 тестов.
  - `thetaSurface` подстраивается по фактической доле surfaced (> target → рост, < target → падение); `alpha` — по волатильности S_struct (высокая → уменьшение, низкая → рост; targetStdDev=0.03).
  - Автовызов в `applyMlEvent` раз в `eventsCount - lastCalibrationAtEvents >= intervalEvents` (дефолт 20; false при i<=0/NaN).
  - Результат клипуется `resolveConfig` в ML_BOUNDS и пишется в localStorage через saveConfig; computeCalibration не мутирует входящий config; сбор сэмпла в render() после partitionNotes (SALIENCE_STATS_MAX=200 капает).
- Зависимости: DL-004a (ml-config). Инвариант: без накопленной статистики (samples < minSamples или totalOpen=0) config не меняется (changes=[]); любые изменения в границах ML_BOUNDS.

## DL-006 — Contextual Bandits + synthetic events + training audit
- Статус: DONE (v0.48)
- Ветка: feat/contextual-bandits (совместный коммит DL-002 + DL-006: index.html/sw.js/ml-config.js/DEVELOPER_LOG пересекаются — одна запись истории вместо двух, хирургия не применялась)
- Platforms: все три (ядро; UI — только 4 строки сводки обучения во вкладке «Обучение»), EXT — ядро делит
- Контракт:
  - `www/js/bandit-policy.js`: UCB1 по arms `[0.02, 0.05, 0.08, 0.12, 0.2]`, контексты `cold/warm/hot` по `eventsCount` (`contextKey`), `chooseArm`/`updateArm` (не мутируют: cloneBandit), `loadBandit`/`saveBandit` (`livenotepad.bandit`), 12 тестов (холодный старт → первый arm, обучение выбирает лучший, n=0 → Infinity score, round-trip, битый JSON, без storage).
  - `www/js/synthetic-events.js`: seeded `mulberry32`, uniform/normal/bernoulli/asymmetric, `rewardForArm`, `runSyntheticBandit` (детерминизм по seed, сходимость asymmetric к bestArmIndex), 10 тестов.
  - `www/js/training-audit.js`: append-only журнал (`livenotepad.trainingLog`, кап 5000), `readTrainingLog`/`appendTrainingRecord`/`clearTrainingLog`/`summarizeTraining` (byType/byContext/avgReward/avgAlpha)/`exportTrainingLog`, 10 тестов.
  - `www/js/ml-config.js`: `bandit.minEvents=100` [50,500], `bandit.exploration=0.5` [0.1,2], `training.maxRecords=5000` [100,20000] — generic-тесты границ покрывают.
  - `www/index.html`: `state.bandit = loadBandit(...)`; `applyMlEvent` при `eventsCount >= minEvents` выбирает alpha через `chooseArm` (иначе `sStruct.alpha` — поведение v0.47), пишет запись в training log (S_before/S_after/config), `saveBandit` при reward≠0, калибровка не тронута; `renderLearningTab()` — 4 строки сводки (записи/средняя награда/средняя α/контекстов бандита); `window.__exportTraining`/`window.__clearTraining` (консоль браузера: выгрузка JSON / очистка журнала).
  - `sw.js` ASSETS: + bandit-policy.js, synthetic-events.js, training-audit.js.
  - Тесты: +29 (бандит 12 + синтетика 10 + журнал 10+1 чистка экспорт); 544→583.
  - Fallback: пока `eventsCount < 100`, alpha = `sStruct.alpha` из конфига — поведение как v0.47; бандит не пишет reward≠0 при armChoice null.
  - Тест «холодная рука» (выбран по правилу пользователя «сначала тест, потом фикс»): `chooseArm` на warm-контексте с данными (total>0), плохая обученная 0.02 (mean -1, n=5), холодная 0.08 (n=0), exploration 0.5 → обязана вернуть 0.08 (конечный счёт 0+0.5·√(ln6/1) ≈ 0.66 > -0.70 у 0.02). Красный на прежнем sentinel (−Infinity при ctx.total>0 выбирал 0.02 — холодная рука не исследовалась в тёплом контексте); фикс в `chooseArm`: n=0 → Infinity только при `ctx.total===0` (первый шаг обязан взять руку и нет NaN log(1)/0), при total>0 конечный UCB с полом `max(n,1)` (холодная исследуется, но не перетирает обученный лучший — тесты 88/90/560 держатся; внутренняя противоречивость пасты §2 «sentinel Infinity» vs тест 90 «обученный лучший при живых n=0 руках» разрешена в пользу обоих по новому тесту).
  - Не доказательство прод-сходимости: засев warm n=1 в `runSyntheticBandit` — только чтобы холодный sentinel не убивал исследование в синтетике (детерминизм seed сохранён).
- Зависимости: DL-004a (ml-config getConfigValue — ключи/generic-тесты), DL-005 (applyMlEvent калибровка сохранена), DL-002 (capsule: тост/IGNORE_CAPSULE в том же коммите), DL-000 (sw ASSETS протокол).
- Инвариант: без бандита (eventsCount<100) S_struct считается как v0.47 — путь `applyAuditEventTo(state, ev, {alpha})` с alpha из конфига; training log не влияет на UI (только сводка читает журнал). `applyAuditEventTo` в www/js/audit.js принимает 3-й аргумент opts и передаёт `alpha` в `updateSStruct` (минимальная правка ядра в том же коммите — иначе выбор бандита не доходил бы до EMA; точечная, контракт updateSStruct(opts.alpha) из v0.41 сохранён).
- Вне этапа: DL-001..DL-005 (DONE v0.44-v0.47), DL-001-invariant (sheet байт-в-байт) — не пересматривались.

## DL-007 — control.js: система управления по платформам
- Статус: DONE (v0.49)
- Ветка: feat/control-system (совместно с номером версии: title v0.49 / const APP_VERSION v0.49 / package.json 0.4.9 — три места по правилу ML-13)
- Platforms: WEB-M, WEB-D, APK, EXT (контракт, не `if(isAPK)`)
- Контракт:
  - `www/js/control.js` (+1 строка `PLATFORMS.EXT='extension'` в platform.js, хост передаёт `env.host='extension'` сам): `detectControlProfile(env)→{platform,input,navigation,lifecycle,viewport,contextAction}`, `installControlSystem(env,handlers)→{profile,uninstall}` — единственная точка платформенных listeners (APK backButton+popstate+visibility gated by profile), `getViewportMetrics(env)` (usableHeight = height-safeTop-safeBottom; источник вместо 100vh). 11 тестов тела пасты в `test/control.test.js` (заголовок пасты §4 говорит «14» — факт: в теле 11 блоков; гейт считает факт).
  - `www/index.html`: импорты `installControlSystem/getViewportMetrics`; после `applyPlatformClass()` (после `const insets=safeAreaInsets()`) блок установки с onBack/onPause/onResume (капсула/diagMode по приоритету, сохранение config на pause) + `state.controlProfile=control.profile`; §5.4 инлайн-keydown Escape для `state.controlProfile.input==='pointer+keyboard'` (DL-008 заменит на installShortcuts, дубля обработчиков не будет — удаление блока при заливе DL-008 в журнал).
  - §5.3 пасты («заменить isTouch/isMouse в openBranchMenu на contextAction»): буквальных гейтов `isTouch/isMouse` в index.html нет (grep 0) — замена не требовалась; `isCompatMouse` в openBranchMenu — слой жестов DL-003/контракт, не содержимое §5.3, не тронут (вне scope, честно не найдено ≠ молча).
  - `sw.js` ASSETS + `./js/control.js`.
- Инвариант: без `installControlSystem` приложение = v0.48 (ни одного платформенного listener не навешано); на touch платформах keydown-слой §5.4 мёртв (`input === 'pointer+keyboard'` фейлится), слушатель не навешывается.
- Зависимости: DL-000 (platform.js detectPlatform/PLATFORMS), DL-002 (toggleCapsule/state.capsuleUi), DL-003 (moodBias/keys), DL-001 (render, monitor).
- Тесты: 584 → 595 (факт `node --test`: 11 блоков control.test.js; паста §8 «583+12=595» дважды ошибочна: база 584 не 583, блоков 11 не 12 — сумма 595 совпадает случайно; задокументировано).
- Браузерный путь: installControlSystem/keydown-слой node:test не исполняет (инлайн-обработчик в index.html) — флаг честности тот же: модули покрыты 11 тестами пасты, интеграция wired по коду; рантайм — живой сайт v0.49 после пересборки Pages (DL-002 регламент + §9 DL-007: Esc-меню/капсула, N-фокус, Ctrl+M — отдельная фаза browser_exec при слове).
- Не в этапе: DL-008 (feat/control-shortcuts — в очереди пользователя, следующий, ставит installShortcuts вместо §5.4 инлайна; ветка feat/control-shortcuts; v0.50), chore/ui-polish, DL-007×APK-сборка (фоновый proc.

## DL-008 — control-shortcuts: клавиатурный слой
- Статус: DONE (v0.50)
- Ветка: feat/control-shortcuts
- Platforms: WEB-D, EXT (только `profile.input === 'pointer+keyboard'`); WEB-M/APK — `installShortcuts` возвращает active:false (listener не навешан).
- Контракт:
  - `www/js/shortcuts.js`: `SHORTCUT_ACTIONS`, `isEditableTarget`, `resolveShortcut(profile,event,context)` (чистая резолюция; editable-режим — только Escape, Ctrl+Z/стрелки нативные; Ctrl+Shift+Z не маппится; UNDO/Ctrl+M/Esc/↑/↓/n/?), `installShortcuts(env,handlers,getContext)→{active,uninstall}`.
  - `index.html`: import + `focusNoteByDelta` + `installShortcuts` единая точка после `installControlSystem`; `state.shortcutsActive` в init.
  - `www/sw.js` ASSETS `./js/shortcuts.js`.
  - 18 тестов тела пасты: резолюция, editable, install/uninstall, getContext.editing (факт `node --test`: 18; заголовок пасты «18» совпал).
  - Заменил инлайн §5.4 DL-007 (keydown Escape) на модульный `installShortcuts` — дубля Esc-обработчиков нет (инлайн удалён, не дополнен).
  - CSS `.note.focused` (oklch accent outline) в head `<style>`.
- Зависимости: DL-007 (control.js detectControlProfile/INPUT_MODELS).
- Инвариант: без installShortcuts приложение работает как v0.49; на touch-платформах listener не навешан (active:false).
- Не в этапе: Enter-редактирование выделенной строки, Ctrl+Z как реальный undo-стек (только точка window.__undo), Cmd+Enter, EXT-хост (window.__DOM_HOST__ только читается, выставляется хостом), DL-001..DL-007 (DONE v0.44-v0.49).

## DL-007×APK — ФАКТ сборки (2026-12-09, НЕ артефакт; решение Releases откладывается: нечего прикрепить)
- Решение пользователя (2026-12-08): «делай конечно Releases. пересоздать Capacitor-проект и дать честный v0.50-apk».
- ФАКТЫ цепочки (логами, не память): npx-угадайка bin-имени `cap`/`capacitor` → «Unknown command» ×2 (факт); npm i -D --legacy-peer-deps @capacitor/{cli,core,android}@6 → exit 0, core 6.2.4, bin файл `capacitor` (детерминированный вызов node собран); eresolve-отчёт: node_modules уже нёс @capacitor/android@8.6.3 от ранних npx@latest — причина прошлого отказа (факт); `node capacitor add android` → success (104ms), gradlew.bat создан; `cap copy android` exit 0 и **внутри assets/public/index.html подтверждено grep `APP_VERSION = 'v0.50'` — честный web-слой v0.50 внутри apk-to-be (не ярлык)**; gradle `assembleDebug` v8: не-ASCII-гейт пути «Desktop/приложение блокнот» снят фактом + `android.overridePathCheck=true` (локальный gitignored gradle.properties — в историю не идёт); следующий FALL падающий ФАКТ детерминированный: `Failed to create Jar file .../caches/jars-9/18366b31678c0171857be093a3b8ec22/bcprov-jdk18on-1.79.jar` — при: (a) GRADLE_USER_HOME → короткий ASCII Temp/gh (тот же fail), (b) rm падающего каталожного фрагмента + предзагрузка ТОЧНОГО файла из Maven Central (curl OK 8 575 537 байт в точный путь — имя из строки ошибки, без угадывания) → gradle всё равно падает на «create Jar» (13-40s config-фаза, :capacitor-app), (c) микропроба: shell `printf > probe-shell.jar` в том же каталоге — OK, путь 107 симв. < MAX_PATH 260 → НЕ FS-ACL/длина: запись .jar падает на уровне gradle-jvm (предзагруженный файл игнорируется; write/rename temp→final блокируется на процессе — вероятен Defender-Controlled-Folder/AV-lock java.exe в USERPROFILE/Temp — гипотеза, помечено не факт).
- Граница честности: цепочка остановлена на факте после ограниченного набора дешёвых проб (гейт пути→перенос кэша→очистка→предзагрузка→микропроба→--info без результата; «Caused by» в лог не попал — ещё раз гонять дорого, правило дорогих диагностик). Дата-порог далее: (1) исключить java.exe из Defender CFA для USERPROFILE/Temp (системная правка — с явного слова), (2) копия репо в ASCII-путь C:/btn и сборка там (гейт не-ASCII уже не нужен, jar-кэш туда же), (3) Node 24 + cli@latest (cli8@latest требует Node>=24 — блокирующий факт текущей машины), (4) принять «apk на этой машине не собирается» — web v0.50 остаётся честным артефактом, Releases ждёт машины, где gradle пишет jar. APK НЕТ (find -newermt пуст, aapt2 none); release v0.50-android НЕ создан (нет артефакта — пустой release с заголовком «v0.50» был бы ложью того же рода, что устаревший 4.2M от 27.11 origin-main apk не льётся — правило держится; в истории сессии ни одного apk-коммита: git-из-факт).
- Локальное состояние для повтора (в историю НЕ идёт, кроме факта истории ниже): android/ физически жив на диске (gradlew.bat есть — повтор без cap-add при слове), capacitor.config.json gitignored (правило в .gitignore — docs-коммитом), package.json/package-lock восстановлены в HEAD (0.5.0) — @capacitor/*@6 в node_modules физически (gitignored), main web-чистый после `git checkout -- android` (все tracked android/* возвращены к HEAD).
- ФАКТ-ИСПРАВЛЕНИЕ (главный, из `git status --short`, авторитетнее прошлого): origin/main **ОТСЛЕЖИВАЕТ** android/* (M/D в статусе после regen `cap add android` и rm из цепочек; коммит `c2ed446 "feat/android-in-repo"` реально нёс дерево в историю — «клади папку андроид в гит хаб» по факту исполнено историей, а не нет). Ранний «git ls-tree -r origin/main | grep -c '^android/' → 0» — сбой вложенного grep/MSYS-кавычек, НЕ факт (два «подтверждения» — тот же сбой). Правило «android вне репо» (DL-000/память) уже нарушено происхождением c2ed446; историю не переписываю (ff-only/необратимо по правилу пользователя) — фиксирую как есть; судьба origin/android/* (оставить/ускорить/вычистить отдельным revert-коммитом — слово пользователя). Отчётные строки про «origin/main 0 android/*» в этом журнале и PROGRESS считаются заменёнными этим абзацем.
- Журнал/PROGRESS/CHANGELOG: 595→613/613, v0.50 title/const/package тремя местами, DL-008 блок DONE (инлайн §5.4 удалён, 18 блоков пасты, арифметика §7 пасты неверна — факт 595+18=613), gh-pages b01c8e9 origin title v0.50 + js/shortcuts.js verified. DL-009 feat/undo-stack — очередь (после слова по APK-ветке).
- Версия v0.50 в трёх местах (const APP_VERSION 'v0.50', `<title>Живой блокнот · v0.50</title>`, package.json 0.5.0 — правило ML-13).
- Прогон: 595 → 613 (fakt `node --test`; паста §7 «583+18=601» — база 583 ошибочна, сумма 613 по факту 595+18).
- Браузерный путь (installShortcuts/keydown на живой странице, Esc-меню/капсула, ↑/↓ фокус .note.focused, N-фокус на #draft/textarea, Ctrl+M, window.__undo) node:test не исполняет — флаг честности тот же: модули 18 тестов пасты + интеграция wired по коду; рантайм после пересборки Pages v0.50 (DL-002 регламент + §9 DL-008), отдельно browser_exec при слове.
- Открыто: живой сайт v0.50 после пересборки Pages (title v0.50 + shortcuts.js в origin/gh-pages проверяется после пуша), APK фон (proc_f15f6e7dcfe8; решение Releases.v.android/ по факту), DL-009 (feat/undo-stack — window.__undo с ограничением глубины, очередь пользователя), chore/ui-polish.