# M2-UX-001 — фикс 3: подавление хвоста клика и мультитач вне заметки

Дата: 2026-11-24. Роль: руки оркестратора (general, контракт 15). Закрываю замечания пере-ревью round 2: **M-1** (major), **M-2** (major), **m-3** (minor). Изменён один файл — `www/index.html`. Браузер не запускался (гейты оркестратора). Правки строго в скоупе: `attachNoteHandlers`, `openBranchMenu`, документный capture-обработчик `click`.

## 1. Что и где изменено

Все правки — в `www/index.html` (7 локальных правок в `attachNoteHandlers`, `openBranchMenu` и документном capture-обработчике).

| # | Место | Было | Стало |
|---|---|---|---|
| 1 | `attachNoteHandlers` → `touchmove` (`:861-866`) | `if (e.touches.length !== 1) return;` | `if (e.touches.length !== 1) { clearTouchTimer(); multi = true; return; }` — второй палец ловится по числу касаний, а не по попаданию в элемент |
| 2 | `attachNoteHandlers` → `touchend` (`:880-895`) | сначала `if (multi) { if (touches.length>0) return; multi=false; …; return; }` | `clearTouchTimer(); if (multi \|\| e.touches.length > 0) { сброс swipe-визуала; if (e.touches.length === 0) { multi = false; resetTouch(); } return; }` — ни toggle, ни меню |
| 3 | `attachNoteHandlers` → `mouseup` (`:937-951`) | `resolveMouseAction({… longPressed: mouseLong })`, затем сброс | `const wasLong = mouseLong;` → `resolveMouseAction(… longPressed: wasLong)`; `if (wasLong) suppressMenuClickUntil = Date.now() + 150;` — отпускание после long-press продлевает подавление (M-1) |
| 4 | module-level, рядом с `openBranchMenu` (`:968-972`) | `let menuOpenedAt = 0;` | `let suppressMenuClickUntil = 0;` + комментарий о привязке к жесту |
| 5 | `openBranchMenu` (`:990-991`) | `menu.classList.add('visible');` | сразу после: `suppressMenuClickUntil = Date.now() + 150;` — гасит синтетический click открывающего жеста |
| 6 | `openBranchMenu` (`:997-998`) | `menu.style.top = top + 'px'; menuOpenedAt = Date.now();` | строка `menuOpenedAt = Date.now();` удалена |
| 7 | документный capture-обработчик (`:1065-1074`) | `if (Date.now() - menuOpenedAt < 400) { e.stopPropagation(); e.preventDefault(); return; }` | `if (Date.now() < suppressMenuClickUntil) { e.stopPropagation(); e.preventDefault(); return; }`, далее `if (!menu.contains(e.target)) menu.classList.remove('visible');` |

`gestures.js`, `test/`, `sw.js`, docs и план не изменялись. `DB`, `Audit` (только существующие вызовы), `Monitor`, `Corrections`, `WordLearningService`, `addNote`, `importAll`, `exportAll`, `resetToDefault`, `filterDeletedToday`, `renderDeleted`, `placeMenu` не тронуты.

Отличие от буквы контракта (осознанное, в пользу корректности): в `touchend` `multi` сбрасывается только при `e.touches.length === 0`, а не безусловно. Безусловный сброс потерял бы состояние на промежуточном `touchend` (первый палец ушёл, второй ещё на экране) и вернул бы n-1 (два пальца на одной заметке → toggle на последнем отпускании). Поведение «ни toggle, ни меню» сохранено полностью.

## 2. Разбор сценариев: почему теперь работает

Обозначения: `LONG_PRESS_MS = 300` (`www/js/constants.js:22`), окно подавления `S = 150 мс`.

### M-1. ЛКМ-long-press любой длительности — меню остаётся

`mousedown` в t0 → таймер 300 мс → `openBranchMenu`: `suppress = 300+150 = 450`. Отпускание в t=hold:
- `mouseup` считает `wasLong = true` (таймер уже сработал) и ставит `suppress = hold + 150`.
- Браузер сразу шлёт `click` с target = заметка, т.е. в момент ≈ `hold < hold+150` → документный capture-обработчик гасит его (`stopPropagation` + `preventDefault`) → меню не закрывается.
- Порог «≈700 мс» исчез: подавление отсчитывается от **отпускания**, а не от открытия. Для 900 и 1500 мс поведение то же, что для 350/650 мс.

Отпускание без long-press (`wasLong=false`, тап короче 300 мс): подавление не ставится, `click` обрабатывается как раньше → `toggleNote`.

Перетаскивание мышью: `mousemove` снимает таймер, `mouseLong=false`, `mouseup` → `action='none'`, подавление не ставится.

### M-2. Тап по пункту меню через 150+ мс — срабатывает

Тач-путь: `touchend` вызывает `preventDefault()` первой строкой, поэтому compatibility-mouse и синтетический `click` после касания не порождаются вовсе; `suppress` в тач-ветке не выставляется (мышиный `mouseup` отсекается `isCompatMouse`). Значит на телефоне тап по пункту не может быть проглочен «слепым окном» — окна больше нет.
- long-press 450 мс: меню открылось на 300 мс (`suppress` до 450 мс), отпускание в 450 → `resolveTouchAction(longPressed)` = `'menu'`, toggle нет.
- осознанный тап по «Удалить» в 830 мс: `Date.now() >= suppress` → capture-guard пропускает, `menu.contains(target)` истинно → ветка закрытия не срабатывает → `item.onclick` → `menuDelete` + `deleteNote`.
- ПКМ: `contextmenu` → `openBranchMenu` → `suppress = +150`; синтетического click у правой кнопки нет, окно истекает безвредно. Клик по пункту через 200+ мс проходит.

Остаётся единственное намеренно подавляемое окно — **150 мс от открытия меню** (это ровно тот синтетический `click`, который идёт сразу после `contextmenu`/тапа). Человеческий тап по пункту за 150 мс после появления меню физически возможен только если палец уже лежал на пункте в момент открытия — тогда подавление как раз и нужно (иначе случайное удаление, см. A-1).

### m-3. Второй палец вне заметки

Сценарий из ре-ревью: палец 1 на заметке (таймер 300 мс вооружён), палец 2 в header. Когда приходит `touchmove` на заметку (ретаргет первого касания) с `e.touches.length === 2`:
- `clearTouchTimer()` → таймер long-press снят → меню не открывается;
- `multi = true` → на `touchend` ветка `multi` возвращает без toggle. Даже если `touchend` приходит раньше `touchmove` (быстрый тап 120 мс), проверка `e.touches.length > 0` (палец 2 ещё на экране) даёт тот же исход: таймер снят, toggle нет, `COMPLETE` нет.

Порядок отпусканий:
- палец 1 первым: `touchend` с `touches.length === 1` → ветка `multi`/`touches>0` → return, `multi` остаётся `true`, финальный `touchstart` следующего жеста сбросит его (`:852`);
- палец 2 первым: его `touchend` уходит в header (обработчика нет), затем `touchend` пальца 1 с `touches.length === 0` — если до этого был хоть один `touchmove` с двумя касаниями, `multi === true` → return. Если `touchmove` не было вообще (идеально неподвижные пальцы), остаётся гонка — см. §5.

`touchcancel` уже сбрасывает `multi = false` (`:904`); `touchstart` с одним касанием — тоже (`:852`). Застрявшего `multi` нет.

## 3. Проверки

| # | Команда/проверка | Ожидание | Факт | PASS |
|---|---|---|---|---|
| 1 | `npm test` | `# fail 0`, 242/242 | `# tests 242`, `# pass 242`, `# fail 0` | PASS |
| 2 | `node --test test/gestures.test.js` | 25/25 | `# tests 25`, `# pass 25`, `# fail 0` | PASS |
| 3 | `node --check www/js/gestures.js` | exit 0 | `LASTEXITCODE=0` | PASS |
| 4 | inline по маркеру `<script type="module">…</script>` → `C:\Temp\opencode\inline-check-1.mjs`, `node --check` | exit 0 | `extracted 1: 72276 chars`, `LASTEXITCODE=0` | PASS |
| 5 | `menuOpenedAt` в репозитории | 0 вхождений | 0 (grep по всему проекту) | PASS |
| 6 | `suppressMenuClickUntil` | в `openBranchMenu`, `mouseup` (при `mouseLong`), документном обработчике | `:991` (open), `:947` (`if (wasLong)`), `:1072` (capture), объявление `:972` | PASS |
| 7 | `< 400` в guard | нет | строки с `400` в файле: CSS `z-index: 400` (`:122`) и `86400000` (`:667`) — guard чист | PASS |
| 8 | `touchmove`/`touchend` проверяют `touches.length`/`multi` | да | `:865` (`!== 1` → clear+multi), `:888` (`multi \|\| touches.length > 0`) | PASS |
| 9 | `www/index.html` SHA-256 | — | `8268dc14605ad62d41039792b5936de8ad4b3aa768662f3afd274a94bdcb464b` | — |
| 10 | `www/js/gestures.js` SHA-256 (не менялся) | `5fe8caa8…` | `5fe8caa82b59544014e7a98554ce8c9bbe749bd5da7eb824b34f4ef51a63c1fe` | — |

Новых тестов не добавлял: решатели `gestures.js` не менялись, а поведение завязано на DOM-события и время — юнит-тестом без фейковых таймеров/эмуляции оно не проверяется, а гейты (DOM + real-touch) запускает оркестратор.

## 4. НАХОДКИ (09)

- **F-1 (major, закрыта кодом).** M-1: подавление клика-хвоста больше не привязано к 400-мс окну от открытия; `mouseup` после long-press ставит `suppressMenuClickUntil = now+150` независимо от длительности удержания → `click` не закрывает меню. Требует подтверждения real-mouse пробой на 900/1500 мс (гейт оркестратора).
- **F-2 (major, закрыта кодом).** M-2: скользящего окна 400 мс нет; тап по пункту проходит с 150 мс после открытия. На тач-пути синтетический click и так срезается `preventDefault()` в `touchend`. Требует шага real-touch «long-press 450 → тап Удалить → `deletedAt != null`».
- **F-3 (minor, закрыта кодом).** m-3: второй палец вне заметки ловится по `e.touches.length` в `touchmove`/`touchend`; меню не открывается, `COMPLETE` не ставится. Заявление fix2 §5 F-7 приведено в соответствие с кодом.
- **F-4 (наблюдение, вне скоупа).** Семантика активации пункта остаётся `click`-based; предложение ре-ревью «активация по новому `pointerdown`» не реализовано — это уже `TD-DEV-19`, а не дефект текущего поведения.
- **F-5 (наблюдение, вне скоупа).** Риск «меню накрывает точку открытия» при `vh ≲ 662` остаётся геометрическим (`placeMenu` не трогал). С текущим подавлением клик-хвоста отпускание на пункте в этой полосе гасится, данные не меняются — но это UX-компромисс, а не исправление геометрии.
- **F-6 (наблюдение).** `TouchList.length` в `touchmove` при мультитаче не различает «палец на заметке + вне» от «два на заметке» — оба отменяют жест, что и требуется.
- **F-7 (процесс).** Браузер не запускался по контракту; все выводы по M-1/M-2/m-3 — из кода и порядка доставки событий Chrome (touch → compat mouse → click), не из прогона.
- **F-8 (процесс).** `m-4` (геометрия шага DOM-гейта `long-press-bottom-edge`) и `nit-1` (расхождения в цифрах отчётов) в этот фикс не входят — остаются на `TD-DEV-20` / оркестратора.
- **F-9 (nit).** Дубль `clearTouchTimer()`/`e.preventDefault()` внутри мультитач-ветки `touchend` убран — вызовы уже есть в начале обработчика.

## 5. Неопределённости

1. **m-3, идеально неподвижные пальцы.** Если второй палец лёг вне заметки и **ни одного** `touchmove` с двумя касаниями не было, а снят он был первым, `touchend` пальца 1 придёт с `touches.length === 0` и `multi === false` → короткий тап (<300 мс) теоретически даст `toggle`. На практике Chrome генерирует `touchmove` при микро-дрожании и при добавлении касания (ре-ревью прямо фиксирует ретаргет `touchmove`/`touchend` на заметку), а длинное удержание в этом случае снимается таймером через `touchmove`. Полное закрытие потребовало бы `touchstart`-слушателя на `document` (вне контракта).
2. **Порог подавления 150 мс.** Для мыши это окно после отпускания; для тача — после открытия. Значение из контракта не подбиралось экспериментально; если real-mouse гейт увидит закрытие меню на машинах с задержкой доставки `click` > 150 мс, окно придётся увеличить (риск — «проглатывание» очень быстрого клика по пункту).
3. **Двойное открытие меню** (long-press по заметке при уже открытом меню другой заметки) обновляет `suppress` — это ожидаемо: каждый показ меню гасит свой клик-хвост.
4. **Проверка только статикой и юнит-тестами.** Поведение «меню остаётся после отпускания на 900/1500 мс», «тап Удалить сразу после long-press», «двухпальцевый тап с пальцем вне заметки» должны быть подтверждены гейтами `touch-gate`/DOM-гейтом оркестратора (в текущих артефактах шагов на 900/1500 мс и на «long-press → пункт» ещё нет).

FIXED3 M2-UX-001: 1 файл. Отчёт: .runs/M2/reports/UX-001-fix3.md. npm test: fail 0.
