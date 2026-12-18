# deploy Specification

## Purpose

Как LiveNotepad выпускается: единственный источник версии, доставка UTF-8 на GitHub Pages, релизный гейт и ключ хранителя. Требования проверяются `test/version-sync.test.js`, `test/docs-consistency.test.js` и `scripts/release.mjs`.

## Requirements

### Requirement: Единственный источник версии
Версия приложения SHALL храниться в `package.json` и распространяться скриптом `scripts/sync-version.mjs` в `APP_VERSION` (`www/js/constants.js`), имя кеша service worker (`www/sw.js`) и `ASSETS`; ручных литералов версии в коде не остаётся.

#### Scenario: Бамп версии
- **WHEN** разработчик меняет `version` в `package.json` и запускает `node scripts/sync-version.mjs`
- **THEN** все производные места показывают новую версию, а `test/version-sync.test.js` зелёный

### Requirement: Сайт отдаётся в UTF-8 без BOM
GitHub Pages SHALL получать файлы из `www/` байт-в-байт (UTF-8, без UTF-16LE BOM и NUL), а `index.html`, `js/app.js` и `sw.js` — отвечать 200 с корректным `charset`.

#### Scenario: Проверка живого origin
- **WHEN** после релиза запрашивается `https://dropingcat.github.io/livenotepad/js/constants.js`
- **THEN** ответ содержит актуальную `APP_VERSION`, а в `index.html`/`app.js`/`sw.js` нет BOM UTF-16LE

### Requirement: Релизный гейт
Выпуск SHALL идти только через `scripts/release.mjs <change> --deploy`, который выполняет: sync-version → docgen (авто-инвентарь модулей) → приёмочные наборы тестов → `openspec validate` + `openspec doctor` → синхронизацию gh-pages с ключом хранителя → живой LLM-прогон.

#### Scenario: Красный гейт
- **WHEN** падают тесты, `validate` или `doctor`
- **THEN** деплой не выполняется, скрипт завершается с ненулевым кодом и печатает упавший шаг

### Requirement: Ключ хранителя не хранится в репозитории
Ключ LLM SHALL браться из окружения при локальном релизе и попадать на сайт только в закодированном виде (`www/js/guardian-key.js`, `GUARDIAN_KEY_B64`); при отсутствии ключа хранитель SHALL использовать шаблонные фразы.

#### Scenario: Ключ недоступен
- **WHEN** переменная окружения пуста и ключ-файл не собран
- **THEN** приложение работает на шаблонных фразах, сетевых запросов к LLM нет
