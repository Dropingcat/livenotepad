# Карточка B1-code-1 — перенос host-детекции EXT из core в platform.js (правка кода копии)

Источник: расхождение B1 №2 (кодовое, не документное): `www/js/control.js:35` содержит `host === 'extension' ? PLATFORMS.EXT : detectPlatform(env)` — запрещённую §1 host-ветку внутри core (host-различия только в platform.css/platform.js/entry). Проверено чтением (не из отчёта): `www/js/platform.js detectPlatform (строки 24-35)` НЕ различает EXT (PLATFORMS.EXT объявлен :8 «хост передаёт env.host = 'extension'», но detectPlatform host не читает: только capacitor→APK, matchMedia→WEB_MOBILE, иначе WEB_DESKTOP). Ветка EXT существует только в control.js:35. Правильный фикс по §1: EXT-детекция переезжает в platform.js (разрешённое место), control.js вызывает detectPlatform(env) без host-ветки. Поведение эквивалентно: host-проверка в detectPlatform — первой строкой (до capacitor), как в control.js:35 была первой; EXT-профили (input KEYBOARD :37, navigation EXTENSION_TAB :43-44, viewport EXTENSION_POPUP :55-56) не трогаются — они от platform, не от host-ветки.

Рабочий каталог: `E:/repo_code/projects/livenotepad`. Модель `cloudru/GigaChat/GigaChat-4-708B-A41`, роль `frontend-engineer` (проектная; dispatch закрыта Harness-слоем — не использовать). Правка — в копии (песочница), не в исходнике `C:\Users\Arhys\Desktop\приложение блокнот`.

## DoD (закрытый список, 6)

1. `www/js/platform.js:detectPlatform` (строки ~24-35): первой строкой тела (до capacitor-проверки) добавлено `if (env.host === 'extension') return PLATFORMS.EXT;` (host читается здесь — единственное разрешённое место для host-детекции). Порядок: host→capacitor→matchMedia→WEB_DESKTOP (поведенческая идентичность: раньше host-ветка control.js:35 была безусловной первой — теперь host в detectPlatform тоже первая; случай host==='extension' + capacitor даёт EXT в обоих вариантах — без изменения поведения).
2. `www/js/control.js:35` → `const platform = detectPlatform(env);` (host-ветка убрана из core). Строка 34 `const host = env.host;` удалена (grep: host в control.js используется только :34-35; :37/43/55 — platform, не host; после замены host не используется — не оставлять неиспользуемую переменную).
3. `node --check www/js/control.js` и `node --check www/js/platform.js` — exit 0 у обоих (синтаксис; это не запуск тестов).
4. Строки :37-63 control.js (input/navigation/lifecycle/viewport/contextAction от platform) не изменены; PLATFORMS.EXT импортирован только из platform.js (control.js:3 уже импортирует detectPlatform, PLATFORMS — сохраняется для :37+); не добавлено новых host-чтений в core.
5. git diff копии — только `www/js/control.js` и `www/js/platform.js`; `www/index.html`, `www/sw.js`, `www/js/app.js`, `constants.js`, `ARCHITECTURE.md`, `DESIGN.md`, package.json, версии ML-13, исходник не тронуты; без коммита, без пуша, без `node --test` (счётчик 673 — координатор перезапустит `npm test` один раз как независимый факт «смежные блоки целы», не из памяти, не в этой карточке агента).
6. Отчёт: валидный JSON status/reasoning_steps/changes (только два файла, file:line точных строк), tests{0,0,"no tests (node --test forbidden; syntax check is not a test run)"}, dod_check{ext_detection_first_in_platformjs:true, host_branch_removed_from_controljs:true, controljs_line35_is_detectPlatform:true, controljs_no_const_host:true, node_check_both_exit0:true, scope_only_two_js_files_no_commit_push:true}. Не-JSON → один пересмотр промпта, не повтор вслепую.

## Запреты

Не трогать исходник/коммит/пуш/node --test/ARCHITECTURE/DESIGN/www кроме двух js; не добавлять host-чтений в core; не менять EXT-профили :37-63; не «исправлять» другие расхождения B1 (документные — MA/MD закрыты; это карточка только кодового расхождения №2); не использовать роль dispatch.

## Приёмка координатора (после ответа — по диску, не из JSON)

- `git diff` копии: ровно `www/js/control.js`, `www/js/platform.js` (или uncommitted контекст без других правок).
- platform.js: host-проверка EXT первая в detectPlatform (процитировать строку из файла, не из ответа); control.js:35 — `const platform = detectPlatform(env);`, строки `const host` нет.
- `node --check` оба файла exit 0 (фактический вывод).
- npm test координатором (вне карточки): 673/673/0 фактический вывод — «не сломал смежное»; счётчик из вывода, не из памяти.
- Исходник не изменён (SHA www/js/control.js/platform.js исходника vs копии расходятся только в двух файлах правки — исходник не трогали: его копии не правились, правка только в копии).