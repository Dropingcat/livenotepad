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
- Статус: BACKLOG
- Ветка: refactor/render-note-row
- Platforms: WEB-M, WEB-D, APK
- Контракт:
  - `www/js/render-note-row.js` — чистая функция `renderNoteRow(note, opts) -> string`.
  - `opts.variant: 'sheet' | 'capsule' | 'panel'`.
  - Используется в `render()` для листа, капсулы и (позже) панели.
  - Тесты: экранирование, бейдж ветки, due-индикатор, pin, три variant.
- Инвариант: вид строки на листе в WEB-M не меняется (ручная регрессия).

## DL-002 — IGNORE_CAPSULE: тост «капсула свёрнута»
- Статус: BACKLOG
- Ветка: feat/ignore-capsule-toast
- Platforms: WEB-M, APK (тост над safe-area), WEB-D (тост в углу панели), EXT — вне рамки тостов `www/`
- Контракт:
  - Тост «Свернул в капсулу · N» с действием «Развернуть».
  - Позиция через `--toast-offset`.
  - Если не нажал за N сек — `IGNORE_CAPSULE`.
  - `shouldEmitIgnore(state, now, windowMs)` в `capsule-ui.js` + тест.
- Зависимости: DL-001, DL-000 (`--toast-offset` платформы).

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

## DL-006 — Contextual Bandits
- Ветка: feat/user-prior-calibration
- Platforms: все три (ядро, UI не меняется), EXT — ядро делит
- Контракт:
  - `updateSStruct` с буфером ранних сигналов, `decay` с полураспадом 14 дней.
  - Тесты на сходимость, границы, ступеньку на 30-м событии.
- Инвариант: контракт `updateSStruct` из v0.41 не меняется.

## DL-006 — Contextual Bandits
- Статус: BACKLOG
- Ветка: feat/contextual-bandits
- Platforms: все три (ядро)
- Контракт: только после DL-005 и >= 100 реальных событий.
- Инвариант: fallback на EMA.