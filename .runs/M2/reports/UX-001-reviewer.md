# M2-UX-001 — ревью: жесты, мышь, корзина

Карта: `docs/superpowers/plans/2026-11-23-m2-plan.md:87-114`. Дата: 2026-11-24. Роль: `reviewer` (руки оркестратора, контракт 15). Код не правился.

Материалы: отчёт кодера `.runs/M2/reports/UX-001-worker.md`; гейт `.runs/M2/artifacts/UX-001/browser-gate.json`; снапшот `.runs/M2/before/UX-001/index.html`; текущие `www/index.html`, `www/js/gestures.js`, `test/gestures.test.js`, `www/sw.js`; `docs/ARCHITECTURE.md` §5, `docs/PWA.md`.

## Вердикт: REQUEST_CHANGES — 1 блокер

В скоупе карты всё сходится: диф ровно по жестам/корзине/меню/CSS, ПК-ветка мыши, корзина, тесты, хэши и 15/15 гейта — в порядке. Но ключевое **телефонное** поведение не работает: на реальном тач-вводе после `touchend` браузер шлёт compatibility mouse events (`mousedown → mouseup → click`), из-за чего тап даёт **два** toggle (COMPLETE + REOPEN, заметка остаётся открытой), а long-press открывает меню на 300 мс и тут же закрывает его, попутно завершая заметку. Гейт 15/15 этого не видит: он шлёт синтетические `Event('touchstart'/'touchend')`, которые compatibility mouse events не порождают. Это не регрессия UX-001 (старая обвязка страдала тем же), но карта объявляет тап и long-press рабочими, поэтому блокер. Фикс локальный (отменить/проигнорировать compat mouse events после тача) + добавить в гейт шаг с реальным `Input.dispatchTouchEvent`.

## Таблица DoD

| # | DoD | Вердикт | Доказательство |
|---|---|---|---|
| 1 | Свайп влево → `completedAt` заполнен, `deletedAt` пуст, заметка осталась в листе; повторный свайп → снятие (`reopenedAt`) | **PASS** | CDP real touch: свайп −100 px → `completedAt=1795550435805`, `reopenedAt=null`, `deletedAt=null`; гейт `swipe-left-completes`, `swipe-left-keeps-note`; повторный свайп идёт тем же `resolveTouchAction` → `toggleNote` (`www/index.html:610-612`), отдельным шагом гейта не проверен |
| 2 | Удаление свайпом невозможно; только меню → Листик + undo; `DELETE`/`UNDO_DELETE` в аудите | **PASS** | `deleteNote` вызывается только из меню (`www/index.html:960`); в `attachNoteHandlers` (`:812-925`) вызовов `deleteNote` нет; гейт `menu-delete-moves-to-trash`; события `:623`, `:643` |
| 3 | Мышь: ПКМ = меню ровно один раз, `completedAt` не меняется; ЛКМ = выполнено; протяжка = ничего | **PASS** | `mousedown:877` (`button !== 0`), `mouseup:897`, `mousemove:888` (`buttons & 1`), `contextmenu:911-916`; в мышиной ветке нет `transform` и `deleteNote`; гейт `left-click-completes`, `right-click-menu-only`, `left-drag-no-action` |
| 4 | Корзина: «Корзина · 1», тело `hidden`; тап раскрывает и показывает «вернуть»; «вернуть» работает; раскрытие переживает `render()` | **PASS** | гейт `trash-collapsed-by-default`, `trash-expands`, `trash-restore-works`; разметка `:749-753`; тап по голове без `render()` (`:762-770`); `state.trashExpanded` (`:567`) читается в `render` (`:750-752`); клауза «после render» подтверждена кодом, отдельным шагом гейта — нет |
| 5 | `npm test` зелёный (+≥10 тестов gestures); `node --check`; inline-модуль по маркерам — 0 | **PASS** | 233/233; gestures 16/16; `node --check` exit 0; inline 69 204 символа → `node --check` exit 0 |
| 6 | Браузерный гейт: все шаги PASS, `consoleErrors: []`, `appHash` текущего файла | **PASS\*** | артефакт: `stepCount 15`, `passCount 15`, `consoleErrors []`; `Get-FileHash www/index.html` = `5B57617B…` = `appHash 5b57617b…`. \*Методика гейта не покрывает реальный touch (M-1) |
| — | Поведение/решение пользователя: тап = toggle, long-press = меню (телефон) | **FAIL** | CDP real touch: 1 тап → `completedAt=null`, `reopenedAt` заполнен (двойной toggle); long-press → меню открыто на 300 мс, после отпускания `menuAfterRelease=false`, `completedAt` заполнен |

Все нумерованные пункты DoD формально PASS; приёмка ломается на строке «Поведение» и на решении пользователя, которое ревью-чеклист требует проверить отдельно.

## Блокер

### B-1. Реальный тач: тап делает двойной toggle, long-press закрывает меню и завершает заметку

`www/index.html:853-861` (`touchend`), `:875-877` (`mousedown`), `:895-904` (`mouseup`), `:918-923` (`click`), `:1013-1016` (документный обработчик).

Механика на тач-устройстве (Chrome/Android; воспроизведено CDP с `Emulation.setTouchEmulationEnabled` + `Input.dispatchTouchEvent`, 390×844, mobile):

```
tap:        pointerdown(touch) → touchstart → pointerup(touch) → touchend
            → mousedown(button 0) → mouseup(button 0) → click
long-press: то же, с удержанием 650 мс
```

1. `touchend` (`:855`) считает `resolveTouchAction` → `'toggle'` → `toggleNote` (COMPLETE).
2. Следом приходит compat `mousedown`: первая строка обработчика (`:876`) сбрасывает `suppressClick = false`, затем `:878-884` ставит `mouseDown`, `mouseTapStart` и **новый** таймер 300 мс.
3. Compat `mouseup` (`:895-904`): `clearMouseTimer`, `mouseDown` истинен, `mouseLong` ложен, `moved` ложен, длительность < 300 мс → `'toggle'` → `toggleNote` (REOPEN).
4. Compat `click` доходит до `document` (`:1013-1016`) и закрывает меню.

Следствия (наблюдённые значения; два независимых прогона):

| Сценарий | Результат |
|---|---|
| один тап по открытой заметке | `completedAt: null`, `reopenedAt: <now>`; аудит: `COMPLETE` + `REOPEN` |
| второй тап | снова `completedAt: null`, `reopenedAt` обновлён |
| long-press в середине листа | на 300 мс меню открыто; после отпускания меню **закрыто**, `completedAt` заполнен |
| свайп влево −100 px | `completedAt` заполнен, одного toggle достаточно (compat mouse events после движения не приходят) |

То есть на телефоне тап «не отмечает» (двойной toggle гасит сам себя), а long-press не даёт меню — оба ровно те действия, которые карта обязана развести. Отчёт кодера (§2 «Тап по заметке, касание → toggle», §3 «флаг срабатывает… click приходит на сам элемент») описывает только click и не учитывает compat `mousedown`, который сбрасывает флаг **до** click; L3-5 (край экрана) недооценивает проблему — меню закрывается и в середине листа.

**Предложение.** Не давать compatibility mouse events управлять заметкой:
- вариант A (минимальный): в `touchend` вызвать `e.preventDefault()` — listener не passive; это отменяет и compat mouse events, и click;
- вариант B: guard в `mousedown`/`mouseup` — `if (e.sourceCapabilities && e.sourceCapabilities.firesTouchEvents) return;` + `lastTouchTs`-проверка для Safari; **и** не сбрасывать `suppressClick` из compat `mousedown`;
- вариант C: перевести обвязку на Pointer Events (одна ветка `pointerType`).
Плюс `.note { user-select: none; -webkit-user-select: none; }`, чтобы long-press не уходил в нативное выделение текста (на `.note` этого нет — как и на `.overdue-item`/`.branch-menu-item`; `user-select:none` есть только у `.trash-head`/`.overdue-head`). После фикса — шаг гейта с реальным touch (см. M-1): тап = ровно один COMPLETE; long-press = меню видимо после отпускания и `completedAt` не изменился.

**Falsification.** Замечание ложно, если на реальном устройстве (или в CDP touch-эмуляции) один тап даёт `completedAt != null`, а long-press оставляет меню видимым и `completedAt == null`. Проверка: `node C:\Temp\opencode\ux001-tap-probe.mjs` и `node C:\Temp\opencode\ux001-longpress-probe.mjs`; в обоих прогонах получено обратное.

## Замечания

### M-1 (major). Гейт 15/15 не проверяет реальный touch — доказательство DoD-6 неполно
Файл: `C:\Temp\opencode\gate-ux-001-expr.js:38-44, 124-137`; `docs/ARCHITECTURE.md` §6 (методика гейта).
`touch()` создаёт `new Event('touchstart'/'touchmove'/'touchend')` с подменённым `touches`; такие события не порождают compat mouse events и click, поэтому шаг `long-press-menu` проверяет только `completedAt` и не проверяет, что меню осталось видимым после отпускания, а тап-сценарий вообще не проверяется. `DoD-6` формально PASS, но не является доказательством телефонного поведения.
**Предложение.** Добавить в гейт (и в M2-VERIFY-007) шаг на `Input.dispatchTouchEvent` при `Emulation.setTouchEmulationEnabled`: тап — ровно один COMPLETE и `completedAt != null`; long-press — меню видимо после отпускания, `completedAt` не изменился; свайп — один COMPLETE.
**Falsification.** Если в expression-файле уже есть реальные touch-события/CDP-инъекция и проверка видимости меню после отпускания — замечание ложно. В файле только `new Event(...)`.

### m-1 (minor). Нет тестов на точные границы 8/60/300 и на диагональ с |dx| == |dy|
Файл: `test/gestures.test.js:13-35` (касание), `:49-63` (мышь).
Поведение по коду: `dx=-60` → toggle, `-59` → none; `durationMs=299` → toggle, `300` → none; `|dx| == |dy|` (например −100/−100) → none (строгое `ax > ay`); `dx=8` при тапе → toggle (трактуется как тап). Всё разумно, но ни одна из этих границ не закреплена тестом; тесты не тавтологичны (16 различных ожиданий), однако регрессию строгого `<`/`<=` они не поймают.
**Предложение.** Добавить 4 кейса: −60/−59, 299/300, −100/−100, +8/0.
**Falsification.** Если в файле есть `assert` на 60/300/8/равную диагональ — замечание ложно; grep по `60`, `300`, `8` в тесте таких кейсов не находит.

### m-2 (minor). Контраст текста в `.note.deleted` ниже `--muted`
Файл: `www/index.html:81-82`.
`.note.deleted { opacity: .6 }` поверх `.note-text { color: var(--muted) }` даёт эффективный `#b7b7b3` на `#fafaf7` = **1.92:1**, тогда как сам `--muted` на фоне = 3.32:1. Карта требует «контраст ≥ muted», т.е. текст корзины не должен быть светлее muted.
**Предложение.** Убрать `opacity` с текста удалённой заметки (оставить её на строке/полосе) или задать отдельный цвет ≥ muted; окончательно закрывает AUD-006.
**Falsification.** Посчитать контраст `.note.deleted .note-text` с учётом opacity: если ≥ 3.32:1 — замечание ложно (получено 1.92:1).

### m-3 (minor). Версия кэша SW осталась `v1`, хотя `ASSETS` вырос
Файл: `www/sw.js:4, 21`.
Старый SW (v1, без `gestures.js`) после первого онлайн-открытия новой сборки кладёт новый `index.html` в кэш v1 (network-first, `cache.put` на любой same-origin GET) и, как правило, тут же кэширует `gestures.js` при загрузке модуля. Но окно «новый `index.html` уже в кэше, `gestures.js` ещё нет» существует; офлайн-reload в этот момент даст 404 модуля. `activate` при той же версии ничего не чистит.
**Предложение.** Поднять `CACHE` до `v2` (атомарный `addAll` в свежий кэш + удаление v1 в `activate`) отдельной правкой SW/PWA; в этой карте не блокирует.
**Falsification.** С активным старым SW загрузить онлайн и уйти в офлайн до кэширования `gestures.js`, затем reload: если приложение всё равно грузится — замечание ложно (окно узкое, потому и minor).

### m-4 (minor). «Вернуть» из корзины + «вернуть» Листика дают второй `UNDO_DELETE`
Файл: `www/index.html:627-634` (`restoreNote`), `:636-647` (`undoDelete`).
`restoreNote` не прячет Листика и не очищает `state.pendingDelete`; если в течение 3.7 с нажать «вернуть» в Листике, `undoDelete` снова пишет `UNDO_DELETE` и повторно сохраняет уже восстановленную заметку. Данные не портятся, но аудит получает ложное событие. Поведение унаследовано от прежней плоской корзины, не регрессия.
**Предложение.** В `restoreNote` вызывать `hideGirl()` и `state.pendingDelete = null` (или в `undoDelete` проверять, что `deletedAt != null`).
**Falsification.** Удалить → раскрыть корзину → «вернуть» → нажать «вернуть» в Листике: если второго `UNDO_DELETE` нет или Листик уже скрыт — замечание ложно.

### n-1 (minor). Мультитач: второй палец не сбрасывает таймер, `touchmove` читает `touches[0]` без проверки
Файл: `www/index.html:827-841`.
`touchstart` при `e.touches.length > 1` выходит, не очистив уже поставленный таймер; `touchmove` берёт `touches[0]` без проверки количества. Сценарий «второй палец во время свайпа/удержания» может открыть меню в середине жеста или дать скачок `dx` и toggle. `user-scalable=no` снижает риск (pinch в Chrome отключён), но на iOS viewport игнорируется.
**Предложение.** На мультитач очищать таймер и ставить флаг `multi` до `touchend`, в `touchmove` игнорировать при `touches.length !== 1`.
**Falsification.** Двухпальцевый жест на заметке никогда не открывает меню и не переключает заметку — тогда замечание ложно (на устройстве не проверялось, потому minor).

### n-2 (nit). Кламп меню предполагает 300 px, фактическая высота ~317 px; у нижней кромки последний пункт уходит за экран
Файл: `www/index.html:946`.
`top = min(y + 10, vh - 300)`; измеренная высота меню на 390×844 — 317 px, значит при клампе `bottom ≈ 861 > 844`: пункт «Удалить» частично за кадром, а меню накрывает точку отпускания (тогда compat-click может попасть в пункт меню и сменить ветку — второй симптом B-1). После отмены compat events клик исчезнет, но геометрия останется.
**Предложение.** Клампить по фактической высоте (`menu.getBoundingClientRect().height` после `display:block`) + `max-height`/`overflow-y:auto` для мелких экранов.
**Falsification.** После long-press у нижней кромки `menu.getBoundingClientRect().bottom <= innerHeight` — тогда замечание ложно (измерение 317 px и арифметика дают 861).

## Проверки (что выполнено)

| # | Команда/проверка | Ожидание | Факт | PASS/FAIL |
|---|---|---|---|---|
| 1 | `npm test` | 233/233 | `# tests 233`, `# pass 233`, `# fail 0` | PASS |
| 2 | `node --test test/gestures.test.js` | 16/16 | `# tests 16`, `# pass 16`, `# fail 0` | PASS |
| 3 | `node --check www/js/gestures.js` | exit 0 | exit 0 | PASS |
| 4 | Inline-модуль: извлечение по маркерам `<script type="module">…</script>` (Node) → `node --check` | exit 0 | 69 204 символа, exit 0 | PASS |
| 5 | `Get-FileHash -Algorithm SHA256 www/index.html` | = `appHash` гейта | `5B57617BA5CD9A78E187426EDB8CB48BB33EFB87B25ED6C28F9CA5F593B533C3` | PASS |
| 6 | `Get-FileHash` снапшота | `F767CF23…` | `F767CF23B681251E4D47E586FDB7E1373D2E37AEB9B2CC3639819DC08E8EECFA` | PASS |
| 7 | `git diff --no-index` before/current | только скоуп карты | 146 вставок / 59 удалений: CSS, импорт, `state`, `toggleNote`, `render`, `renderNote`, `attachNoteHandlers`, `openBranchMenu`; `DB`/`Monitor`/`Corrections`/`WordLearningService`/`addNote`/`importAll`/`exportAll`/`resetToDefault`/`filterDeletedToday` не тронуты | PASS |
| 8 | Статически: `deleteNote(` в `attachNoteHandlers` | 0 | 0; единственный вызов — `:960` (меню) | PASS |
| 9 | `suppressClick` на реальном тач-вводе | меню не закрывается | FAIL: см. B-1 (compat `mousedown` сбрасывает флаг) | FAIL |
| 10 | CDP real touch: тап | ровно один toggle | FAIL: двойной toggle (`completedAt:null`, `reopenedAt` заполнен) | FAIL |
| 11 | CDP real touch: long-press | меню видимо после отпускания, `completedAt` не изменён | FAIL: меню закрыто, `completedAt` заполнен | FAIL |
| 12 | CDP real touch: свайп −100 px | один COMPLETE | PASS: `completedAt` заполнен | PASS |
| 13 | SW `ASSETS` + `test/pwa.test.js` | все `www/js/*.js` покрыты | `:21` добавлен; тест `test/pwa.test.js:87-97` перечисляет `readdirSync(www/js)` — без строки падал бы | PASS (L3-1 обоснован) |
| 14 | `reopenedAt` vs `filterLiveSheet`/сортировка/импорт | не ломает | `filterLiveSheet` (`live-sheet.js:3-6`) и сортировка поле не читают; `import.js:10,138-141` принимает `null|число` | PASS |
| 15 | Границы решателей | закреплены тестами | не закреплены (m-1); фактическое поведение проверено отдельным прогоном | FAIL (minor) |
| 16 | Контраст текста корзины | ≥ muted (3.32:1) | `.note.deleted` — 1.92:1 | FAIL (minor) |

## Скоуп и побочные правки

- `www/index.html` — ровно жест/корзина/меню/CSS + `state.trashExpanded`, `reopenedAt`, убран ранний `return` в `render`. Перечисленные в чек-листе модули не переписаны (см. проверку 7).
- `www/sw.js:21` — `'./js/gestures.js'` в `ASSETS`. Нужно: `test/pwa.test.js:93-97` сверяет `ASSETS` с фактическим списком `www/js/*.js`; без строки тест падает. Обосновано (L3-1).
- `toggleNote` пишет `reopenedAt` (`:612`) — требование DoD-1; на фильтры/сортировку/импорт не влияет (проверка 14).
- `.note.deleting` (`:63`) остался мёртвым: класс нигде не добавляется (только CSS). Не ошибка карты, техдолг.
- `renderDeleted` (`:808-810`) не менялся относительно снапшота.
- В рабочем дереве также обновлены `README.md`, `docs/CHANGELOG.md`, `docs/GETTING_STARTED.md` (mtime 22:51, после отчёта кодера 22:46). В отчёте кодера их нет; карта их перечисляет. Содержимое описывает заявленное поведение (тап/long-press) и станет верным только после фикса B-1; авторство сверить по журналу. Мои два файла — единственное, что я писал.

## Техдолги (не регистрировать)

- `.note.deleting` — мёртвый CSS (`www/index.html:63`).
- `reopenedAt` пишется, но нигде не отображается и не читается фильтрами — поле без UI-смысла.
- `state.trashExpanded` не сбрасывается после «вернуть»: при новом удалении корзина сразу раскрыта (L3-3, согласовано с DoD).
- `state.pendingDelete` не очищается после `undoDelete`/`restoreNote` (см. m-4).
- Кэш SW остаётся `v1` при выросшем `ASSETS` (m-3).
- `startEdit` содержит дублирующий `if (!el) return;` (`www/index.html:975,977`) — пре-существующее, не трогалось.
- `docs/CHANGELOG.md`/`GETTING_STARTED.md`/`README.md` обновлены вне отчёта кодера — процессный момент, не техдолг кода.

## НАХОДКИ (09)

- **F-1 (blocker, в карте).** Реальный тач ломает тап и long-press из-за compatibility mouse events после `touchend` (B-1). Действие: фикс в карте + re-review; карту не закрывать.
- **F-2 (major, процесс).** Гейт `gate-ux-001-expr.js` синтетический и не может подтвердить телефонное поведение (M-1). Действие: добавить CDP `Input.dispatchTouchEvent` в гейт и в M2-VERIFY-007; пересчитать DoD-6 после фикса.
- **F-3 (minor, тесты).** Нет границ 8/60/300 и равной диагонали (m-1). Действие: 4 кейса в `test/gestures.test.js`, ре-ревью не блокирует.
- **F-4 (minor, CSS).** Контраст `.note.deleted` 1.92:1 < muted 3.32:1 (m-2). Действие: AUD-006.
- **F-5 (minor, PWA).** Кэш SW не версионирован под новый `ASSETS` (m-3). Действие: отдельная правка SW/M6 или TD.
- **F-6 (minor, docs).** README/GETTING_STARTED обещают телефонный тап и long-press, которые сейчас не работают (B-1). Действие: после фикса перечитать формулировки; сейчас не править (чужие файлы).
- **Подтверждены L3-1, L3-2, L3-7** отчёта кодера (SW `ASSETS`; `render` без раннего `return`; `reopenedAt`) — обоснованы и не ломают смежное.
- **L3-3/L3-4/L3-6** — наблюдения подтверждены как техдолг; **L3-5** уточняется: меню закрывается не только у нижней кромки, а на любом long-press (B-1), а у кромки добавляется риск попадания compat-click в пункт меню (n-2).

## Ограничения ревью

- Физического телефона нет: реальный тач воспроизведён Chrome (headless=new) с `Emulation.setTouchEmulationEnabled` + `Input.dispatchTouchEvent` на 390×844, mobile; последовательность совпадает с документированной Chrome-совместимостью (touch → compat mouse → click). Окончательное подтверждение — на Android-устройстве.
- Гейт оркестратора не перезапускался (по контракту); использован артефакт 15/15 и сверен `appHash`.
- Мои probe-скрипты лежат вне проекта: `C:\Temp\opencode\ux001-tap-probe.mjs`, `ux001-longpress-probe.mjs`, `ux001-extract.mjs`, `ux001-len.mjs`. Проектные файлы не менялись; временный профиль Chrome — `C:\Temp\opencode\chrome-profile-uxrev*`.
