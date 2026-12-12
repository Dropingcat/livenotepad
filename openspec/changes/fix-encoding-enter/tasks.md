# Tasks: fix-encoding-enter

Задачи в порядке зависимостей. Каждая — одна атомарная единица (один коммит при применении).
agent: имя файла из `.opencode/agents/*.md` (без `build`/`plan` — это primary пользователя).
tier: subagent (обе задачи — правка www-контента и DOM-обработчика; не research).
Агент аннотирован `frontend-engineer.build` для обеих задач: `.opencode/agents/frontend-engineer.md`
создан `pc-make-engineer`, tier-варианты `frontend-engineer.{build,fast,plan}.md` сгенерированы
`scripts/sync-agents.mjs` (+ запись в `harness-models.json`) — worker резолвится в apply step 2.
Выделенного специалиста под content-repair нет; `frontend-engineer` — созданный sanctioned fallback,
его scope (www/, vanilla-JS PWA, IndexedDB/SW) ровно покрывает обе задачи (заменил `fullstack-engineer.build`,
у которого в этом harness нет tier-варианта — он не резолвился бы и остановил apply step 2).
depends_on: идентификатор задачи (не номер строки).
touches: файлы, которые задача читает/правит.

1. [ ] Fix mojibake: per-run реверс двойного кодирования (UTF-8→CP1251→UTF-8) в www/index.html и www/js/app.js; чистые прогоны и чистые файлы не трогать <!-- agent: frontend-engineer.build, depends_on: [], touches: [www/index.html, www/js/app.js] -->
2. [ ] Enter добавляет заметку на ПК: делегировать keydown #draft на document/#app (выживает при пересоздании textarea), shift+Enter = перевод строки, бамп SW-кэша livenotepad-v4 → v5 в www/sw.js <!-- agent: frontend-engineer.build, depends_on: [1], touches: [www/js/app.js, www/sw.js] -->

## Notes
- Задача 2 depends_on [1], т.к. обе трогают www/js/app.js — не файл-непересекающиеся; волна
  идёт одним worker'ом последовательно (pc-plan-apply wave loop), не параллельно.
- Root-cause Enter фиксируется на build-проходе (в исходнике обработчик app.js:1472 корректный):
  (а) #draft пересоздаётся после навешивания слушателя, и/или (б) установленная PWA отдаёт старый
  JS из SW-кэша. Фикс (делегирование + бамп кэша) покрывает оба; если причина третья — править
  внутри задачи 2, scope не расширять.
- Тест-гейт: общий счёт `node --test` не ниже текущего (по выводу, не из памяти); pwa.test.js без
  новых падений; существующие 4 fail «index.html content drift» вне scope (follow-up).
- Проверка кодировки = grep-отсутствие mojibake-токенов + `node --check app.js` + footer-строка
  index.html:329 «Живой блокнот · v0.51» байтово неизменна (чистый прогон не тронут).
- Версии: APP_VERSION 'v0.51' (app.js:45) и footer index.html 'v0.51' согласованы (не разъезжать).
  `audit.js DEFAULT_APP_VERSION='v0.4'` — предсуществующий drift, follow-up, НЕ в этом change.
- Ветки/чекбокс по тексту не меняются, escapeHtml не трогается, IndexedDB-схема/зависимости/
  inline-скрипт не растут (guardrails).

## Out of scope
- `audit.js` v0.4 drift трёх мест версии — отдельный change.
- APK / extension-host / inline `<script>` growth — не для этого change.
- ml-robustness (незархивированный) — отдельный change, не трогаем.