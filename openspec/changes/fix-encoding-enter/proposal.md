# Proposal: fix-encoding-enter

Исправить два видимых бага «Живого блокнота»: (1) mojibake-кодировку заголовка при запуске
(«Сегодня» рендерится как «РЎРµРіРѕРґРЅСЏ»), (2) Enter в поле новой заметки на ПК вставляет
новую строку вместо добавления заметки. Не новый функционал — два точечных фикса с
регресс-проверкой.

## Что не так (read-only диагноз, до правок не менялось)

- `www/index.html` объявляет `<meta charset="UTF-8">` (строка 4) — декларация верна. Проблема в
  содержимом: байты UTF-8 кириллицы были прочитаны как CP1251 и перезаписаны как UTF-8
  (двойное кодирование). На диске файл — валидный UTF-8, но часть строк буквально содержит
  mojibake-прогоны: `#dateTitle` «РЎРµРіРѕРґРЅСЏ» (строка 311), title/aria monitor+settings
  (314, 349), placeholder `#draft` (319), girl-блок (333–337). В том же файле чистые прогоны
  сосуществуют (footer «Живой блокнот · v0.51», строка 329, корректен) — значит файл-микс,
  полный файловый реверс двойного кодирования недопустим (чистый footer даст невалидный UTF-8).
- `www/js/app.js` — mojibake массово и валидно как UTF-8 (браузер парсит, скрипт работает):
  строка 901 `textContent = 'РЎРµРіРѕРґРЅСЏ'`, toast «С‚РµРєСЃС‚ РёР·РјРµРЅС‘РЅ» (1411/1486),
  PHRASES (1434), футер (1503–1507/2486/2488), монитор (1662/1726/…), share (1984),
  настройки (2455–2488). Другие файлы (due-parser.js и т.д.) чистые.
- Enter: обработчик `draft.addEventListener('keydown')` в app.js:1472 корректный
  (`e.key === 'Enter' && !e.shiftKey → preventDefault + addNote`). Раз на ПК вставляется
  строка — слушатель не на живом узле. Две вероятные причины (зафиксировать на build-проходе):
  (а) `#draft` пересоздаётся после навешивания слушателя (render/sheet-switch) → слушатель на
  осиротевшем узле; (б) установленная PWA отдаёт старый JS из SW-кэша `livenotepad-v4`
  (guardrail «не ship без бампа версии кэша» — это уже drift'ило). Фикс покрывает оба:
  делегировать `keydown` для `#draft` на уровень `document`/`#app` (выживает при пересоздании
  textarea), `shift+Enter` остаётся переводом строки, бамп `CACHE v4 → v5` в `www/sw.js`.

## Что чинится и что НЕ чинится

- Чинится: вся mojibake-кириллица в `www/index.html` и `www/js/app.js` (не только заголовок —
  иначе toast/подсказки/подписи монитора продолжают ломаться). Чистые прогоны в этих файлах и
  чистые файлы не трогаются. Реверс строго per-run: `encode(CP1251, decode(UTF-8, mojibake))`,
  применяется только там, где прогон действительно битый; валидные прогоны остаются как есть.
- НЕ чинится (follow-up, отдельный change): `audit.js DEFAULT_APP_VERSION='v0.4'` против
  `APP_VERSION='v0.51'` (app.js:45) — предсуществующий drift трёх мест версии (package.json /
  `<title>` / APP_VERSION), вне scope. `ml-robustness` — отдельный незархивированный change,
  не трогаем. Inline-модуль `index.html` не разрастается (TD-DEV-2) — логика Enter уходит в
  `www/js/app.js`, не в inline `<script>`. IndexedDB-схема, зависимости, поведение веток /
  чекбокса по тексту не меняются (domain rules: не учить чекбокс, не менять ветку по тексту).

## Tasks
1. [ ] Fix mojibake в www/index.html + www/js/app.js (per-run реверс двойного кодирования; чистые прогоны не трогать; grep-верификация =0 токенов, node --check, pwa.test.js без новых падений) — frontend-engineer.build — depends_on: [] — touches: www/index.html, www/js/app.js
2. [ ] Enter добавляет заметку на ПК (делегирование keydown #draft на document/#app; shift+Enter = перевод строки; бамп SW-кэша livenotepad-v4 → v5; ручная проверка через scripts/serve.js) — frontend-engineer.build — depends_on: [1] — touches: www/js/app.js, www/sw.js
   (depends_on [1]: обе задачи трогают www/js/app.js — не файл-непересекающиеся, в волне идут одним worker'ом последовательно, не параллельно.)

## Out of scope
- Не новый алгоритм/функционал; не рефакторинг ввода; escapeHtml (единственный XSS-барьер) не трогается.
- Не правится `audit.js` версия v0.4 (drift трёх мест версии — отдельный change).
- APK / extension-host / inline `<script>` growth — не для этого change.

## Total
2 задачи; обе — `frontend-engineer.build` (специалист создан `pc-make-engineer`:
`.opencode/agents/frontend-engineer.md` base + tier-варианты `frontend-engineer.{build,fast,plan}.md`
сгенерированы `scripts/sync-agents.mjs`, запись добавлена в `harness-models.json`; в apply step 2
worker резолвится). Выделенного специалиста под content-repair в каталоге нет — задача 1 закрывается
тем же `frontend-engineer` (scope www/, vanilla-JS PWA покрывает ремонт контента); заменил
`fullstack-engineer.build` (у него в этом harness нет tier-варианта — не резолвится, остановил бы
apply step 2). 0 аннотаций `build`/`plan` (первичные пользователя).