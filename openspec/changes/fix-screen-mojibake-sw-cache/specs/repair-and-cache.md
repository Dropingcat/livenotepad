# Specs: fix-screen-mojibake-sw-cache

## S1. repairLegacyMojibake чинит out-of-map класс (P1)

Given повреждённая строка, содержащая символы вне текущей карты (кириллица U+0400-U+04FF за пределами А-я/Ё/ё, win1251-байты 0x80-0x9F: кавычки/типографика/эмодзи — например `рџ“Љ`).
When вызывается `repairLegacyMojibake(text)` (idempotent, exported).
Then результат — чистая строка `📊`; повторный вызов не меняет результат; чистая строка `купить молока` и пустая строка возвращаются без изменений.

## S2. Статическая разметка и литералы чинятся байтами, seed не повреждается (P1)

Given файл `www/index.html` с ~13 повреждёнными body-строками и 2 комментариями и `www/js/app.js` с остаточными литералами (2018 share-title, комментарии 2915/2921, seed-массив 2872).
When change применён (правка файла расширенной функцией из S1, затем прогона).
Then каждая строка `www/index.html` и `www/js/app.js` удовлетворяет предикату «repairLegacyMojibake(line) === line» (построчный пин обоих файлов в `test/mojibake-pins.test.js`, аддитивно); fresh-установка (пустая IDB) не засевает битые строки: seed-литералы чистые в исходнике; `REPAIRED_MARK_KEY` ставится после посева, не до.

## S3. Имя кэша SW связано с версией приложения и проверяется на свежесть (P2)

Given `package.json` version `0.5.1` (<title> и `APP_VERSION` = `v0.51`, display-форма без последней точки).
When `www/sw.js` загружается.
Then `CACHE` равен `livenotepad-v0.51` (display-form версии), а не застывшее `v5`; `test/pwa.test.js` пинит равенство (пин аддитивен, `v\d+` форма заменяется строгим равенством display-form). Установленный клиент при деплое получает нового SW (новое имя кэша) и свежие байты index.html.

## S4. Периодическая проверка обновления SW (P2)

Given зарегистрированный SW (`updateViaCache:'none'`, уже есть в `app.js:2924`).
When приложение работает дольше одной загрузки.
Then вызывается `registration.update()` (интервал по решению применяющего, минимум при фокусе страницы); поведение не ломает gate 658/0.

## S5. Лог платформы при буте (P5)

Given `applyPlatformClass()` вызван из init (app.js:2710).
Then в консоль пишется строка `[INIT] Platform: <platform>` (web-mobile / web-desktop / apk); gate 658/0 зелёный; в `www/js/platform.js` изменений нет (лог живёт в app.js).

## Доказательство готовности (общий gate)
- `node --test`: `# fail 0`, `# cancelled 0`, `# skipped 0`; счётчики из свежего вывода, не из памяти.
- `node .opencode/scripts/check-diff.mjs` exit 0 для диффа change.
- Scope diff: только `www/index.html`, `www/js/app.js`, `www/sw.js`, `test/mojibake-pins.test.js`, `test/pwa.test.js` (+ openspec-файлы change). Без коммита/пуша — слово пользователя.