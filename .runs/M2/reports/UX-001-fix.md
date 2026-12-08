# M2-UX-001 — фикс по блокерам аудитора (A-1, A-2, A-4)

Карта: `M2-UX-001` (`docs/superpowers/plans/2026-11-23-m2-plan.md:87-114`). Дата: 2026-11-24. Роль: `general` (руки оркестратора, контракт 15). Вход: `.runs/M2/reports/UX-001-auditor.md` (REQUEST_CHANGES), `.runs/M2/reports/UX-001-worker.md`.

Правки только по перечисленному в задании: `www/js/gestures.js`, `test/gestures.test.js`, `www/index.html` (CSS `.note.deleted`, `openBranchMenu`, `attachNoteHandlers`, документный `click`), этот отчёт. Не тронуты `DB`, `Audit` (только существующие вызовы), `Monitor`, `Corrections`, `WordLearningService`, `addNote`, `importAll`, `exportAll`, `resetToDefault`, `filterDeletedToday`, `renderDeleted` (структура), `sw.js`, план/TD/CHANGELOG/README. Коммитов нет, браузерный гейт не запускался (зона оркестратора).

## 1. Что исправлено

| Файл:строка | Изменение |
|---|---|
| `www/js/gestures.js:43-56` | Новый экспорт `placeMenu({ x, y, vw, vh, menuW, menuH, gap = 10, edge = 8 })`. `left = max(edge, min(x, vw - menuW - edge))`; `top = y + gap`, и если `top + menuH > vh - edge` — `top = y - menuH - gap` (раскрытие вверх), затем кламп `[edge, vh - menuH - edge]`. Чистая функция: без DOM, времени и побочных эффектов. |
| `test/gestures.test.js:3` | В импорт добавлен `placeMenu`. |
| `test/gestures.test.js:69-97` | +5 тестов: помещается снизу (`left 100 / top 110`); у нижней кромки уходит вверх (`top 470`, `top + menuH <= vh`); кламп по левому (`x=-50 → 8`) и правому (`x=390 → 192`) краю; кламп сверху при `vh=100, menuH=300` (`top 8`); значения по умолчанию `gap=10/edge=8` (проверены `left` при `x=0` и `top` при `y=795`). |
| `www/index.html:252` | Импорт: `import { GESTURE, resolveTouchAction, resolveMouseAction, placeMenu } from './js/gestures.js';` |
| `www/index.html:932-940` | `openBranchMenu`: после `menu.innerHTML` и `classList.add('visible')` меню **измеряется** через `getBoundingClientRect()`; позиция считается `placeMenu`; `left/top` пишутся в `style`; затем `menuOpenedAt = Date.now()`. Жёсткие `vw - 220` и `vh - 300` удалены. |
| `www/index.html:914` | Module-level `let menuOpenedAt = 0;` рядом с `openBranchMenu`. |
| `www/index.html:813-912` | `attachNoteHandlers`: убраны `let suppressClick`, обёртка `openMenuFromGesture`, сбросы флага в `touchstart`/`mousedown` и элементный `click`-обработчик. Long-press касания (`:830`), long-press мыши (`:878`) и `contextmenu` (`:909`) вызывают `openBranchMenu(id, x, y)` напрямую. `deleteNote` в обработчиках по-прежнему нет. |
| `www/index.html:1007-1014` | Документный `click` заменён на capture-вариант: если меню не видно — выход; если `Date.now() - menuOpenedAt < 400` — `stopPropagation()` + `preventDefault()` (первый click после long-press/touchend или ПКМ не активирует пункт); иначе клик вне меню закрывает меню. |
| `www/index.html:81-83` | A-4: `.note.deleted { opacity: 1; ... }` (было `.6`); `.note.deleted .note-text { color: #6f6f6a; }`; `@media (prefers-color-scheme: dark) { .note.deleted .note-text { color: #a9a9a3; } }`. `.note-trash-hint` не менялся (`var(--muted)`). |

Порядок в `openBranchMenu` — ровно как в задании: `innerHTML` → `visible` → измерение → `placeMenu` → `style.left/top` → `menuOpenedAt`. Измерение после `visible` обязательно: у `display:none` элемент имеет нулевой rect.

## 2. Сверка с гейтом

### Фактический артефакт

`.runs/M2/artifacts/UX-001/browser-gate.json`: `ts 2026-11-24T19:50:21.221Z`, `stepCount 15`, `passCount 15`, `ok true`, `appHash sha256:5b57617b…`. Шаги в порядке артефакта:

1. `app-loaded`
2. `swipe-label-done`
3. `left-click-completes`
4. `left-click-reopens`
5. `right-click-menu-only`
6. `left-drag-no-action`
7. `swipe-left-completes`
8. `swipe-left-keeps-note`
9. `long-press-menu`
10. `menu-has-delete`
11. `menu-delete-moves-to-trash`
12. `trash-collapsed-by-default`
13. `trash-expands`
14. `trash-restore-works`
15. `no-handler-errors`

### Исправление утверждения прежнего отчёта

`UX-001-worker.md:103-114` перечисляет **11** «шагов, которые должны пройти», и это был **план кодера**, а не факт. Артефакт содержал **15** шагов. Расхождения плана и артефакта:

| Пункт плана отчёта кодера | Что в артефакте фактически |
|---|---|
| `trash-absent` (п. 2) | **Шага нет** — блок «Корзина» до удалений не проверялся. |
| `swipe-left-keeps-note` (п. 4) включал «повторный свайп → `reopenedAt`» | Отдельный шаг `left-click-reopens` проверяет `reopenedAt` после повторного **ЛКМ**, а не свайпа; в артефакте один свайп. |
| `right-click-menu-only` (п. 6) включал «`deleteNote` не вызван» | Шаг проверяет `completedAt`/`deletedAt`; отдельного счётчика открытий меню нет. |
| `left-drag-no-action` (п. 7) включал «`transform` не появился» | Шаг проверяет отсутствие toggle/delete; `transform`/`.swiping` не измеряются. |
| `menu-delete-shows-trash` (п. 8) включал Листик и `DELETE` | Называется `menu-delete-moves-to-trash`; `#girl.visible`, `DELETE` и `UNDO_DELETE` не проверяются. |
| `trash-expand-and-restore` (п. 10) | Разбит на `trash-expands` + `trash-restore-works`; поворот chev и сохранение раскрытия после `render()` не проверяются. |
| `console-clean` (п. 11) | Заменён на `no-handler-errors` + верхнеуровневый `consoleErrors: []`. |

Вывод: артефакт был **шире** плана (4 добавленных шага), но **не покрывал** `trash-absent` и часть DoD-1/2/3/4. Утверждение «11 шагов гейта» в отчёте кодера — план, не артефакт. Гейт после этого фикса расширяет оркестратор (не моя зона).

### Состояние на диске после фикса

- `appHash` изменился: текущий `www/index.html` = `87d301ad…` (см. §4), артефакт снят с `5b57617b…`. **Артефакт гейта после этой правки устарел**; шаг `long-press-bottom-edge` ещё не выполнялся.
- В `C:\Temp\opencode\gate-ux-001-expr.js` (mtime 2026-11-24 23:02) уже лежит расширенная версия на **25 шагов**, включая `trash-absent` (`:72`), `right-click-opens-once` (`:111`), `drag-no-transform` (`:122`), `swipe-left-reopens` (`:147`), `long-press-mouse-menu` (`:174`), `long-press-bottom-edge` (`:194`), `delete-shows-girl` (`:220`), `trash-expansion-survives-render` (`:243`), `delete-audit-logged`/`restore-audit-logged`, `empty-sheet-with-trash`. Это **не** артефакт: `browser-gate.json` содержит старые 15 шагов. Зону гейта не трогал, шаги не запускал.
- `long-press-bottom-edge` (`:179-199`) совместим с фиксом: touchstart `y = innerHeight - 20` → меню открывается на 300 мс → touchend на 380 мс → click на 580 мс, т.е. ~280 мс после `menuOpenedAt` — guard гасит его независимо от того, куда попала точка. Дополнительно меню теперь выше `y` (`menuRect.bottom = y - gap`), поэтому `elementFromPoint` у кромки — сама заметка, а не пункт «Удалить». У `closeMenu()` в этом файле предусмотрена пауза 450 мс именно под guard (`:39-40`).

## 3. Контраст корзины (WCAG 2.x, relative luminance)

Фон — `--bg` (`#fafaf7` светлая / `#1a1a1c` тёмная), текст `.note.deleted .note-text`.

| Тема | Было (`--muted` + `opacity: .6`) | Стало (явный цвет, `opacity: 1`) | Порог |
|---|---|---|---|
| Светлая | `#b7b7b3` на `#fafaf7` → **1.92:1** | `#6f6f6a` на `#fafaf7` → **4.83:1** | ≥ 4.5 (AA, обычный текст) — PASS |
| Тёмная | `#676765` на `#1a1a1c` → **3.07:1** | `#a9a9a3` на `#1a1a1c` → **7.36:1** | ≥ 4.5 — PASS |

Для сравнения: `--muted` — 3.32:1 (светлая), 6.15:1 (тёмная); в светлой теме `--muted` порог AA не проходит, поэтому явный `#6f6f6a` выбран верно. Оценка из задания «тёмная ≈5:1» занижена: фактически **7.36:1** (цвет оставлен — соответствует заданию и порогу с запасом).

## 4. Проверки

| # | Команда | Факт | PASS |
|---|---|---|---|
| 1 | `npm test` | `# tests 238`, `# pass 238`, `# fail 0`, `# cancelled 0`, `# skipped 0`, `# todo 0` (было 233, +5) | PASS |
| 2 | `node --test test/gestures.test.js` | `# tests 21`, `# pass 21`, `# fail 0` (было 16, +5) | PASS |
| 3 | `node --check www/js/gestures.js` | exit 0 | PASS |
| 4 | `python C:\Temp\opencode\extract-inline.py` → `node --check C:\Temp\opencode\app-check-002a-verify.mjs` | `extracted 69094 chars` (было 69195: −`suppressClick`/обёртка, +`placeMenu`/guard); exit 0 | PASS |
| 5 | Inline по маркерам (`Select-String` по извлечённому модулю) | `import … placeMenu` (стр. 11), `let menuOpenedAt = 0` (673), `placeMenu({` (693), `menuOpenedAt = Date.now()` (699), capture-guard с `Date.now() - menuOpenedAt < 400` (771); `suppressClick` — **0 вхождений** | PASS |
| 6 | SHA-256 `www/index.html` | `87d301addda3172d2aae120cb109645be44fa1994f3caa40af25db17461e74fb` | — |
| 7 | SHA-256 `www/js/gestures.js` | `5fe8caa82b59544014e7a98554ce8c9bbe749bd5da7eb824b34f4ef51a63c1fe` | — |
| 8 | SHA-256 `test/gestures.test.js` | `54fb509faaaf64e1ef917bcd0248edc7b3115120f9a6e1f7b7381d0ee7abd45a` | — |
| 9 | Статически: `suppressClick` / `openMenuFromGesture` / `vh - 300` / `vw - 220` | 0 вхождений в `www` | PASS |
| 10 | Статически: клик по пункту меню после 400 мс | guard пропускает (target внутри меню) → `item.onclick` (нативный click доходит до target-фазы); клик по заметке при закрытом меню → ранний `return`; клик вне меню после 400 мс → `classList.remove('visible')` | PASS (по коду) |
| 11 | Браузерный гейт | не запускался — зона оркестратора | N/A |

## 5. НАХОДКИ (09)

- **F-1 (уровень 2, residual A-1, не закрыт полностью).** `placeMenu` гарантирует «меню выше точки» только если меню помещается сверху: при `vh < 2*menuH + gap + 2*edge` (при `menuH ≈ 315` это примерно `vh < 656`) кламп ставит `top = edge`, и меню снова может накрыть точку. Документный guard закрывает это только на 400 мс; если пользователь держит палец > 400 мс **после** появления меню, синтетический `click` не будет погашен и может попасть в пункт. Для ландшафта телефона это реально. Полное закрытие — «требовать новый `pointerdown` для активации пункта» или масштабировать/скроллить меню; в задании этого нет, поэтому не добавлял. Гейт `long-press-bottom-edge` покрывает только штатный портретный случай (ожидание 380 мс).
- **F-2 (наблюдение, цена замера).** `getBoundingClientRect()` после `classList.add('visible')` вызывает принудительный layout на каждое открытие меню. Один reflow на жест — приемлемо, альтернативы (кэш размеров) без нужды.
- **F-3 (наблюдение, guard шире «первого клика»).** В окне 400 мс после открытия гасится **любой** `click`, включая клик вне меню, которым пользователь хотел закрыть меню. Поэтому тестовый `closeMenu()` ждёт 450 мс. Это принятое поведение по заданию (первый клик не должен ничего активировать), но его нужно помнить в шагах гейта.
- **F-4 (наблюдение, pre-existing, не правил).** Закрытие меню кликом по другой заметке после 400 мс: `mouseup` этой заметки уже вызывает `toggleNote` (toggle живёт на `mouseup`, а не на `click`), т.е. «клик мимо меню» одновременно переключает заметку. Так было и до карты; в A-1 не входит. Если это нежелательно — отдельная карта.
- **F-5 (документация/артефакт).** Артефакт гейта (`appHash 5b57617b…`) устарел после правки; расширенная expression-версия на 25 шагов лежит в `C:\Temp\opencode\gate-ux-001-expr.js`, но не выполнена. Нужен повторный прогон оркестратора с записью нового `appHash` (`87d301ad…`) и `expressionFile` (+SHA-256), как требует A-2.
- **F-6 (minor, оценка из задания).** «Тёмная ≈5:1» для `#a9a9a3` на `#1a1a1c` неверна: фактически **7.36:1**. Цвет соответствует заданию, порог выполнен; расхождение — только в ожидании.
- **F-7 (minor).** `opacity: 1` в `.note.deleted` избыточен (значение по умолчанию), но оставлен явно по заданию — чтобы удаление `opacity: .6` было видно в диффе и не «всплыло» обратно.
- **F-8 (процесс, вне моей зоны).** A-3 (нет ревьюера) и `trash-absent`/герметичность профиля остаются за оркестратором; этот фикс их не касается.

## 6. Неопределённости

- Реальный синтетический `click` после `touchend` в браузере не проверялся: браузерного прогона не было (зона гейта). Логика проверена чтением кода и статикой: `touchstart/touchend` синтетические события в гейте создаются через `new Event(...)` и `click` диспатчится вручную — для них guard работает по времени, независимо от устройства.
- Поведение `getBoundingClientRect()` на элементе, которому только что добавили `visible` (`display:none → block`) в том же кадре, отдельно не измерялось; в Chromium/WebKit это форсированный layout и корректный размер. Ширина меню ограничена `min-width: 200px` и контентом; при контенте шире viewport `menuW > vw` формула даёт `left = edge` и горизонтальный выход за экран — по заданию это не требуется обрабатывать.
- Влияние изменения `opacity` на вид корзины в тёмной теме оценивалось только расчётом контраста, без скриншота: цвета взяты из `--bg`, фон заметки прозрачный, поэтому расчёт применим напрямую.
- Число 238 в `npm test` включает 21 gestures-тест; других изменений в тестах нет.
