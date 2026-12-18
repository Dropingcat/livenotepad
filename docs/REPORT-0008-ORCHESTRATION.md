# REPORT-0008 · Оркестрация пакета №4 (T1–T4) через OpenCode/openspec

Дата: 2026-12-16. Контур: `openspec/changes/guardian-ml-finish/tasks.md`; исполнитель — opencode `--agent build`;
приёмки-тесты писал координатор до диспатча; тесты гоняет координатор (shell у агента нет).

## Результаты

| Таск | Что сделал opencode | Приёмка | Правки координатора после ревью |
|---|---|---|---|
| T1 хранитель в UI | импорты 5 модулей; `showGirl` через `pickPhrase`+`renderTemplate`+`computeDailyDigest`; реакции shown/dismissed/accepted; LLM-ветка с fallback | `guardian-wiring` 3/3 | `history` брался из несуществующего поля памяти → история из реакций `shown` (антиповтор реально работает) |
| T2 приоритет в UI | `comparePriority` в сортировки open/allOpen; `.note-marker` m0–m3 + `--overdue`; меню ↑↑/↑/· с записью `importance` | `priority-wiring` 4/4 | — |
| T3 счётчики | postpone при сдвиге dueAt; `stall_eval` с суточным dedupe; персист `salienceStats` | `postpone-wiring` 4/4 | `recordStallEvals`: O(N×M)→Set, `completedAt != null`, троттлинг 60 с, лимит 200 на лавину |
| T4 FLIP + контраст | FLIP в 4 точках toggleCapsule (measure→invert→play, duration из motion.js); `test/helpers/contrast.js` (`oklchToRgb/mixHex/contrastRatio`) | `flip-contrast` 2/2 | — |

## Факты прогонов

- Приёмки: T1 3/3, T2 4/4, T3 4/4, T4 2/2; соседние наборы (app/capsule/render/guardian-batch4/proposal-*) — без регрессий.
- Полный репо: **849 pass / 39 fail**; все 39 — предсуществующий refactor-harness (проверено фильтром списка).
- `node --check` по всем изменённым файлам — чисто.

## Что осталось открытым

1. **Коммит/выкладка** пакетов 1–4 (нужно одобрение): дерево содержит все правки; сайт отстаёт (нет motion/sanitize/guardian/priority/helper).
2. **Живой смоук LLM-прокси** (`scripts/guardian-proxy.mjs`) — в shell-сессии координатора `CLOUDRU_FOUNDATION_MODELS_API_KEY` не виден; нужен способ прокинуть ключ (или запуск пользователем).
3. **Ключ-файл сайта** `www/js/guardian-key.js` пуст (правильно): заполняется закодированным ключом при деплое/локально; ввод в приложении — позже.
4. **Живые скриншоты** после T2/T4 (маркеры, FLIP) — браузерный демон ранее зависал; при стабильном демоне досниму.
5. Из идей: маркер и в overdue/capsule-строках (сейчас только sheet), runtime-проверка `@supports`-фолбэка (нужен браузер).

## Мнение

- Разделение «координатор пишет приёмку → opencode кодит → координатор гоняет и правит» сработало: каждый таск закрыт тестом, все найденные дефекты (2 шт.) — в швах проводки, а не в новых модулях.
- `--agent build` — рабочий кодинг-канал; `--agent dispatch` остаётся для текстовых планов/ревью (edit/read режется его политикой).
