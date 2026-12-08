# M2-UX-001 — фикс 2: блокер B-1 и minors (m-1, m-3, m-4, n-1, n-2)

Карта: `M2-UX-001` (`docs/superpowers/plans/2026-11-23-m2-plan.md:87-114`). Дата: 2026-11-24. Роль: `general` (руки оркестратора, контракт 15). Вход: `.runs/M2/reports/UX-001-reviewer.md` (REQUEST_CHANGES, блокер B-1), `.runs/M2/reports/UX-001-fix.md`.

Правки только по перечисленному: `www/index.html` (CSS, `restoreNote`, `undoDelete`, `attachNoteHandlers`), `www/sw.js` (версия кэша), `test/gestures.test.js` (4 кейса), `test/pwa.test.js` (ожидание версии), этот отчёт. Не тронуты `DB`, `Audit` (только существующие вызовы), `Monitor`, `Corrections`, `WordLearningService`, `addNote` (включая `importAll`/`exportAll`/`resetToDefault`), `filterDeletedToday`, `renderDeleted`, `placeMenu`, документный `click`-guard, план/TD/CHANGELOG/README/ARCHITECTURE. Коммитов нет, браузер не запускался (real-touch гейт — зона оркестратора).

## 1. Что исправлено

| Файл:строка | Изменение |
|---|---|
| `www/index.html:60` | B-1.3: `.note, .overdue-item { user-select: none; -webkit-user-select: none; }` — long-press не уходит в нативное выделение текста. |
| `www/index.html:62` | Компенсация: `.note textarea { user-select: text; -webkit-user-select: text; }` — иначе `user-select: none` на предке мог бы запретить выделение в правке текста (`startEdit` подменяет `.note-text` на `textarea`). Правило не входит в список B-1, добавлено как страховка от регрессии редактора; см. §5 F-4. |
| `www/index.html:103` | n-2: `.branch-menu` получил `max-height: calc(100vh - 16px); overflow-y: auto;`. `placeMenu` и его тесты не менялись. |
| `www/index.html:632-643` | m-4: `restoreNote` после успешного `deletedAt = null` вызывает `hideGirl()` и `state.pendingDelete = null` (СПЕРЕДИ `render()`), затем `render()`. |
| `www/index.html:645-659` | m-4: `undoDelete` при `!n || n.deletedAt == null` делает `hideGirl(); return;` — без записи `UNDO_DELETE` и без лишнего `render()`. Осмысленный `UNDO_DELETE` пишется только когда заметка реально была удалена. |
| `www/index.html:831` | n-1: в замыкании заметки `let multi = false, lastTouchTs = 0;`. |
| `www/index.html:837-838` | B-1.2: `const isCompatMouse = e => (e.sourceCapabilities && e.sourceCapabilities.firesTouchEvents) || Date.now() - lastTouchTs < 700;` |
| `www/index.html:840-859` | n-1: `touchstart` — `lastTouchTs`; при `touches.length !== 1` → `clearTouchTimer()`, `multi = true`, выход; при одном пальце `multi = false`. Дополнительно (см. §5 F-3) закрывается открытое меню. |
| `www/index.html:861-876` | n-1: `touchmove` — `lastTouchTs`; при `touches.length !== 1` → `return` до чтения `touches[0]`. |
| `www/index.html:878-899` | B-1.1 + n-1: `touchend` — non-passive, первым делом `e.preventDefault()`, затем `lastTouchTs`, сброс таймера; при `multi`: пока остаётся палец (`e.touches.length > 0`) — выход, на последнем пальце `multi = false`, флаги сброшены, **без toggle**; иначе `resolveTouchAction` → `toggleNote`. |
| `www/index.html:901-909` | n-1: `touchcancel` сбрасывает `multi`. |
| `www/index.html:915-959` | B-1.2: guard `if (isCompatMouse(e)) return;` первой строкой в `mousedown`, `mousemove`, `mouseup`; в `contextmenu` — `preventDefault()` (нативное меню не нужно), затем guard, затем `clearMouseTimer()`/`openBranchMenu`. Сброс `mouseDown`/`mouseMoved`/`mouseLong`/таймера происходит только после guard. |
| `www/sw.js:4` | m-3: `CACHE_PREFIX + 'v1'` → `CACHE_PREFIX + 'v2'`. |
| `test/gestures.test.js:65-80` | m-1: +4 теста (границы −60/−59, 299/300, равная диагональ −100/−100, сдвиг ровно 8). |
| `test/pwa.test.js:75` | m-3: ожидание `'v1'` заменено на версионно-независимое `/const CACHE = CACHE_PREFIX \+ 'v\d+';/` — иначе тест ловил бы только конкретную версию. |

## 2. Как именно подавлены compatibility mouse events (порядок)

Тап на телефоне до фикса: `touchstart → touchend` (toggle #1) `→ mousedown → mouseup` (toggle #2) `→ click` (закрывает меню). Long-press: `touchstart` → таймер 300 мс открывает меню → `touchend` → compat `mousedown` заводит новый таймер и сбрасывает флаги → compat `mouseup` делает toggle.

После фикса:

1. **`touchstart`** (passive): `lastTouchTs = now`. Меню, если было открыто, закрывается здесь (компенсация за исчезнувший `click`, §5 F-3).
2. **`touchend`** (non-passive): **`e.preventDefault()` — первым оператором**. По спецификации Touch Events отмена `touchend` отменяет и последующие compatibility mouse events, и `click`. Поэтому в норме compat-события до заметки вообще не доходят.
3. **Если браузер их всё же прислал** (Safari/старые Chrome), `mousedown`/`mousemove`/`mouseup`/`contextmenu` первым делом проверяют `isCompatMouse(e)`: `sourceCapabilities.firesTouchEvents === true` **или** `Date.now() - lastTouchTs < 700`. Guard стоит **до** любых присваиваний, включая `mouseDown = true`, `clearMouseTimer()` и сброс `mouseLong`, поэтому compat-событие не может ни завести второй таймер, ни завершить toggle.
4. **`lastTouchTs` обновляется** в `touchstart`, `touchmove`, `touchend` (и `touchcancel`) в замыкании каждой заметки; окно 700 мс шире, чем задержка compat-событий и таймер long-press (300 мс).
5. **`user-select: none`** на `.note`/`.overdue-item` — long-press не выделяет текст, значит браузер не показывает нативное меню выделения и не отменяет наш `longPressed`.
6. **Мультитач**: второй палец на `touchstart` очищает таймер и ставит `multi`; `touchmove` при `touches.length !== 1` игнорируется; `touchend` при `multi` закрывает жест без toggle и держит `multi` до поднятия последнего пальца.

Итог по сценариям (по коду): тап → ровно один `COMPLETE`/`REOPEN` из `touchend`; long-press → меню открывается на 300 мс и остаётся видимым после отпускания, `completedAt` не меняется (`resolveTouchAction` при `longPressed` возвращает `'menu'`); свайп −100 px → один toggle; два пальца → ничего.

## 3. Тесты

`test/gestures.test.js` — 21 → **25**:

| Тест | Ожидание |
|---|---|
| `касание: граница свайпа −60 — toggle, −59 — none` | `dx = -GESTURE.SWIPE_MIN` → `toggle`; `dx = -(SWIPE_MIN-1)` → `none` |
| `касание: граница тапа 299 — toggle, 300 — none` | `durationMs = TAP_MAX_MS-1` → `toggle`; `= TAP_MAX_MS` → `none` |
| `касание: равная диагональ −100/−100 — none` | строгое `ax > ay` не выполнено → `none` |
| `касание: сдвиг ровно на порог движения 8 — ещё тап` | `dx = MOVE_THRESHOLD, dy = 0` → `toggle` |

Значения берутся из `GESTURE`, а не из литералов: тест ловит смену оператора (`<` → `<=`, `>` → `>=`), а не переименование константы.

## 4. Проверки

| # | Команда/проверка | Ожидание | Факт | PASS |
|---|---|---|---|---|
| 1 | `npm test` | 242/242, fail 0 | `# tests 242`, `# pass 242`, `# fail 0`, `# cancelled 0`, `# skipped 0`, `# todo 0` (было 238, +4) | PASS |
| 2 | `node --test test/gestures.test.js` | 25/25 | `# tests 25`, `# pass 25`, `# fail 0` (было 21, +4) | PASS |
| 3 | `node --check www/js/gestures.js` | exit 0 | exit 0 | PASS |
| 4 | `node --check www/sw.js` | exit 0 | exit 0 | PASS |
| 5 | Inline-модуль по маркерам `<script type="module">…</script>` → `node --check` | exit 0 | 71 497 символов (было 69 094), exit 0 | PASS |
| 6 | Статика: guard `isCompatMouse` в `mousedown`/`mousemove`/`mouseup`/`contextmenu` | 4/4 | 4/4 PASS (скрипт `C:\Temp\opencode\ux001-fix2-static.mjs`, 22 проверки, failed 0) | PASS |
| 7 | Статика: `touchend` — `e.preventDefault()` первым + `{ passive: false }` | есть | `e.preventDefault()` на `:881`, закрытие `}, { passive: false });` на `:899` | PASS |
| 8 | Статика: `firesTouchEvents` + окно `lastTouchTs < 700`; обновление в `touchstart`/`touchmove`/`touchend` | есть | `:837-838`, `:841`, `:862`, `:882` | PASS |
| 9 | Статика: `user-select: none` на `.note`/`.overdue-item`; `max-height`/`overflow-y` у `.branch-menu` | есть | `:60`, `:103` | PASS |
| 10 | Статика: `restoreNote` → `hideGirl()` + `pendingDelete = null`; `undoDelete` → `!n \|\| deletedAt == null` → `hideGirl(); return;` | есть | `:640-641`, `:650-653` | PASS |
| 11 | Статика: `multi` в `touchstart`/`touchmove`/`touchend` | 3/3 | 3/3 | PASS |
| 12 | `sw.js`: `CACHE = CACHE_PREFIX + 'v2'`; `activate` фильтрует `key.startsWith(CACHE_PREFIX) && key !== CACHE` | v1 удаляется | `:4`, `:46` — при активации v2 удаляется `livenotepad-v1` | PASS |
| 13 | Статика: `deleteNote(` в `attachNoteHandlers` | 0 | 0 (единственный вызов — меню) | PASS |
| 14 | SHA-256: `www/index.html` / `www/sw.js` / `test/gestures.test.js` / `test/pwa.test.js` | — | `E865B543…` / `D4D6DAC4…` / `311E8360…` / `354E163C…` | — |
| 15 | Браузерный гейт, CDP real touch | — | не запускался — зона оркестратора | N/A |

Совместимость с синтетическим гейтом (`C:\Temp\opencode\gate-ux-001-expr.js`, 25 шагов, не запускался): его `touch()` шлёт `new Event(...)` без `sourceCapabilities`, то есть обновляет `lastTouchTs` и попадает под временной guard. Минимальный разрыв «последний touch → следующий синтетический mouse» в файле — шаг 6 → шаг 7: `delay(250)` + `closeMenu()` (`delay(450)` + click + `delay(150)`) ≈ **850 мс** > 700 мс; шаг 8 → шаг 9 ≈ 1100 мс. Значит шаги `long-press-mouse-menu` и `menu-has-delete`/далее guard'ом не гасятся. Запас ~150 мс — хрупкий: если оркестратор сократит паузы в гейте, синтетическая мышь начнёт глохнуть (см. §5 F-6).

## 5. НАХОДКИ (09)

- **F-1 (blocker B-1 — закрыт по коду).** Двойной toggle и закрытие меню после отпускания устранены на трёх уровнях: `preventDefault` на `touchend` (основной), guard `firesTouchEvents`/`lastTouchTs` в 4 мышиных обработчиках (страховка), `user-select: none` (нативное выделение). Проверено статикой и тестами; **финальное подтверждение — real-touch гейт оркестратора**, браузер я не запускал.
- **F-2 (minor m-1 — закрыт).** 4 граничных теста добавлены, 25/25.
- **F-3 (компенсация, вне списка — осознанно).** `touchstart` теперь закрывает открытое меню. Без этого фикс дал бы регрессию: `touchend` гасит `click`, поэтому документный обработчик больше не получает клик при тапе по другой заметке, и меню осталось бы висеть (до фикса compat-click его закрывал). Поведение «тап мимо меню закрывает меню» сохранено; тапы по пустому месту и так закрывают его через документный `click`. Затрагивает только `attachNoteHandlers`, `placeMenu`/документный guard не менялись.
- **F-4 (компенсация, вне списка — осознанно).** `.note textarea { user-select: text; }` — гарантия, что `user-select: none` на `.note` не сломает выделение в inline-редакторе. Специфичность выше, влияет только на редактор. Побочный эффект основного правила: на ПК текст заметки мышью больше не выделяется (скопировать можно только через «Изменить текст» → textarea). Это прямое следствие требования B-1.3.
- **F-5 (minor m-4 — закрыт).** Второй `UNDO_DELETE` невозможен: `restoreNote` гасит Листика и `pendingDelete`; `undoDelete` при `deletedAt == null` выходит без аудита. `RESTORE` и `UNDO_DELETE` остаются различимыми событиями.
- **F-6 (процесс/major-риск, вне моей зоны).** Временной guard `700 мс` шире, чем нужно для compat-событий (они идут в пределах десятков мс). Для синтетики без `sourceCapabilities` (гейт) это окно работает как «мышь после тача игнорируется 700 мс». В гейте запас 150 мс (§4). Если оркестратор добавит real-touch шаг, после которого сразу пойдёт синтетический `mousedown`/`mouseup`, шаг упадёт по причине методики, а не кода. Варианты: держать паузу ≥ 700 мс между touch- и mouse-шагами либо переводить гейт на `Input.dispatchMouseEvent` (реальные события несут `sourceCapabilities`).
- **F-7 (minor n-1 — закрыт по коду).** Мультитач больше не открывает меню и не переключает заметку: таймер снимается на втором пальце, `touchmove` игнорируется, `multi` держится до поднятия последнего пальца (иначе второй `touchend` быстрого двухпальцевого тапа мог бы дать toggle — этот край отдельно закрыт условием `e.touches.length > 0`).
- **F-8 (minor m-3 — закрыт).** `v2` + `activate` удаляет `livenotepad-v1`. Тест `test/pwa.test.js` больше не привязан к номеру версии, но по-прежнему требует версионированный `CACHE` от префикса.
- **F-9 (nit n-2 — закрыт частично).** `max-height: calc(100vh - 16px)` + `overflow-y: auto` не дают меню выйти за экран; `placeMenu` не менялся, поэтому в диапазоне `vh ≲ 662` меню всё ещё может накрыть точку нажатия (см. §7). На 390×844 (`menuH ≈ 317`) геометрия корректная.

## 6. Неопределённости

- Реальный браузер не запускался. Ключевое допущение — отмена `touchend` подавляет compat mouse events и `click` в Chrome/Android и Safari/iOS. Это поведение спецификации Touch Events; при этом guard `lastTouchTs` остаётся работоспособным и без этой отмены, поэтому даже если конкретный браузер `preventDefault` проигнорирует, двойного toggle быть не должно (но click по заметке всё же не должен активировать меню — там свой 400 мс guard).
- `sourceCapabilities` отсутствует в Firefox/Safari — там работает только временное окно 700 мс (в этих браузерах compat-задержка меньше). На гибридных устройствах (тач + мышь) реальный клик мышью в течение 700 мс после касания заметки будет проигнорирован — принятая плата за страховку.
- `preventDefault` на `touchend` отменяет и `click` для скринридеров, если те генерируют touch-события. Действие заметки живёт в `touchend`, поэтому toggle доступен; пункты меню — обычные `click`-цели вне `.note`, их это не касается. На реальном TalkBack/VoiceOver не проверялось.
- Взаимодействие `max-height`/`overflow-y: auto` с `getBoundingClientRect()` в `openBranchMenu`: высота теперь капнута до `vh - 16`, поэтому `placeMenu` получает уже клампнутый размер; на 390×844 кап не срабатывает (`317 < 828`), на ландшафте меню становится прокручиваемым оверлеем. Скролл внутри меню на touch не проверялся (пункты меню не имеют собственных touch-обработчиков, `preventDefault` на заметке к ним не применяется).
- `hideGirl()` в `restoreNote` вызывается безусловно: если было удалено две заметки и пользователь возвращает не ту, что в подсказке, Листик скроется. Так задано в контракте (m-4) и так безопаснее для аудита; сценарий маловероятен (подсказка живёт 3.7 с).
- `npm test` = 242 включает 25 gestures-тестов; других изменений в тестах нет.

## 7. Остаточный риск при `vh < ~656 px`

`placeMenu` не менялся (по контракту). Арифметика для `menuH ≈ 317`, `gap = 10`, `edge = 8`:

- раскрытие вверх включается при `y > vh - 327`;
- «вверх без накрытия точки» требует `y - menuH - gap ≥ edge`, т.е. `y ≥ 335`;
- оба условия одновременно выполнимы только при `vh > 327 + 335 = 662` (у ревьюера с `menuH ≈ 315` выходило ~656).

Значит при `vh ≲ 662` (ландшафт телефона, split-screen, клавиатура) кламп ставит `top = 8` и меню накрывает точку нажатия по вертикали. Практические следствия:

- **touch**: безопасно — compat `click` отменён в `touchend`, повторного открытия меню нет, `completedAt` не меняется;
- **гибрид/мышь**: ПКМ-long-press открывает меню, `mouseup` уходит в пункт меню (обработчик `mouseup` висит на заметке, а не на меню), а синтетический `click` по пункту гасится документным guard'ом только 400 мс после открытия. Если держать кнопку дольше 400 мс после появления меню, клик может активировать пункт («Убрать ветку»/«Удалить»). Это унаследованный риск F-1 из `UX-001-fix.md`, `max-height` его не устраняет, а лишь гарантирует, что меню не выйдет за нижнюю кромку.
- Полное закрытие требует либо менять `placeMenu` (например, при нехватке места прижимать меню к краю и требовать нового нажатия для активации пункта), либо вернуть «первый клик всегда гасится до нового `pointerdown`». В это задание не входило.
