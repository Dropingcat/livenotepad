# Tasks: fix-pwa-index-drift

Задачи в порядке зависимостей. Каждая — одна атомарная единица (один коммит при применении).
agent: имя файла из `.opencode/agents/*.md` (без `build`/`plan` — это tier; `qa-engineer.build` → файл `qa-engineer.md`, tier build). `fullstack-engineer` — fallback; специалиста `docs-engineer` нет — записано как отсутствующая специализация.
depends_on: идентификатор задачи (не номер строки). touches: файлы, которые задача читает/правит (только test/).

1. [x] pwa.test.js → пост-экстракционный контракт (module-graph: index грузит ./js/app.js, НЕ упоминает sheets.js; app.js импортирует './sheets.js' относительно www/js/; nav .sheet-bar aria-label «Листы»; футер версия == package.json version во время теста, без счётчика «NN тестов»; восстановить SW network-first + manifest/icons + register-после-Audit — исходное тело теста, выброшенное uncommitted-реврайтом). <!-- agent: qa-engineer.build, depends_on: [], touches: [test/pwa.test.js, www/index.html(чтение), www/js/app.js(чтение), package.json(чтение)] -->
2. [x] sheets-ui.test.js → тот же контракт (index не импортирует sheets.js напрямую; футер версия из package.json, без счётчика; nav-пин при наличии в файле). <!-- agent: qa-engineer.build, depends_on: [], touches: [test/sheets-ui.test.js, www/index.html(чтение), package.json(чтение)] -->
3. [x] Гейт: полный `node --test` — 0 fail в test/pwa.test.js и test/sheets-ui.test.js, ни одного нового fail в полном suite против базового 648/643/5 (5 старых красных должны исчезнуть, новых не появиться). Scope-check: `git diff --stat` показывает изменения только в двух test-файлах (www/ не тронут). `node .opencode/scripts/check-diff.mjs` clean. Без коммита/пуша. <!-- agent: qa-engineer.build, depends_on: [1, 2], touches: [test/pwa.test.js, test/sheets-ui.test.js] -->

## Notes
- Готовое дерево: index.html `<script type="module" src="./js/app.js">`, nav `<nav class="sheet-bar" id="sheetBar" aria-label="Листы">`, футер «Живой блокнот · v0.51», package.json 0.5.1, app.js `from './sheets.js'` (после A2-fix). Версию в тесте читать из package.json (ML-13), не хардкодить.
- Правило «не ослаблять/не удалять тесты» применяется так: уточняем stale-assertions на shipped-дерево (это чинит дрейф, а не удаляет покрытие) — пины становятся сильнее (version-sync вместо v0.4-константы; module-graph вместо «import sheets.js»). SW network-first/manifest/register-после-Audit восстанавливаются (контракт §8, исходный тест был выброшен uncommitted-реврайтом — вернуть исполняемый пин, не потерять).
- Тест-гейт: счётчики из реального вывода `node --test`, не из памяти.
- Не трогать: www/*, test/app.test.js, пины B-серии, test/training-audit и остальные test/ вне двух файлов.
- tree грязный (pwa.test.js — чужой uncommitted-реврайт до этой сессии; задача включает его выравнивание, коммит/PR — после явного подтверждения пользователя, как и для arch-refresh).