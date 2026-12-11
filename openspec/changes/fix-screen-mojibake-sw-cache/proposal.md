# Proposal: fix-screen-mojibake-sw-cache

## What
Чек-лист P1-P5 из входного анализа. Реальный локус подтверждён чтением кода (explore-бриф):

- P1: кракозябры — байты литералов на диске, не транспорт и не localStorage/IDB-данные. `www/index.html` содержит ~13 повреждённых строк body-разметки (dateTitle 311, монитор-кнопка 314 с `рџ“Љ`, girl-блок 333-337, вкладки монитора 349-358) и 2 CSS-комментария; `www/js/app.js` — остаточные литералы (share-title 2018, комментарии 2915/2921, seed-массив 2872: только что засеянные строки попадают в DB уже битыми, потому что `REPAIRED_MARK_KEY` ставится на строке 2839 до посева на 2870). `repairLegacyMojibake` не чинит класс символов вне карты А-я/Ё/ё/ASCII (эмодзи и типографика: `рџ“Љ` → `📊` не работает, функция возвращает строку без изменений) и применяется только к `n.text` из IDB — статическая разметка index.html не ремонтируется никогда. Гейт `test/mojibake-pins.test.js` зелёный (658/0) и слеп к index.html и к round-trip свойству.
- P2: `www/sw.js:4` `CACHE = 'livenotepad-v5'` не связан с версией приложения (`package.json` 0.5.1 / `<title>` / `APP_VERSION` = `v0.51`); `pwa.test.js:76` принимает любой `v\d+`, поэтому застывшая версия проходит тест и отдаёт старым клиентам старый app shell. `skipWaiting`/`clients.claim`/`updateViaCache:'none'` уже есть; периодического `registration.update()` нет.
- P3: закрыто существующим `pwa.test.js:88-108` (`stopwords.js` присутствует в `sw.js:12`). Служебные скрытые каталоги в web-root (`www/js/.megamemory`, `www/js/.opencode`) — отдельная гигиена, не этот change.
- P4: закрыто существующим `pwa.test.js:32-72` (поля, иконки, PNG-размеры). Не этот change.
- P5: `detectPlatform`/`applyPlatformClass` уже соответствуют спецификации и покрыты `platform.test.js` (все ветки). Не хватает только консольного лога платформы при буте.

## What is reused
`.platform/contract.yml` отсутствует — контракт reuse не объявлен. Переиспользуются существующие гейты как есть: `test/pwa.test.js` (свежесть кэша добавляется аддитивно в тот же файл), `test/mojibake-pins.test.js` (round-trip пин и построчный пин index.html добавляются аддитивно), `test/platform.test.js` (не меняется), `www/js/platform.js` (не меняется, только вызов лога из app.js). Переводные карты и манифест 5 legacy-строк из `openspec/changes/fix-app-encoding` (в полёте) не дублируются; строки index.html принадлежат `fix-retaining-screen-mojibake`/`fix-encoding-enter` — их байтовый ремонт выполняется в этом change как недостающее звено (пины без ремонта не чинят экран), scope не пересекается с app.js-литералами из fix-app-encoding T2.

## Out of scope
APK-сборка (Gradle сломан на этой машине), автоинкремент версии «при сборке» (build-шага для web нет; вместо этого связывание с `APP_VERSION` + пин), чистка `www/js/.megamemory`/`.opencode` и `../../.opencode/.tmp` (отдельный issue), изменение трёх версионных мест (версия не меняется).

## Risks
- У установленных клиентов `livenotepad.repairSeen` уже `'1'` — runtime-проход IDB не перезапустится; байтовый ремонт файлов (1.2) + смена имени кэша (1.3) — единственный путь доставки чистых строк старым клиентам. 1.2 зависит от 1.3: новая версия кэша заставляет установленный SW переустановиться и взять свежие байты index.html.
- check-diff (`node .opencode/scripts/check-diff.mjs`) должен выйти 0: ноль новых комментариев, один регрессионный тест на фикс, существующие тесты не ослабляются.
- Один коммит на задачу из tasks.md; Conventional Commits со scope; без `--no-verify`, без force-push main, без прямого коммита в main.