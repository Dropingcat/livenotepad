# M2-UX-001 — жесты, мышь и корзина: развести «выполнено» и «удалить»

Карта: `M2-UX-001` (`docs/superpowers/plans/2026-11-23-m2-plan.md:87-114`). Дата: 2026-11-24. Роль: `general` (руки оркестратора, контракт 15).

Правки точечные: новые `www/js/gestures.js`, `test/gestures.test.js`; в `www/index.html` — импорт, `render`, `renderNote`, `renderDeleted` (проверено, не менялся), `attachNoteHandlers`, `openBranchMenu`, `state`, CSS, плюс семантика `reopenedAt` в `toggleNote` (требование DoD-1, см. НАХОДКИ L3-7); в `www/sw.js` — одна строка `ASSETS` (иначе падает `test/pwa.test.js`); `docs/ARCHITECTURE.md`, `PROGRESS.md`. Не тронуты `DB`, `Audit` (только вызовы), `Monitor`, `Corrections`, `WordLearningService`, `addNote`, `importAll`, `exportAll`, `resetToDefault`, `filterDeletedToday`, `test/live-sheet.test.js`, план/TD/CHANGELOG. Коммитов нет; браузер не запускался (зона гейта оркестратора).

## 1. Что сделано

### `www/js/gestures.js:1-41` — новый чистый модуль
- `GESTURE` (`:6-11`): `TAP_MAX_MS: 300`, `MOVE_THRESHOLD: 8`, `SWIPE_MIN: 60`, `SWIPE_MAX: 150`, `Object.freeze`.
- `resolveTouchAction({ dx, dy, durationMs, longPressed })` (`:19-28`): `longPressed → 'menu'`; при `|dx|>8` или `|dy|>8` — `'toggle'` только если `dx <= -60` и `|dx|>|dy|`, иначе `'none'`; иначе `durationMs < 300 ? 'toggle' : 'none'`.
- `resolveMouseAction({ button, moved, durationMs, longPressed })` (`:36-41`): `button !== 0 → 'none'`; `longPressed → 'menu'`; `moved → 'none'`; иначе тап по `durationMs < 300`.
- Без DOM, без `Date.now()`, без побочных эффектов; JSDoc по-русски. Аргументы по умолчанию — пустой вызов безопасен.

### `test/gestures.test.js:1-67` — 16 тестов (`node:test` + `node:assert/strict`)
- Касание (9): тап 120 мс; удержание 400 мс; влево −100; влево −40; вправо +100; диагональ −100/+150; `longPressed`; граница 0/0/0; пустой вызов.
- Мышь (6): button 2; button 1; button 0 без движения 100 мс; `moved`; `longPressed`; 500 мс.
- Инвариант (1): `GESTURE.SWIPE_MIN > GESTURE.MOVE_THRESHOLD`.

### `www/index.html` — импорт и переключение выполнения
- `:251` — `import { GESTURE, resolveTouchAction, resolveMouseAction } from './js/gestures.js';`.
- `:606-617` — `toggleNote`: `reopenedAt` теперь заполняется при снятии (`:610-612`). До правки поле только обнулялось при выполнении и нигде не получало метку, хотя DoD-1 требует «повторный свайп → снятие (`reopenedAt`)». Логика события `COMPLETE`/`REOPEN` и `completedAt` не изменилась.

### `www/index.html` — `attachNoteHandlers` целиком (`:812-925`)
- **Касание** (`:827-868`): `touchstart` игнорирует `e.touches.length > 1`, пишет `startX/startY`, обнуляет `dxRaw/dyRaw/longPressed`, ставит таймер `TUNING.LONG_PRESS_MS` (300) → `longPressed = true` + `openBranchMenu`; `touchmove` считает `dxRaw/dyRaw`, при выходе за `MOVE_THRESHOLD` снимает таймер, при `dxRaw < -MOVE_THRESHOLD && |dxRaw|>|dyRaw|` вешает `.swiping` и `translateX(clamp(dxRaw, -SWIPE_MAX, 0))`, иначе снимает; `touchend` считает длительность, снимает `.swiping`/`transform`, вызывает `resolveTouchAction`, `'toggle' → toggleNote(id)`; `touchcancel` чистит состояние.
- **Мышь** (`:875-916`): `mousedown` игнорирует `button !== 0` (ПКМ/средняя не запускают ни таймер, ни жест), ЛКМ ставит таймер 300 мс → меню; `mousemove` работает только при `e.buttons & 1`, при смещении > 8 px ставит `mouseMoved` и снимает таймер, никаких `transform`; `mouseup` при `button !== 0` только сбрасывает `mouseDown`, иначе `resolveMouseAction` → `'toggle'`; `mouseleave` чистит таймер и флаги; `contextmenu` — `preventDefault()`, снятие таймера, меню.
- **`click`** (`:918-923`): гасит клик после long-press/ПКМ (см. §3).
- В `attachNoteHandlers` **нет** вызова `deleteNote(` — только `toggleNote` (`:860`, `:903`).

### `www/index.html` — меню: пункт «Удалить»
- `:942` — последним пунктом добавлен `.branch-menu-item.clear.danger[data-action="delete"]` с 🗑 и текстом «Удалить».
- `:955-962` — обработчик: сначала `menu.classList.remove('visible')` (`:956`), затем `Audit.log({ type:'UI', action:'menuDelete' })` (`:957`), `state.pendingDelete = note.id` (`:958`), `showGirl()` (`:959`), `deleteNote(note.id)` (`:960`). Порядок — как в карте; `deleteNote` пишет `DELETE`, `undoDelete` — `UNDO_DELETE`.

### `www/index.html` — корзина
- `:567` — `state.trashExpanded: false`.
- `:748-754` — вместо `.section-head.trash-head` + `deleted.forEach(...)` рисуется `.trash-block` с `.trash-head` («Корзина · N», chev) и `.trash-body` (`hidden`, если свёрнуто). При 0 удалённых блок не рисуется.
- `:762-770` — клик по `#trashHead` меняет `state.trashExpanded`, класс `expanded` и `hidden` тела **без** `render()` (прокрутка не сбрасывается).
- `:735-747` — убран ранний `return` при пустом живом листе: пустой лист и корзина собираются в один `html`, `attachNoteHandlers()` вызывается всегда. Это нужно для DoD-4: при удалении единственной заметки корзина всё равно видна (старый код при `sheet.length === 0` вышел бы до блока корзины).
- `renderDeleted` (`:808-810`) оставлен как был: `.note.deleted`, `data-deleted-id`, `.note-trash-actions`, `.note-trash-hint` («в корзине до полуночи»), `button.note-restore[data-restore]`.
- `renderNote:805` — подсказка свайпа: `${closed ? 'снять' : 'выполнено'}` (было «удалить»); зелёная, не красная.

### `www/index.html` — CSS (`:73-86`, `:107`)
- `.swipe-bg` — зелёный (`rgba(102,187,106,0.18)`, `#2e7d32`) + отдельное правило для тёмной темы (`rgba(102,187,106,0.22)`, `#81c784`).
- `.trash-block`, `.trash-head`, `.trash-head .chev`, `.trash-block.expanded .trash-head .chev`, `.trash-body`, `.note.deleted`, `.note.deleted .note-text`, `.note-trash-actions`, `.note-trash-hint`, `.note-restore`, `.note-restore:hover`.
- `.branch-menu-item.danger` — красный (`var(--overdue)`), добавлен **после** `.clear`, поэтому перекрывает её `color` при той же специфичности. Существующие `.branch-menu-item.clear` и `.overdue-*` не менялись.

### `www/sw.js:21`
- `'./js/gestures.js'` добавлен в `ASSETS`. Без этого `test/pwa.test.js:87` требует покрытия всех `www/js/*.js` и падает — это следствие нового модуля, не отдельная задача. Версия кэша `v1` оставлена: сеть — приоритет (network-first), состав `ASSETS` при install дозаполнит кэш.

### `docs/ARCHITECTURE.md:20`, `:65-81`
- В список модулей добавлен `www/js/gestures.js`.
- Новый раздел «5. Жесты и ввод»: интерфейс, таблица «ввод → действие», удаление только из меню, корзина и `state.trashExpanded`. Последующие разделы перенумерованы (Тесты 6, Процесс 7, Ограничения 8).

### `PROGRESS.md:31-33`
- Формулировки M2 уточнены по факту, галочки не поставлены (закрытие — после ревью/аудита/гейта):
  - «Свайп влево = выполнено/снять (без удаления) + Листик и undo 3.5 с на удаление из меню»;
  - «Корзина дня — свёрнутый блок внизу листа, „вернуть“ до полуночи»;
  - «Long-press 300 мс — меню ветки и пункт „Удалить“ (было 400)».

## 2. Поведение: до / после

| Сценарий | До | После |
|---|---|---|
| Свайп влево по заметке | `currentX < -80` → `deleteNote` + Листик (удаление) | `resolveTouchAction` → `toggleNote` (выполнено/снять), заметка остаётся в листе |
| Повторный свайп влево | снова удаление (уже удалённую не видно) | снятие выполнения: `completedAt = null`, `reopenedAt = now` |
| Свайп вправо / вертикальный скролл / диагональ | `swiping` при `|dx|>10` без направления, удаление возможно | `'none'`, ничего не происходит |
| Тап по заметке, касание | `toggleNote`, если не двигали и < 300 мс | то же, через `resolveTouchAction` |
| Long-press касанием 300 мс | меню (300 мс уже было) | меню, затем `'menu'` — toggle не вызывается |
| ЛКМ тап | `mousedown` без проверки кнопки, `mouseup` → toggle | toggle; `button !== 0` не участвует |
| ПКМ | `mousedown` (button 2) ставил таймер, `contextmenu` открывал меню, `mouseup` мог завершить/удалить заметку | только меню; `completedAt` не меняется |
| Протяжка мышью | `transform` + при `currentX < -80` удаление | `mouseMoved` → `'none'`; никакого `transform`, удаления нет |
| Удаление | свайп влево (touch и mouse) | только пункт «Удалить» в меню: Листик + undo 3.5 с, `UI{menuDelete}` + `DELETE` |
| Корзина | заголовок «Удалено сегодня · N» и заметки прямо в общем списке | свёрнутый `.trash-block` внизу, тело `hidden` по умолчанию, голова раскрывает без `render()`, «вернуть» работает |
| Корзина при удалении последней заметки | ранний `return` — корзины не видно | пустой лист + корзина видны одновременно |
| Подсказка свайпа | «удалить», красная | «выполнено»/«снять», зелёная (обе темы) |

## 3. Подавление закрытия меню после long-press (отдельно)

Проблема: `document.addEventListener('click')` (`www/index.html:1013`; логика не менялась) закрывает меню, если клик пришёлся вне меню. После long-press браузер шлёт `click` на отпускание — и меню закрывалось бы сразу после открытия.

Реализация в `attachNoteHandlers`:
1. В замыкании каждой заметки `let suppressClick = false;` (`:818`), обёртка `openMenuFromGesture(x, y)` (`:819`) ставит `suppressClick = true` и вызывает `openBranchMenu`.
2. Обёртку вызывают оба long-press-таймера (касание `:835`, мышь `:884`) и `contextmenu` (`:915`).
3. На элементе — `click`-обработчик (`:918-923`): при `suppressClick` делает `e.stopPropagation()` (документный обработчик не получает событие) и сбрасывает флаг.
4. `suppressClick` сбрасывается в `touchstart` (`:832`) и `mousedown` (`:876`) — флаг не «залипает» на следующем жесте.
5. Меню позиционируется с `top = y + 10`, поэтому точка отпускания остаётся над заметкой, а `click` приходит на сам элемент, где флаг и срабатывает.

Для касания подавление включено сознательно (в карте сформулировано для мыши): после `touchend` браузер тоже шлёт синтетический `click`, и без флага меню закрывалось бы на телефоне. Ветка `resolveTouchAction` при этом возвращает `'menu'`, поэтому `toggleNote` не вызывается.

## 4. Проверки

| # | Проверка | Ожидание | Факт | PASS/FAIL |
|---|---|---|---|---|
| 1 | `npm test` | `# fail 0` | `# tests 233`, `# pass 233`, `# fail 0`, `# cancelled 0`, `# skipped 0`, `# todo 0` (было 217, +16) | PASS |
| 2 | `node --check www/js/gestures.js` | exit 0 | exit 0 | PASS |
| 3 | Inline-модуль: `python C:\Temp\opencode\extract-inline.py` → `node --check C:\Temp\opencode\app-check-002a-verify.mjs` | exit 0 | извлечено 69 195 символов, `node --check` — exit 0 | PASS |
| 4 | Статически: в `attachNoteHandlers` нет `deleteNote(` | 0 | 0 (`deleteNote` в файле: определение `:618`, вызов только `:960` — пункт меню) | PASS |
| 5 | `toggleNote` только tap/клик/свайп влево | да | `:860` (touch), `:903` (mouse), `:779` (элемент «Просрочено», существовавший путь) | PASS |
| 6 | SHA-256 `www/index.html` | — | `5b57617ba5cd9a78e187426edb8cb48bb33efb87b25ed6c28f9ca5f593b533c3` | — |
| 7 | SHA-256 `www/js/gestures.js` | — | `5465951764c1b2f3db1e3fbec49f81497c3b69083d9853ad24c5ee0693b5ecaf` | — |
| 8 | Браузерный гейт | не запускался — зона оркестратора | N/A | N/A |

### Шаги гейта, которые должны пройти (`gate-ux-001-expr.js`)
1. `app-loaded` — модуль без ошибок, лист отрисован.
2. `trash-absent` — до удалений блока «Корзина» нет.
3. `swipe-left-completes` — `touchstart/touchmove/touchend` с `dx ≈ -100`, `dy ≈ 0`: `completedAt` заполнен, `deletedAt` пуст.
4. `swipe-left-keeps-note` — после свайпа заметка осталась в листе (в «Сделано сегодня»), `DELETE` в аудите нет; повторный свайп снимает выполнение и пишет `reopenedAt`.
5. `left-click-completes` — мышь ЛКМ по заметке: `completedAt` заполнен.
6. `right-click-menu-only` — `mousedown {button:2}` + `contextmenu`: меню видно, `completedAt` не изменился, `deleteNote` не вызван.
7. `left-drag-no-action` — `mousedown` + `mousemove` (> 8 px, `buttons:1`) + `mouseup`: ни toggle, ни удаления, `transform` не появился.
8. `menu-delete-shows-trash` — «Удалить» в меню: Листик виден, `DELETE` в аудите, появился `#trashBlock` с «Корзина · 1», тело `hidden`.
9. `trash-collapsed-by-default` — `#trashBody.hidden === true`, `#trashBlock` без класса `expanded`.
10. `trash-expand-and-restore` — клик по `#trashHead`: тело видно, chev повёрнут; «вернуть» → заметка снова в листе, `RESTORE` в аудите.
11. `console-clean` — `consoleErrors: []`, `stepCount/passCount`, `appHash` = хэш из п. 6.

Дополнительно стоит проверить long-press мышью: меню остаётся открытым после `mouseup`/`click` (подавление из §3), а ПКМ по заметке внизу экрана — клампинг `top` может накрыть точку клика (см. НАХОДКИ L3-5).

## 5. НАХОДКИ (09)

- **L3-1 (обязательная сопутствующая правка, вне списка файлов карты).** Новый `www/js/gestures.js` обязан быть в `ASSETS` (`www/sw.js:21`), иначе `test/pwa.test.js:87-97` падает: тест сверяет `ASSETS` с `readdirSync(www/js)`. Это следствие нового модуля, не смена поведения SW. Версия кэша `v1` не менялась: сеть — приоритет, новый SW при install добавит ассет.
- **L3-2 (необходимая правка `render`, иначе DoD-4 невыполним).** Старый `render()` выходил по `if (sheet.length === 0) return` до блока корзины. Код из карты, вставленный на прежнее место, не показал бы «Корзина · 1» при удалении единственной заметки. Убрал ранний `return`: пустой лист и корзина собираются в один `html` (`:735-747`), `attachNoteHandlers()` вызывается всегда. Внешний вид пустого листа не изменился.
- **L3-3 (наблюдение, поведение).** `state.trashExpanded` намеренно переживает `render()` (требование карты), поэтому после «вернуть»/нового удаления при уже раскрытой корзине тело снова раскроется. Это согласовано с DoD («раскрытие сохраняется после тика render»), но не «сбрасывается после restore».
- **L3-4 (мёртвый стиль).** `.note.deleting` (`www/index.html:63`) больше не используется: анимация удаления свайпом убрана. Стиль оставлен, чтобы не расширять дифф; удалять — отдельной уборкой.
- **L3-5 (наблюдение, edge).** Подавление закрытия меню — на элементе заметки. Если меню при клампинге `top = min(y + 10, vh - 300)` окажется **выше** точки отпускания (long-press у нижней кромки экрана), `mouseup` может прийтись на меню/`body`, `click` не дойдёт до обработчика заметки, и документный обработчик закроет меню. Штатный сценарий (long-press в середине листа) защищён. Проверка — браузерный гейт.
- **L3-6 (наблюдение, офлайн-переход).** Пока старый SW активен, `gestures.js` отсутствует в его кэше; при обновлении страницы офлайн до активации нового SW модуль не загрузится. Network-first и обычный путь обновления это закрывают; кэш-версию не поднимал, чтобы не плодить правки вне карты.
- **L3-7 (обязательная правка DoD, вне списка файлов карты).** `toggleNote` не записывал `reopenedAt` ни при одном снятии: поле только обнулялось при выполнении. DoD-1 явно требует «повторный свайп влево → снятие (`reopenedAt`)». Добавлено `n.reopenedAt = completing ? null : now` (`:612`). `filterLiveSheet`/сортировка поле не читают, так что видимое поведение списка не меняется; меняется только данные заметки и то, что увидит гейт/аудит.

## 6. Неопределённости

- Реальное поведение касаний и синтетического `click` после `touchend` не проверялось: браузер — зона гейта. Тесты покрывают только чистые решатели, не DOM-обвязку.
- Позиция меню при long-press у нижней кромки экрана (L3-5) требует браузерной проверки; правка потребует либо клампить `top` не выше `y - menuHeight`, либо переносить подавление на документный уровень.
- `touchstart` при `e.touches.length > 1` игнорируется, но состояние предыдущего одиночного касания не сбрасывается; для мультитач-жестов это безопасно (нет toggle), однако экзотический сценарий «второй палец во время свайпа» даст `dxRaw` от последнего `touchmove` и `'none'`/`'toggle'` по порогам — не проверялось.
- `reopenedAt` теперь заполняется, но нигде не отображается и не учитывается фильтрами — это соответствует DoD и схеме импорта (`null|число`), но отдельного UI-смысла поле пока не несёт.
- `PROGRESS.md` пункты оставлены без галочек: закрытие M2 — после ревью, аудита и браузерного гейта по плану.
