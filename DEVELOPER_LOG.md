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
- Platforms: WEB-M, WEB-D, APK (EXT — собственный хост, вне `www/js/*`)
- Контракт:
  - `www/js/platform.js` — чистые функции: `detectPlatform`, `getPlatform`, `hapticLight`, `shareText`, `safeAreaInsets`, `applyPlatformClass`.
  - Никаких `if (platform)` в `index.html` — только вызовы адаптера (прямые `navigator.share`/`window.__hapticLight` заменены на `shareText`/`hapticLight`).
  - CSS: `www/css/platform.css` — `:root { --safe-area-*: env(...) }`, классы `platform-web-mobile` / `platform-web-desktop` / `platform-apk` на `<html>`; тост над safe-area (WEB-M/APK), ширина панели (WEB-D), hover.
  - Инициализация до первого `render()`: `applyPlatformClass()` + `--safe-area-top/bottom` из `safeAreaInsets()`.
  - Тесты: `test/platform.test.js` (15): detectPlatform apk/coarse/default/приоритет, getPlatform без env, hapticLight через hapticFn/Capacitor.Haptics/false, shareText share/clipboard/none, safeAreaInsets чтение css/нули, applyPlatformClass ставит класс/снимает старые.
- Инвариант: без адаптера всё работает как в v0.42 (no-op).

## DL-001 — renderNoteRow как общий helper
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

## DL-005 — user-prior-calibration
- Статус: BACKLOG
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