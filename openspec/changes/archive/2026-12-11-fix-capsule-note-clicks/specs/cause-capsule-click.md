# Cause: capsule note clicks dead (fix-capsule-note-clicks)

## Root cause (verified, file:line)

Цепочка (каждый шаг подтверждён чтением кода в explore-туре):

| Шаг | Файл:строка | Факт |
|---|---|---|
| 1 | `render-note-row.js:44-48` | Для `variant: 'capsule'` базовый класс берётся из `classes.base` (`capsule-note`), variant-класс из `classes.capsule` (`note--capsule`). Итоговый DOM-класс: `capsule-note note--capsule`. Класса `note` нет. |
| 2 | `render-note-row.js:82` | `data-id="${escapeHtml(id)}"` добавляется безусловно, для всех variant. Гипотеза «нет data-id» отвергнута. |
| 3 | `app.js:1058` | Капсульный цикл вызывает `renderNoteRow(n, { variant: 'capsule', classes: { base: 'capsule-note', capsule: 'note--capsule' }, ... })`. |
| 4 | `app.js:1217` | `attachNoteHandlers`: `document.querySelectorAll('.note:not(.deleted)')`. Не совпадает с `capsule-note` → 0 совпадений → слушатели не навешаны. |
| 5 | `app.js:1178` | `attachNoteHandlers()` вызывается внутри `render()` ПОСЛЕ `list.innerHTML = html` (1126). Re-render сам по себе не «теряет» обработчики — их не было и на первом рендере. |
| 6 | `app.js:1129` | Голова капсулы (`.capsule-head[data-action="toggle-capsule"]`) получает собственный `onclick` — поэтому аккордеон работает, а строки внутри — нет. |
| 7 | `app.js:2763` | `focusNoteByDelta` использует `.note[data-id]` — капсульные строки исключены и из клавиатурной навигации (тот же корень). |

## Синтетический repro (без браузера, T1 оформляет в .opencode/.tmp)

```
<div id="list"><div class="capsule-note note--capsule" data-id="x">…</div></div>
document.querySelectorAll('.note:not(.deleted)').length  → 0
document.querySelectorAll('.capsule-note[data-id]').length → 1
```
Вывод: строка существует, селектор её не находит.

## Открытые вопросы T1 (ответы зафиксировать в cause-doc)

**T1.3 — биндит ли `attachNoteHandlers` `click` per-element?**
Проверено в explore-туре (чтение `app.js:1232-1356`): per-element слушателей `click` НЕТ. Полный набор: touchstart/move/end/cancel (1232-1301), mousedown/move/up/leave (1308-1348), contextmenu (1350). Toggle — в `mouseup` (`app.js:1342`, action 'toggle') и `touchend` (`app.js:1291`). Document-level `click` на 1467 только закрывает `#branchMenu` (guard `menu.contains`), ничего не toggl'ит.
Следствие для T2: удалять из `attachNoteHandlers` нечего (2.1 — verify-only). НАСТОЯЩИЙ double-fire риск — наивное добавление делегированного `click` на `#list`, который сам toggl'ит: на обычных `.note` строках сработает и `mouseup`-toggle, и `click`-toggle → двойное срабатывание. Пин 3 (double-fire guard) это ловит.

**T1.4 — call sites `attachNoteHandlers`?**
Один вызов, в `render()` на `app.js:1178`, после `list.innerHTML` (1126). Уже корректный — T2.4 verify-only, второй вызов не добавлять. Капсульный body создаётся внутри `list.innerHTML`, поэтому расширение селектора покрывает re-render (свернуть/развернуть → новый body → новые строки → следующий `render()` → `attachNoteHandlers` с расширенным селектором их находит).

## Refuted альтернативы (line refs)

| Гипотеза | Опровержение |
|---|---|
| data-id отсутствует | `render-note-row.js:82` — безусловно, все variant |
| pointer-events: none | CSS `index.html:82-88` — только padding/font-size/opacity; `pointer-events:none` есть только у `.swipe-bg` (внутри sheet-строк), `.girl` (пока не `.visible`), `.toast`, `.corr-pending`, `.sheet-arrow:disabled` |
| перекрытие / z-index | `.capsule-body` без position/z-index; ничего поверх строк не найдено |
| touch-action: none | `.capsule-note` не переопределяет (на `.note` — `pan-y`, но `.note` на капсуле нет) |
| «потеря после re-render» | обработчиков не было и на первом рендере — селектор не совпадает изначально (`app.js:1217` vs классы из `render-note-row.js:44-48`) |

## Pin definition (приёмка T2)

1. dispatched `click` на `.capsule-note[data-id]` внутри `#list` вызывает `toggleNote(id)` ровно один раз.
2. Селектор в `attachNoteHandlers` (`.note:not(.deleted), .capsule-note:not(.deleted)`) матчит оба вида строк; `focusNoteByDelta` nodeList включает капсульные строки.
3. Обычная `.note[data-id]` строка: dispatched click → toggle ровно один раз (double-fire guard: mouseup-toggle + любой click-toggle не должны суммироваться).
4. `attachNoteHandlers` больше не биндит `click` per-element (verify: его там нет; если появится — перенести в делегирование, не дублировать).
5. Re-render case: после collapse/expand капсулы клик по капсульной строке toggl'ит (покрыто: `attachNoteHandlers` вызывается в `render()`).

## Скоуп / не-скоуп

В скоупе: `www/js/app.js` (селекторы 1217, 2763; verify 2.1/2.4), `test/app.test.js` (3 аддитивных пина), cause-doc, tasks.md строки T2/T3.
Вне скоупа: `render-note-row.js` (не трогать — data-id уже безусловно; альтернатива «добавить класс note» записана, не выбрана), CSS (pointer-events отсутствует — нечего чинить), version places (behavior fix, не release), коммит/пуш (слово пользователя), `www/js/capsule-ui.js` (состояние аккордеона исправно).