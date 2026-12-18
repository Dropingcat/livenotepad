# Карточка 4.1 — коммит снапшота gh-pages + пуш origin/gh-pages (ОДОБРЕНО 2026-12-13)

Источник: tasks.md:6 (4.1), одобрение пуша пользователя получено отдельным вопросом (ответ «Да — пуш origin/gh-pages … затем повторный живой зонд 5.1 и 6.1»). Рабочий каталог: `E:/repo_code/projects/livenotepad`. Модель `cloudru/GigaChat/GigaChat-4-708B-A41`, роль `frontend-engineer`. Git: worktree `.opencode/.tmp/gh-deploy` (detached HEAD gh-pages `10a347b`), served tree уже перезаписан UTF-8 байтами (2.1+3.1, приёмка диска: sha_eq True ×4, BOM false, NUL 0; git status worktree: M index.html, js/app.js, js/audit.js, js/constants.js, js/import.js, js/sheets.js, sw.js — и ничего из мусора/`.github`/`.gitignore`).

## DoD (закрытый список, 6)

1. В worktree: `git add` только served-файлы (index.html, js/* перезаписанные, css/platform.css, icons/*, manifest.webmanifest, sw.js). НЕ добавлять ничего вне served tree (мусор корня `test-*.log`, `deepseek_html_*.html`, кириллические html, `dist/`, `android/`, `node_modules/`, `.github/`, `.gitignore` — не staged; мусор не удаляется — записанный follow-up).
2. Один коммит в worktree: сообщение ровно `chore(gh-pages): UTF-8 re-serve of www v0.54 (dead UTF-16LE bytes -> live; SW cache v0.55)`. Один коммит = это изменение; без force; main/re другие ветки не трогаются; коммит создаётся в worktree (не в копии feature-ветки).
3. Remote origin в worktree: `git remote add origin https://github.com/Dropingcat/livenotepad.git` (публичный github URL исходника, без токенов в выводе/журнале; только если remote отсутствует в worktree — не трогать remotes копии/исходника). URL не выводить в stdout/stderr с кредами (его нет — без кредов).
4. `git push origin gh-pages` из worktree (refspec gh-pages:refs/heads/gh-pages, без force, без --all/--tags/других веток). Не пушать main/feature. Пуш — внешний эффект в одобренный деплой.
5. После пуша вывести факт: `git ls-remote origin gh-pages` (sha строки, не ожидание) и `git log --oneline -1` worktree (новый sha коммита). Без зонда живого сайта (5.1 — отдельный шаг координатора после пуша, не в этой карточке).
6. Файлы копии/исходника не изменены (коммит только в worktree); `node --test` не запускать; мусор не удалять; версии ML-13 не двигать; `git worktree remove` не делать (worktree нужен для 5.1 сверки и возможного 3.1 повтора).

## Запреты

Не force-push; не пушать ничего кроме gh-pages; не трогать main; не удалять мусор gh-pages; не коммитить в копию; не править ARCHITECTURE/DESIGN/www исходника; не выводить секреты (их нет); не запускать тесты.

## Формат ответа

JSON status/reasoning_steps/changes[.opencode/.tmp/gh-deploy коммит], tests{0,0}, dod_check{commit_single_snapshot_message_exact:true, staged_only_served_tree:true, remote_origin_set_in_worktree_only:true, push_origin_gh_pages_no_force:true, ls_remote_sha_actual:true, worktree_only_no_source_changes:true}. Не-JSON → один пересмотр промпта, не повтор вслепую.

## Приёмка координатора (после ответа — по факту, не из JSON)

- `git -C worktree log --oneline -1` содержит ровно один новый коммит с точным сообщением; worktree HEAD ≠ 10a347b.
- `git ls-remote origin gh-pages` (worktree) sha == новый коммит (факт пуша).
- `git status worktree` чист по staged служеному дереву (коммит создан), мусор не staged/не удалён (ls worktree корня: мусор на месте).
- Копия: `git status` главное дерево — без коммита 4.1 (worktree отделён), `.opencode/agents`, исходник без правок.
- Живой зонд 5.1 — отдельная проверка координатора после пуша (не объявлять «сайт исправлен» до неё).