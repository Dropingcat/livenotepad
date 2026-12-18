# Proposal: fix-enter-add-note

## Why

Симптом пользователя (2026-12-10, вкладка открыта на :8080): в старой версии по Enter в черновике добавлялась задача/заметка; сейчас Enter уходит в добавление строки (newline в textarea) и заметка не добавляется. Это регрессия пути `#draft` keydown → addNote (ARCHITECTURE §4 add-note journey: Enter → dedup → classify → DB.putNote → Audit.log → render).

Диагноз открытый: обработчик в дереве есть (`www/js/app.js:1475 typeof draft !== 'undefined' && draft !== null && draft.addEventListener('keydown', ...)`, тело `if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); ... addNote ... }`), textarea `const draft = typeof document !== 'undefined' ? document.getElementById('draft') : null` объявлен на 1455 до регистрации слушателя (не TDZ), модуль-entry грузится (pwa-пин module-graph зелёный, `node --test` 648/648/0). Разрыв между «обработчик в файле» и «newline вставляется» должен быть закрыт вскрытием причины, а не предположением: кандидаты (1) модуль умирает на browser-only eval-пути (state init / boot IIFE / какой-то из module-level addEventListener недостижим) — тогда мёртв ВЕСЬ событийный слой, не только Enter; (2) условие `e.key === 'Enter'` не совпадает с реальным key от клавиатуры/IME (буквально '\n', platform не в core — guardrail «no if (isPlatform) in core»; platform.js уже нормализует такие вещи — проверить не используется ли где-то); (3) браузеру отдаются устаревшие байты (sw ASSETS без app.js после экстракции — cache v4 построен от списка, экстракция добавила файл; спека пинит sw cache shape, не свежесть — GD-014-класс: index.html/app.js рассинхрон в кеше); (4) preventDefault достижим, но addNote бросает ДО очистки/рендера и пользователь считает «не добавилось» (тогда newline не вставляется — симптом противоречит, проверить воспроизведением, не по памяти).

Выявление причины = задача T1; фиксы-задачи формируются ПОСЛЕ подтверждённой причины (этот change существует ради анализа + формирования задач, не ради слепого фикса).

## What Changes

T1 (qa-engineer.build, deps []): воспроизведение + cause doc, delivered как `openspec/changes/fix-enter-add-note/specs/cause.md` + конкретные строки T2/T3 в tasks.md этого change (заполнить из подтверждённой причины). Read-only к www/* кроме тестов. Содержит:
1. served-bytes check: GET http://localhost:8080/index.html и ./js/app.js (cache-control no-store), удостоверить handler app.js:1475 присутствует в отдаваемых байтах; sw.js ASSETS содержит app.js (иначе причина (3) — добавить + bump cache отдельная задача).
2. console + network repro протокол для открытой вкладки (пользователь подтвердит): набрать текст, Enter — смотреть консоль ошибки / сеть / появился ли audit-запись ADD (после Audit.log handler не бросает до preventDefault — значит newline = condition не сработал).
3. key-value check: какой e.key реально приходит на textarea Enter (platform гипотеза '\n') — выводится из минимального репродуктора (в issue-тексте задачи, jsdom не заводим без надобности).
4. written cause в specs/cause.md (что именно и с какой строки/коммита), ranked список подтверждённых причин.

T2 (frontend-engineer.build, deps [1]): фикс по подтверждённой причине (строка фикс-импорта / '\n'-приём / sw ASSETS+bump / module-boot guard — что T1 подтвердил), поведение: Enter=add (shift+Enter/ctrl+Enter newline если такое было — сохранить), существующие пины не ослаблять, ноль комментариев.

T3 (qa-engineer.build, deps [1,2]): гейт `node --test` 0 fail в полном suite + ручное подтверждение во вкладке :8080 (Enter добавляет, newline только с модификатором) + served-bytes re-check + scope-check `git diff --stat` (только данный change) + check-diff clean + чекбоксы tasks.md → [x].

## Tasks

См. tasks.md (3 задачи; T2/T3 заполняются конкретикой после T1 — сейчас каркас с depends_on).