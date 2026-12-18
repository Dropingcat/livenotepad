# Задача MA-update — штатный /make-architecture (Update-режим, не перегенерация)

Источник: команда `.opencode/commands/make-architecture.md` + навык `pc-make-architecture` (правило: не перегенерировать поверх файла с `<!-- Last updated:` footer; Update — только изменившиеся разделы, остальное включая ручное сохраняется).
Рабочий каталог: `E:/repo_code/projects/livenotepad`. Модель: `cloudru/GigaChat/GigaChat-4-708B-A41`, роль `frontend-engineer`. `source-roots.json` → корень копии (`www/`, `docs/`, `extension/`, `android/`, `scripts/`, `test/` — анализ только там + собственные docs/config проекта).

## DoD (закрытый список, 5 пунктов)

1. Update-режим подтверждён чтением `ARCHITECTURE.md` (footer `2026-12-12` существует): выполнена **не** перегенерация; footer `<!-- Last updated: <ISO текущего запуска> -->` — последняя строка файла, старое содержимое разделов, не затронутых ниже, сохранено байт-в-байт (кроме строк правок DoD).
2. `git log --oneline --since="2026-12-12"` по source-roots определил, что двигалось; перечислены изменившиеся разделы (не «всё»).
3. Семь расхождений B1 (entry тонкая перемычка app.js:397 / index.html:398-406; control.js:35 host-ветка; 41 модуль + 7 вне списка §3.3; guarded reads app.js:593 / capacitor.js:12; gitignore extension:17-19; test 42 записи vs «41 файл»; dist .gitignore:20) отражены **только** в §1 и §3.3 — без изменения смысла правил ML-13/§15.
4. Разделы, не перечисленные в DoD (§2, §3.1 кроме правки B1, §4–§17, §12/§17 single-source версии), не изменены; добавленные B1-write строки присутствуют после Update (не затёрты).
5. Никакой файл вне `ARCHITECTURE.md` не изменён; `www/`, `test/`, версии, `DESIGN.md` не тронуты; без коммита/пуша/`node --test`.

## Запреты

Не перегенерировать целиком; не писать вне скилла/команды; не трогать footer-правило; не добавлять новых правил; не коммитить.

## Формат ответа

JSON: `status`, `reasoning_steps`, `changes` (file/summary/diff, только ARCHITECTURE.md), `tests` {0,0}, `dod_check` {update_mode_not_regenerate, changed_sections_listed, b1_seven_reflected_in_1_and_33, other_sections_byte_identical, footer_last_line}. Не-JSON → не повторять тот же запуск, уточнить промпт один раз.

## Приёмка координатора (после ответа)

- `ARCHITECTURE.md` на диске: footer — последняя строка; строки B1-write на месте; размер/SHA изменились только в пределах правок; `git status` вне `ARCHITECTURE.md` чист.
- Факт перегенерации отсутствует (нет признаков полной перезаписи: структура разделов сохранена).