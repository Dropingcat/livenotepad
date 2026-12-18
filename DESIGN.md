---
color:
  bg:
    light: "#fafaf7"
    dark: "#1a1a1c"
    force-dark: "#1a1a1c"
  ink:
    light: "#1a1a1a"
    dark: "#e8e8e3"
  muted:
    light: "#8a8a85"
    dark: "#9a9a95"
  line:
    light: "#e8e8e3"
    dark: "#2a2a2c"
  accent:
    light: "#5a5a55"
    dark: "#b0b0ab"
  accent-oklch:
    h: 145
    c: 0.04
    l: 0.72
  branch:
    rabota: {light: "#90CAF9", dark: "#42A5F5", name: "работа", form: solid}
    byt: {light: "#B0BEC5", dark: "#607D8B", name: "быт", form: dotted}
    ljudi: {light: "#FFCC80", dark: "#FFB74D", name: "люди", form: dashed}
    zdorovie: {light: "#A5D6A7", dark: "#66BB6A", name: "здоровье", form: wavy}
    ucheba: {light: "#CE93D8", dark: "#AB47BC", name: "учёба", form: double}
    none: {light: "#E0E0E0", dark: "#555"}
  semantic:
    overdue: {light: "#c94a3a", dark: "#f08a7a"}
    due: {light: "#c97b3a", dark: "#e8a06a"}
  surface:
    hover: "rgba(255, 255, 255, 0.04)"
  theme:
    light: "#fafaf7"
    dark: "#1a1a1c"
    app: "#5a5a55"
typography:
  font-family: "-apple-system, BlinkMacSystemFont, \"Segoe UI\", Roboto, sans-serif"
  font-family-mono: "monospace"
  base-size: "16px"
  line-height: 1.4
  scale:
    - {size: "22px", weight: 600, use: "date title"}
    - {size: "17px", use: "greeting, draft input"}
    - {size: "16px", use: "note text"}
    - {size: "15px", use: "empty state"}
    - {size: "14px", use: "capsule note, setting row"}
    - {size: "13px", use: "capsule head, girl text, overdue item"}
    - {size: "12px", use: "muted labels, monitor tabs"}
    - {size: "11px", use: "due labels, section heads, hints"}
    - {size: "10px", use: "footer, tool buttons, diag"}
    - {size: "9px", use: "note lifetime"}
  letter-spacing:
    title: "-0.3px"
    uppercase: "0.5px"
spacing:
  base: "20px"
  scale: [2, 4, 6, 8, 10, 12, 14, 16, 18, 20, 24]
  header-padding: "20px 20px 6px"
  input-padding: "12px 20px 8px"
  list-bottom-padding: "140px"
  max-width: "560px"
  sheet-panel-width: "420px"
radius:
  note-focus: "6px"
  overdue-block: "6px"
  digest-block: "6px"
  mon-item: "6px"
  hint-chip: "8px"
  monitor-btn: "8px"
  capsule: "10px"
  note-restore: "10px"
  tool-btn: "12px"
  branch-menu: "12px"
  girl: "16px"
  toast: "20px"
  avatar: "50%"
  dot: "50%"
  capsule-toggle: "10px"
  count-dot: "7px"
elevation:
  girl:
    shadow: "0 8px 24px rgba(0, 0, 0, 0.08)"
    border: "1px solid var(--line)"
  count-dot:
    background: "var(--ink)"
    color: "var(--bg)"
    font: "monospace 9px/14px"
    radius: "7px"
  branch-menu:
    shadow: "0 8px 24px rgba(0, 0, 0, 0.15)"
    border: "1px solid var(--line)"
  monitor-backdrop:
    background: "rgba(0, 0, 0, 0.5)"
    blur: "2px"
  swipe-bg:
    light: "rgba(102, 187, 106, 0.18)"
    dark: "rgba(102, 187, 106, 0.22)"
motion:
  capsule-border:
    duration: "1.5s"
    easing: "ease"
  chev-rotate:
    duration: "0.2s"
  note-transition:
    duration: "0.25s"
    easing: "ease"
    props: [transform, opacity]
  girl-transition:
    duration: "0.3s"
    props: [opacity, transform]
  toast-transition:
    duration: "0.3s"
  slide-up:
    duration: "0.25s"
    easing: "ease"
  countdown-bar:
    duration: "3.5s"
    easing: "linear"
  spin:
    duration: "8s"
    easing: "linear"
safe-area:
  top: "env(safe-area-inset-top, 0px)"
  right: "env(safe-area-inset-right, 0px)"
  bottom: "env(safe-area-inset-bottom, 0px)"
  left: "env(safe-area-inset-left, 0px)"
  toast-bottom: "calc(16px + env(safe-area-inset-bottom, 0px))"
---

# Живой блокнот — дизайн-система

Одностраничное офлайн-приложение заметок на день. Живой лист, автоматическая
ветка, сроки, корзина, обучение на исправлениях, аудит, листы веток. Работает
в браузере (PWA), в оболочке Capacitor на Android и как расширение браузера.

## Палитра

Нейтральная тёплая палитра: молочный светлый фон, почти чёрный тёмный фон.
Акцент — приглушённый серо-зелёный, задан в OKLCH (h 145, c 0.04, l 0.72) и
используется как основной цвет интерфейса: границы фокуса, счётчики капсул,
полоски, активные состояния вкладок и кнопок. Семантические цвета: красный
`overdue` (просрочено), оранжевый `due` (срок сегодня). Шесть цветов веток —
работа, быт, люди, здоровье, учёба и «без ветки» — у каждой свой цвет в светлой
и тёмной темах и своя форма левого бордюра (solid, dotted, dashed, wavy,
double). Переопределение `--accent-h/c/l` перекрашивает весь акцент без смены
палитры.

## Темы

Три режима: светлый (по умолчанию), тёмный (`prefers-color-scheme: dark`) и
принудительный тёмный (`html[data-force-dark="true"]`), который полностью
повторяет тёмную тему для систем без поддержки медиа-запроса. Цвет темы в
манифесте и шапке браузера — светлый фон `#fafaf7`, акцент `#5a5a55`.
`color-scheme: light dark` на корне — браузеру для корректных встроенных
элементов. Шелуха safe-area-переменных подставляется в платформенные отступы
(toast снизу на мобильных и APK).

## Типографика

Системный стек: `-apple-system`, `BlinkMacSystemFont`, «Segoe UI», Roboto.
Моноширинный шрифт — для сроков, подсказок, диагностики, логов монитора и
хешей. Базовый размер 16px, межстрочный 1.4. Заголовок даты 22px/600 с
отрицательным трекингом; текст заметки 16px; мелкие подписи 10–11px с
letter-spacing 0.5px у капс-заголовков. Размер 9px — курсивный «возраст»
заметки. Заголовки секций и счётчики всегда uppercase.

## Пространство и сетка

Экран ограничен 560px по центру — телефонная ширина и на десктопе. Шапка
20px сверху, 6px снизу; поле ввода 12px/20px/8px; список с нижним отступом
140px (место для плавающей панели «Листик» и тостов). Шкала отступов:
2–24px, шаг 2px. Блоки (просрочено, дайджест, капсула) — внешние поля 8px по
вертикали, внутренние 10px/12px. Монитор — полноэкранный, с сеткой статистики
3 колонки, gap 8px.

## Радиусы и форма

Лёгкие скругления 6px у блоков и фокуса заметки, 8px у чипов и кнопок
монитора, 10px у капсул и кнопок восстановления, 12px у меню веток и тул-
кнопок, 16px у плавающей панели. Круги 50% — аватар «Листика» и точки листов.
Левый бордюр 3px — основной носитель цвета ветки у заметок, капсул, блоков
просроченного и дайджеста; 2px — у строк и пунктов меню; 4px — ширина
счётчика.

## Глубина и elevation

Без настоящих теней почти везде — глубина передаётся светлым бордюром
`--line` и акцентом. Тень `0 8px 24px rgba(0,0,0,0.08)` только у плавающей
панели «Листик», `0.15` — у меню веток. Затемнение монитора — полупрозрачный
чёрный 0.5 с blur 2px. Свайп-фон — полупрозрачный зелёный (светлая и тёмная
версии раздельно).

## Движение

Короткие easing-переходы 0.2–0.3s: поворот шеврона, появление/исчезновение
заметки при удалении, плавающей панели, тоста. Слайд монитора вверх 0.25s.
Долгое «дыхание» границы капсулы 1.5s ease. Прогресс-бар «Листика» —
линейный 3.5s; спиннер аватара — 8s linear, бесконечный. Свайп: без
перехода во время жеста, opacity/transform включаются после.

FLIP-анимация капсулы: `toggleCapsule` измеряет → инвертирует → проигрывает;
длительность `resolveFlipDuration()` (200 мс), токен `--flip-ms: 200ms`.

## Токены интерфейса

- `--surface` — фон капсул/блоков; `--surface-hover` — hover-фон заметки (WEB-D).
- `--text` — основной текст (наследует `--ink`); `--border` — границы (`--line`).
- `--label-mix` — смешанный цвет подписи (muted/ink по контексту).
- `--mood-from` / `--mood-to` — диапазон тона настроения листа (hue 145→195, хрома 0.04..0.07, lightness 0.72); `--accent-h/c/l` перекрашивает акцент без смены палитры.
- `--flip-ms: 200ms` — длительность FLIP-перехода капсулы.
- `.note-marker` — полоса срочности слева, 4 уровня жирности (`markerFor` m0–m3: 2/3/4/5px), цвет — оттенок ветки, просрочка — `--overdue`; aria из `markerFor`.
- Свайп-подложка: `.swipe-bg` — полупрозрачный зелёный (светлая `rgba(102,187,106,0.18)`, тёмная `rgba(102,187,106,0.22)`), показывается при свайпе влево.
- Hint: `.hint-chip` — чип подсказки (due-цвет), «⋮» для меню; `prefers-reduced-motion: reduce` отключает анимации переходов и пульсации, `.no-animation` на `<html>`.

## Состояния

- `.note.focused` — рамка 2px акцентом, radius 6px, offset 2px.
- `.note.closed` — opacity 0.55, текст зачёркнут и `--muted`.
- `.note.swiping` — переход выключен; `.deleting` — opacity 0, уход влево.
- `.capsule` — левый бордюр акцентом 3px, радиус 10px, фон `--surface`.
- `.capsule.collapsed-group` — свёрнутая группа при живой капсуле: голова `gap: 8px`, `flex-wrap: wrap` (перенос на 390), `cursor: default`, `user-select: none`. Невидимость скрытых строк при живой капсуле — баг: у группы всегда есть голова «Капсула · N» + нативный toggle.
- `.capsule-toggle` — нативный `button` (Enter/Space без доп. клавиатурного слоя), `inline-flex` по центру, `gap: 6px`, `min-height: 28px`, шеврон `--muted`. Единственный переход состояния капсулы: `aria-expanded` синхронен открытому состоянию (DL-007); второе состояние капсулы/второй аккордеон запрещены (проверка: одно состояние, один источник).
- `.capsule-toggle:focus-visible` — кольцо 2px oklch(var(--accent-l) var(--accent-c) var(--accent-h)), offset 2px, radius 10px; `@supports`-фолбэк на `var(--accent)` (тот же токен, что у `.note.focused`).
- `.count-dot` — точка-счётчик N на `.sheet-dot` (main + каждая вкладка-ветка) только при `hidden > 0` по ключу листа; при `hidden 0` точки нет (точка при нуле — дрейф). 14×14, radius 7, top -2 right -4, фон `--ink`, текст `--bg`, моноширинный 9px, `pointer-events: none`.
- `.tool-btn.active` — `--ink` текст, граница `--accent`.
- `.monitor-tab.active` — `--ink`, низ 2px акцентом.
- `.mon-filter-btn.active` — заливка `--ink`, текст `--bg`.
- `.branch-menu-item.current` — weight 600; `.sleeping` — opacity 0.5.
- `.hint-chip.due` — цвет и граница `--due`.
- Отключённые стрелки листов — opacity 0.25, без pointer-events.
- `:focus-visible` — рамка 2px акцентом (стрелки, точки листов, toggle капсулы).
- Mobile 390: состояния default/expanded/empty капсулы размечкой (голова и toggle переносятся `flex-wrap`); скрины 1440/390 — relay-gap, честно в tasks.md, не выдумываются.

## Компоненты (кратко)

- **Заметка**: flex, левый бордюр-ветка 4px, отступы 11px/20px, текст 16px,
  срок 11px моноширинный, красный жирный при просрочке. Запрещено нативное
  выделение (long-press), textarea внутри — выделяется.
- **Капсула** (свёрнутый блок): радиус 10px, голова 10px/12px, muted 13px,
  тело с бордюром сверху, заметки 14px opacity 0.85. При живой капсуле голова
  «Капсула · N» + нативный toggle «показать N свёрнутых» (data-action, aria-expanded),
  тело только при open; одиночный источник состояния капсулы,
  без второго поля/аккордеона (DL-007). Разгруппировка (ниже порога) — обычные строки
  без хрома капсулы.
- **Точка-счётчик** `.count-dot` на точках листов: главный лист и вкладка-ветка при
  `hidden > 0` (счёт числа скрытых строк ключа листа), при 0 точки нет. 14px, radius 7,
  фон `--ink`, текст `--bg`, моноширинный 9px.
- **Тост**: фиксированный верх, центрирован, `--ink` фон, `--bg` текст,
  радиус 20px, 13px, с кнопкой-действием цвета `--due`.
- **Листик** (плавающая панель): фикс справа-снизу 20px, 240px, радиус 16px,
  бордер `--line`, тень 24px, аватар-градиент люди (оранжевый), имя цвета
  `--due`, полоса обратного отсчёта снизу.
- **Меню веток**: фикс, z-index 150, радиус 12px, тень, min-width 200px,
  пункты 14px с круглым свотчем 14px.
- **Полоска листов**: высота 44px, бордер сверху, точки 24px с активным
  цветом `--dot-color` (акцент по умолчанию), стрелки 32px.
- **Монитор**: полноэкранный `--bg`, слайд вверх, табы, сетка статистики
  3×1fr, monospace-строки с цветными тегами-состояниями (confirmed зелёный,
  provisional янтарный, create синий, delete красный и т.д.).

## Платформа

Web-мобильный и APK: toast приподнят над safe-area-bottom. Web-десктоп:
панель листов шириной 420px, у заметки лёгкий hover-фон `--surface-hover`.
Правка текста — textarea без фона и рамки, только нижний бордер `--line`;
placeholder `--muted` курсивом.

<!-- Last updated: 2026-12-13 -->
