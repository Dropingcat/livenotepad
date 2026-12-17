# Карточка 2.1+3.1 — пересборка gh-pages served tree UTF-8 + байт-гейт (без коммита)

Источник: tasks.md:4-5 (2.1 Rebuild gh-pages served tree; 3.1 Pre-commit byte-gate — scratch probe, not a deliverable).
Рабочий каталог: `E:/repo_code/projects/livenotepad`. Модель `cloudru/GigaChat/GigaChat-4-708B-A41`, роль `frontend-engineer`. Git: ветка gh-pages копии существует (`10a347b`, SW v0.54 — снимок мёртвых байтов).

## Задача (строго)

1. `git worktree add .opencode/.tmp/gh-deploy gh-pages` (worktree под корнем копии, скрэтч-путь `.opencode/.tmp/` — не артефакт, не системный temp, по правилам проекта).
2. В worktree перезаписать плоский served tree UTF-8 байтами working tree: `www/index.html` → `index.html`; `www/js/*` → `js/*`; `www/css/*` → `css/*`; `www/icons/*` → `icons/*`; `www/manifest.webmanifest`; `www/sw.js` (уже v0.55 после 1.1). gh-pages-only `.github/` и `.gitignore` сохранить. Мусор на корне gh-pages НЕ удалять (записанный follow-up). Без force-push. Без коммита.
3. Байт-гейт (скрэтч `.opencode/.tmp/byte-gate.cjs`, НЕ артефакт, не deliverable): для `index.html`, `js/app.js`, `sw.js` worktree — UTF-16LE BOM отсутствует, NUL=0 в первых 512 байтах; `js/app.js` содержит APP_VERSION 'v0.54'; sha декодированного (UTF-16LE→UTF-8) `js/app.js` worktree == sha working-tree `www/js/app.js` (содержание идентично, байты теперь UTF-8); `sw.js` несёт v0.55; `js/constants.js` plain UTF-8 (BOM false, NUL 0). Вывести фактические числа в отчёт (не из памяти).

## DoD (закрытый список, 6)

1. worktree `.opencode/.tmp/gh-deploy` создан на ветке gh-pages (создание worktree — git-операция в копии, не коммит; исходник не тронут).
2. В worktree: index.html, js/app.js, js/constants.js, sw.js, css/*, icons/*, manifest.webmanifest перезаписаны байтами working tree (плоско); `.github/` и `.gitignore` gh-pages сохранены (не перезаписаны, не удалены); мусор корня gh-pages не тронут; содержательной правки нет.
3. Байт-гейт: для трёх файлов BOM false, NUL 0; `js/app.js` APP_VERSION 'v0.54' (не двигать ML-13); декодированный sha `js/app.js` worktree == sha `www/js/app.js` working tree (числа в отчёте); `sw.js` v0.55; `js/constants.js` plain UTF-8.
4. Без коммита, без пуша, без `node --test` (счётчик 668/673 не трогается), без удаления записанного мусора, без force-push.
5. Ничего вне `.opencode/.tmp/gh-deploy/**` и `.opencode/.tmp/byte-gate.cjs` не изменено; `www/` working tree не тронут (источник байтов, не цель).
6. Отчёт: валидный JSON status/dod_check (6 ключей: worktree_created, served_tree_rebuilt_utf8, gh_pages_only_preserved, byte_gate_values_actual, no_commit_no_push, scope_only_worktree_scratch), reasoning_steps, changes (worktree пути — не файлы репо), tests {0,0}. Не-JSON → один пересмотр промпта.

## Запреты

Не коммитить, не пушить, не трогать исходник `C:\Users\Arhys\Desktop\приложение блокнот`, не править `ARCHITECTURE.md`/`DESIGN.md`, не удалять мусор gh-pages (follow-up), не двигать версии ML-13, не запускать `node --test`, не перегенерировать ничего.

## Приёмка координатора (после ответа, по диску — не из JSON)

- `git worktree list` показывает `.opencode/.tmp/gh-deploy` на gh-pages.
- Байт-проба координатора worktree-файлов: BOM false / NUL 0 у трёх; `sw.js` worktree содержит v0.55; декодированный sha `js/app.js` worktree == sha `www/js/app.js` (пересчитать, не из отчёта).
- `git status` копии: без коммита; `www/` без правок (кроме уже принятой 1.1 sw.js).
- Исходник не изменён.