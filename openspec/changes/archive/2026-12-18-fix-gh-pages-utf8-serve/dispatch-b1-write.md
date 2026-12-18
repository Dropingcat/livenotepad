# Задача B1-write — правка ARCHITECTURE.md по подтверждённым расхождениям (автовызов, не вручную)

Источник: диспатч B1 (2026-12-13), 24 файла прочитаны, 7 расхождений подтверждены file:line из реального вывода.
Рабочий каталог: `E:/repo_code/projects/livenotepad`. Модель: `cloudru/GigaChat/GigaChat-4-708B-A41`, роль `frontend-engineer`.

## DoD (закрытый список, 5 пунктов)

1. В `ARCHITECTURE.md` §1 исправлено описание entry: `www/index.html` — тонкая загрузочная перемычка (`index.html:398-406`, комментарий «Никакой логики приложения здесь нет»), логика приложения — во внешнем `./js/app.js` (строка 397). §3.1 остаётся верным и не трогается.
2. В §1 (или §3.3 — по месту правила) зафиксирована находка `www/js/control.js:35` (`host === 'extension' ? PLATFORMS.EXT : detectPlatform(env)`) как запрещённая host-ветка внутри core; запись со ссылкой на правило «host differences only in platform.css/platform.js/entry points».
3. В §3.3 список модулей дополнен до фактического набора `www/js/*.js` (41 файл), отмечены 7 вне списка: `action-log.js`, `add-queue.js`, `audit-rewards.js`, `backup.js`, `capacitor.js`, `distance.js`, `stopwords.js`. «~40» остаётся приближением в тексте, список — исчерпывающий.
4. В §3.3 смягчено «no DOM/IDB reads at import time» до точного: `app.js:593` top-level guarded read состояния, `capacitor.js:12` читает `window.Capacitor` на уровне модуля; правило остаётся «никаких незащищённых чтений на import time».
5. В §1 уточнён gitignore `extension/`: игнорируются `extension/js/`, `extension/manifest.json`, `extension/generate-icons.cjs` (`.gitignore:17-19`), не весь каталог; `extension/` присутствует в дереве. Числовое расхождение `test/` (42 записи vs «41 файл») и `dist/` в `.gitignore:20` (app-debug.apk в дереве, не отслеживается) — записаны как две строки уточнения, без изменения смысла правил ML-13/§15.

## Запреты (не в скоупе)

- Не трогать `www/`, `test/`, `package.json`, версии (ML-13 не двигается), `DESIGN.md`, другие разделы `ARCHITECTURE.md`, другие файлы.
- Не менять существующие правила guardrails, не добавлять комментарии в код (правило нулевых комментариев), не коммитить, не пушить, не менять `openspec/changes/*` кроме строки статуса B1 в `dispatch-log.md` (её пишет координатор, не агент).
- Не запускать `node --test` (вне read+edit скоупа этой карточки; счётчик 668/673 не трогается).

## Формат ответа (по шаблону скилла)

JSON со `status` (ok|needs_input|error), `reasoning_steps`, `changes` (file/summary/diff), `tests` (passed 0 / failed 0 — тестов не пишем), `dod_check` с пятью ключами DoD. Не-JSON ответ → не повторять тот же запуск, а уточнить промпт один раз.

## Проверка приёмки (координатор, после ответа)

- Файл `ARCHITECTURE.md` на диске: ровно изменённые строки из DoD, остальное байт-в-байт (SHA-256 до/после по разделу — сравнить с копией исходника `C:\Users\Arhys\Desktop\приложение блокнот\ARCHITECTURE.md` тех же строк).
- Никакой файл вне скоупа не изменён (git status копии чист по не-скоупу).
- `dod_check` пяти пунктов — true в валидном JSON.