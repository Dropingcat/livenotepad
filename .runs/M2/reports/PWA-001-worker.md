# M6-PWA-001 — установка на Android как PWA

Карта: `M6-PWA-001` — ранний срез M6: install с HTTPS-страницы, standalone-окно, офлайн-перезапуск, данные в IndexedDB без изменений.
Дата: 2026-11-24. Роль: `general` (руки оркестратора, контракт 15). Правки точечные: новые `www/manifest.webmanifest`, `www/sw.js`, `test/pwa.test.js`; в `www/index.html` — только 3 link в `<head>` и регистрация SW в конце модуля (12 добавленных строк, 0 удалённых). `Monitor`, `renderNote`, `renderTab`, `WordLearningService`, `resetToDefault`, `clearAll`, `importAll`, `planImport`, `mergeAll`, `Audit` не тронуты; `Audit.error` вызывается только из новой регистрации SW. `www/js/*`, другие тесты, план, TD, чужие отчёты не менялись. Коммитов нет. Браузерный гейт не запускался (зона оркестратора).

## 1. Что сделано

### `www/manifest.webmanifest:1-20` — новый манифест
- `id/start_url/scope` = `"./"`, `name` «Живой блокнот», `short_name` «Блокнот», `description`, `lang: "ru"` (`:2-7`).
- `display: "standalone"`, `orientation: "portrait"`, `background_color: "#fafaf7"`, `theme_color: "#5a5a55"` (`:10-13`).
- `icons` (`:14-18`): `icon-192.png` `192x192` `any`, `icon-512.png` `512x512` `any`, `maskable-512.png` `512x512` `maskable`; все `src` относительные (`./icons/...`).

### `www/sw.js:1-81` — новый service worker
- `const CACHE = 'livenotepad-v1';` (`:3`).
- `ASSETS` (`:5-28`) — только относительные пути: `'./'`, `'./index.html'`, `'./manifest.webmanifest'`, все 15 `./js/*.js` (constants, time, stopwords, distance, stemmer, classifier, due-parser, due-state, live-sheet, branches, note-edit, dedup, import, idb, audit), 4 иконки включая `apple-touch-icon.png`. Абсолютных `'/...'` и внешних URL нет.
- `install` (`:30-36`): `caches.open(CACHE).then(c => c.addAll(ASSETS)).then(() => self.skipWaiting())`.
- `activate` (`:38-46`): удаляет все кэши, кроме `CACHE`, затем `self.clients.claim()`.
- `fetch` (`:48-81`): только `GET` (`:50`) и same-origin (`:52-58`); навигация определяется по `request.mode === 'navigate'` (`:60`); network-first (`:62-63`); успешный ответ `clone()` кладётся в кэш, навигация — под ключом `'./index.html'` (`:66-72`); при сетевой ошибке — `caches.match('./index.html')` для навигации и `caches.match(request)` для остального (`:75-79`).

### `www/index.html:9-11` — `<head>`
```html
<link rel="manifest" href="./manifest.webmanifest">
<link rel="apple-touch-icon" href="./icons/apple-touch-icon.png">
<link rel="icon" type="image/png" sizes="192x192" href="./icons/icon-192.png">
```

### `www/index.html:1674-1681` — регистрация SW в конце модуля
- После `await`-инициализации и после определения `Audit` (line 307) — TDZ исключён.
- `navigator.serviceWorker.register('./sw.js', { updateViaCache: 'none' })`; ошибка уходит в `Audit.error('pwa', err, { action: 'registerSW' })`, сам вызов обёрнут в `try/catch`.
- Если документ уже загружен — регистрация сразу, иначе на `load` с `{ once: true }`.

### `test/pwa.test.js:1-127` — 7 тестов (node:test + fs)
1. `:31` — обязательные поля манифеста (`name/short_name/id/start_url/scope/display/orientation/lang/background_color/theme_color`).
2. `:44` — иконки 192 any, 512 any, 512 maskable; `type: image/png`, `src` относительный.
3. `:60` — PNG-размеры из IHDR (bytes 16/20, big-endian) сверены с `sizes` для всех иконок манифеста + `apple-touch-icon.png` = 180×180; проверена PNG-сигнатура.
4. `:73` — `CACHE`, `install/activate/fetch`, `cache.addAll(ASSETS)`, `skipWaiting`, `clients.claim`, удаление старых кэшей.
5. `:84` — `ASSETS` содержит `./`, `./index.html`, `./manifest.webmanifest`, **все** `www/js/*.js` через `fs.readdirSync`, все 4 иконки; нет путей, начинающихся с `/`, и внешних URL.
6. `:106` — network-first: фильтр `GET`, `request.mode === 'navigate'`, fallback `./index.html`, fallback `caches.match(request)`, `response.clone()`, проверка same-origin.
7. `:115` — в `<head>` есть `rel="manifest"`, `apple-touch-icon`, `rel="icon"` 192; в модуле `serviceWorker.register('./sw.js'` и `updateViaCache: 'none'`; регистрация идёт после `const Audit`.

### `.runs\M2\before\PWA-001\index.html` — артефакт отката
- Байт-в-байт копия `www/index.html` из `HEAD` (84 211 байт, совпадает с `git cat-file -s`), т.е. состояние до правок этой карты. Новые файлы откатываются удалением.

## 2. Проверки

| # | Проверка / команда | Ожидание | Факт | PASS/FAIL |
|---|---|---|---|---|
| 1 | `npm test` | `# fail 0` | `# tests 217`, `# pass 217`, `# fail 0`, `# cancelled 0`, `# skipped 0`, `# todo 0` | PASS |
| 2 | `node --test test/pwa.test.js` (в составе npm test) | 7 тестов, fail 0 | 7 новых тестов прошли (210 → 217) | PASS |
| 3 | `node --check www/sw.js` | exit 0 | exit 0 | PASS |
| 4 | Inline-модуль по маркерам `<script type="module">…</script>` → `C:\Temp\opencode\pwa-inline-check.mjs`, `node --check` | exit 0 | извлечено 66 585 символов, exit 0 | PASS |
| 5 | `git diff -U2 www/index.html` | только PWA-правки | 1 файл, +12 строк, 0 удалений, 2 хунка (head, конец модуля) | PASS |
| 6 | PNG IHDR иконок | 192/512/512/180 | 192×192, 512×512, 512×512, 180×180 | PASS |
| 7 | Браузерный гейт: SW `ready`, offline reload, IndexedDB на месте, `consoleErrors` пустые | не проверялся — гейт оркестратора | не запускался | N/A |

## 3. НАХОДКИ (09)

- **L3-1 (наблюдение, вне файлов карты).** `scripts/serve.js:9-17` не знает `.webmanifest` и отдаёт его как `application/octet-stream`. Для Chrome installability манифест должен приходить как `application/manifest+json` (или `application/json`); на GitHub Pages тип корректный, поэтому основной сценарий из `docs/PWA.md §2` не затронут. Локальный LAN-вариант может не показать «Установить приложение» (SW и офлайн при этом работают). Файл не входит в список карты — не менял; правка на одну строку (`'.webmanifest': 'application/manifest+json; charset=utf-8'`).
- **L3-2 (осознанное решение).** `cache.addAll(ASSETS)` в `install` атомарен: 404 любого ассета валит установку SW целиком. Поэтому в `ASSETS` нет необязательных файлов (`README`, `docs`), только реально существующие 22 записи; тест №5 сверяет список с фактическим содержимым `www/js` через `readdirSync`, так что новый модуль в `www/js` без записи в `ASSETS` уронит `npm test` (нужно осознанно обновлять SW).
- **L3-3 (наблюдение).** Network-first по контракту карты означает: при онлайне SW всегда ходит в сеть, кэш — только fallback. Плата — задержка первого байта на медленной сети; выигрыш — обновления Pages подхватываются без смены версии кэша (смена `CACHE` нужна только при изменении состава `ASSETS`).
- **L3-4 (наблюдение).** Навигационный fallback опирается на то, что `./index.html` в `caches.match` резолвится относительно scope SW (`/livenotepad/` на Pages). Это выполнено, пока `sw.js` лежит в корне `www/`; перенос SW в подкаталог изменит базу резолва и сломает офлайн-старт.
- **L3-5 (наблюдение, граница тестов).** Тесты проверяют текст/структуру SW (наличие обработчиков, ключей, путей), а не его исполнение: `node:test` без `serviceWorker`-шимов. Реальное поведение (install/activate/fetch, offline reload) — только браузерный гейт оркестратора; это осознанно, карта требует именно статических инвариантов.

## 4. Неопределённости

- Содержимое `application/manifest+json` на GitHub Pages не проверялось (нет доступа к деплою из этой сессии); вывод основан на типовой конфигурации Pages/Jekyll.
- `orientation: "portrait"` жёстко фиксирует портрет по спеке карты. На планшете/в landscape приложение останется в портрете — это требование карты, не дефект.
- Признак установки (`beforeinstallprompt`, `display-mode: standalone`) в коде не отслеживается и в UI не показывается — картой не требуется; проверка установки — вручную по `docs/PWA.md §2`.
- `apple-touch-icon.png` (180×180) включён в `ASSETS`, но не в `manifest.icons` — так и задумано: iOS берёт его из `<link rel="apple-touch-icon">`.
- Браузерный гейт (SW `ready`, offline reload, сохранность IndexedDB, `consoleErrors`, `stepCount/passCount/appHash`) не выполнялся — по контракту это зона оркестратора.
