# Задача MD-update — штатный /make-design (Update-режим, не перегенерация)

Источник: `.opencode/commands/make-design.md` + навык `pc-make-design` (правило: не перегенерировать поверх файла с `<!-- Last updated:` footer; Update — только изменившиеся токены/разделы, остальное сохранено).
Рабочий каталог: `E:/repo_code/projects/livenotepad`. Модель: `cloudru/GigaChat/GigaChat-4-708B-A41`, роль `frontend-engineer`. Дизайн-система проекта: `www/css/platform.css` (CSS vars), `www/js/*` (palette/BRANCHES), НЕ Tailwind — описывать реально используемое, не выдумывать Tailwind.

## DoD (5 пунктов)

1. Update-режим подтверждён чтением `DESIGN.md` (footer `2026-12-12` существует): не перегенерация; `<!-- Last updated: <ISO запуска> -->` — последняя строка.
2. Сверка токенов frontmatter (color.bg/ink/muted/line, шрифты, spacing, радиусы, тени, движение) с фактическими значениями `www/css/platform.css` и палитрой `www/js/*` (например, bg light `#fafaf7`, ink light `#1a1a1a` — как в файле, не по памяти); расходящиеся токены обновлены, совпадающие не тронуты.
3. Раздел «look and feel» отражает фактический UI (панель листов 420px, textarea нижний бордер `--line`, placeholder `--muted` курсивом, hover-фон `--surface-hover`); если фактический код расходится с текстом — обновлён текст по коду.
4. Разделы, не затронутые сверкой, байт-идентичны; B1/MA-строки `ARCHITECTURE.md` не тронуты; footer остаётся последней строкой.
5. Никакой файл вне `DESIGN.md` не изменён; без коммита/пуша.

## Запреты

Не перегенерировать целиком; не выдумывать Tailwind/компоненты, которых нет; не трогать ARCHITECTURE.md, www/, test/, версии (ML-13); без `node --test`.

## Формат ответа

JSON: `status`, `reasoning_steps`, `changes` (только DESIGN.md), `tests` {0,0}, `dod_check` {update_mode_not_regenerate, tokens_reconciled_with_platform_css, look_and_feel_matches_code, other_sections_byte_identical, footer_last_line}. Не-JSON → один пересмотр промпта, не повтор вслепую.

## Приёмка координатора

- `DESIGN.md` на диске: footer последняя строка; frontmatter-токены сверены с реальным `platform.css` (точные значения из файла); вне `DESIGN.md` чисто.
- Признаков полной перезаписи нет.