# Specs: fix-encoding-enter

Поведенческие спецификации (Given/When/Then) для двух багов. Это контракт, не реализация;
корректность подтверждается grep/`node --check`/pwa.test.js и ручной проверкой Enter
(в Node DOM-событие честно не тестируется — в verification-plan, не юнит-тестом).

## S1 (task 1) — Mojibake заголовка и остальных строк равен нулю
Given `www/index.html` объявляет `<meta charset="UTF-8">` и на диске часть кириллических строк
в `index.html`/`app.js` — двойное кодирование (байты UTF-8 прочитаны как CP1251).
When задача 1 завершена (per-run реверс, чистые прогоны нетронуты).
Then:
- `#dateTitle` в `index.html:311` и `app.js:901` содержит «Сегодня», не «РЎРµРіРѕРґРЅСЏ»;
- grep по mojibake-отпечаткам (`РЎРµРіРѕРґРЅСЏ`, `Р–РёРІРѕР№`, `С‚РµРєСЃС‚ РёР·РјРµРЅС‘РЅ`,
  `РЎРµСЂРІРёСЃРЅС‹Р№`, `РІРєР»`/`РІС‹РєР»`) по `www/index.html` и `www/js/app.js` = 0 совпадений;
- чистые прогоны не изменены (footer index.html «Живой блокнот · v0.51» остаётся идентичен);
- `node --check www/js/app.js` exit 0 (валидный parse, UTF-8 без BOM-проблем);
- `pwa.test.js` не прибавляет новых падений (до правки прочитать утверждения про index.html;
  существующие 4 fail «index.html content drift» вне scope — не чинить здесь).

## S2 (task 2) — Enter добавляет заметку, Shift+Enter — перевод строки
Given фокус в `#draft`-textarea на ПК, draft не пуст.
When нажат Enter без shift.
Then: default newline подавлен (textarea не растёт на строку), `addNote(draft.value.trim())`
выполнен, draft очищен, заметка появилась в списке; поведение веток/чекбокса по тексту не
меняется, `escapeHtml` в рендере не тронут.
Given фокус в `#draft`.
When нажат Shift+Enter.
Then: в textarea вставляется перевод строки (символ новой строки), заметка НЕ добавляется.

## S3 (task 2) — Установленные клиенты получают фикс (SW-кэш)
Given установленная PWA со старым кэшем `livenotepad-v4`.
When service worker активируется после ship'а change.
Then: активен кэш `livenotepad-v5` (bump в `www/sw.js`), старый `livenotepad-v4` удалён в
activate-цикле (существующий код `keys.filter(startsWith(CACHE_PREFIX) && key !== CACHE)`),
`index.html`+`app.js` отдаются из нового кэша. Guardrail: бамп версии кэша присутствует в diff
(«не ship без бампа» — существующая проверка `pwa.test.js` смотрит форму кэша и ASSETS).

## Gate (не меняется)
`node --test test/*.test.js`: общий счёт не ниже текущего (по выводу node --test, не из памяти),
ML-гейт из notes ml-robustness (610 pass) обязан остаться — новые тесты не добавляются в ML-контур
этим change, существующие не удаляются и не ослабляются. `node .opencode/scripts/check-diff.mjs`
по touched-файлам и по всему diff — каждый вывод exit 0; находки в файлах задачи переоткрывают
задачу в следующей волне (не чинить в lead).