# Ветки и локальный запуск

[Все руководства](README.md) · [Выпуск](RELEASE.md)

## Какую версию вы проверяете

| Источник | Состояние на 30 декабря 2026 года |
| --- | --- |
| [Основной сайт](https://dropingcat.github.io/livenotepad/) | Версия 0.69.2. Прежний адрес превью ведёт сюда же. |
| [Опубликованные файлы](https://github.com/Dropingcat/livenotepad/tree/df6ba9dd1cf9a3582af0a1404d00fefd5c82daba) | Готовая сборка. Входная страница содержит код и стили. |
| [main на момент проверки](https://github.com/Dropingcat/livenotepad/tree/b28719ac6be70a805f5dfaf5f73a47c5f6f90578) | `package.json` содержит 0.6.7, `APP_VERSION` — v0.67. В заголовке и подвале HTML осталось v0.66. |
| [PR #8](https://github.com/Dropingcat/livenotepad/pull/8) | Работа над 0.69. Содержимое ветки разработки может отличаться от опубликованной страницы. |
| Android | 0.69-preview.4 — тестовая сборка. Файл APK и установленный сайт используют разные хранилища. |
| [Расширение](https://github.com/Dropingcat/livenotepad/tree/extension) | Отдельная ветка и команды сборки. Совпадение версий с сайтом не предполагается. |

## Запуск из исходников

Из корня проекта в выбранной ветке с Node.js 22 и npm выполните команды по очереди.

```sh
npm ci
npm test
npm run dev
```

Откройте [localhost:8080](http://localhost:8080). Сервер отдаёт `www/`. Для проверки только документации подходит `node --test test/docs-consistency.test.js`. Если падают проверки версий, сравните `package.json`, `www/index.html`, `www/js/constants.js` и `www/sw.js`. Не отключайте проверки ради совпадения со скриншотом сайта.

## Копия сайта

Чтобы воспроизвести именно опубликованную 0.69.2 без переключения своей ветки, создайте отдельное рабочее дерево. Понадобятся Git и Python 3. Выберите свободный путь для каталога.

```sh
git fetch origin gh-pages
git worktree add --detach ../livenotepad-site df6ba9dd1cf9a3582af0a1404d00fefd5c82daba
python -m http.server 8081 --bind 127.0.0.1 --directory ../livenotepad-site
```

Откройте [локальную копию](http://127.0.0.1:8081/). Проверьте номер версии, **Вид → Настройки блокнота** и [переход из превью](http://127.0.0.1:8081/preview/). Остановите сервер с помощью **Ctrl+C**.

Браузер ведёт разные хранилища для сайта и локальной копии. Для проверок используйте вымышленные записи. Для телефона по Wi-Fi понадобится адрес компьютера в локальной сети. Для проверки установки и офлайна на телефоне используйте HTTPS-сайт.

## Android и расширение

Для **0.69-preview.4** используйте ветку [PR #8](https://github.com/Dropingcat/livenotepad/pull/8). Команда `node scripts/build-preview.mjs --android` готовит веб-ресурсы. [Проверка APK и сценарии обновления](https://github.com/Dropingcat/livenotepad/blob/feature/integrate-live-notepad-069/openspec/changes/integrate-live-notepad-069/android-preview-0694.md) описывают отдельную тестовую сборку. Идентификатор пакета — `com.livenotepad.app.preview`, номер сборки — 694. Сертификат совпадает с preview.2. Установка поверх старой версии на телефоне ещё не проверена.

Перед сборкой Android проверьте наличие конфигурации Capacitor, Android SDK и JDK для выбранной ветки. В проверенной ревизии `main` нет корневого файла `capacitor.config.*`. Один только чистый клон не воспроизводит тестовую сборку 0.69-preview.4.

В подготовленном окружении `npm run build:android` создаёт ресурсы и синхронизирует Capacitor. Сам APK собирает Gradle из каталога `android` командой `./gradlew assembleDebug` или `.\gradlew.bat assembleDebug` на Windows. Обычный путь результата — `android/app/build/outputs/apk/debug/app-debug.apk`. Перед обновлением проверьте идентификатор приложения, подпись и номер сборки.

Для расширения в отдельном рабочем дереве ветки `extension` доступны `npm run extension` для Firefox и `npm run extension:chrome` для Chrome.
