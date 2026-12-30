# WORKFLOW · маршрутизация изменений (OpenSpec-капсула)

Единый маршрут для фич, багфиксов, документации и релизов. Документация ведётся не «для отчёта»,
а как вход для ревью, версий и переделок: каждый пункт ниже автоматизирован тестом или гейтом.

## Маршрутизация

| Тип работы | Change | Delta-спека | Обязательно в PR |
|---|---|---|---|
| Новая фича/поведение | да | `specs/<capability>/spec.md` | спека + приёмка + CHANGELOG + ARCHITECTURE/DESIGN при изменениях |
| Доки/тулинг/версии | да (`skip_specs: true`, `schema: spec-driven`) | нет | CHANGELOG + RELEASE/WORKFLOW при смене процесса |
| Мелкий багфикс | да (можно skip_specs) | по желанию | тест, ловящий баг + CHANGELOG |
| Разведка/вопрос | нет (`openspec show/context`) | — | — |
| Релиз/выкладка | финал капсулы | — | версия + CHANGELOG тем же PR |

Правило: меняет наблюдаемое поведение — change с дельтой; иначе — change с `skip_specs`.
Никогда не «просто поправить и забыть»: версия и CHANGELOG — часть изменения.

## Цикл

1. `openspec/changes/<id>/` — `proposal.md` (`## Why`, `## What Changes`), `design.md` (опц.), `tasks.md` (чекбоксы), `specs/…` (дельты).
2. Приёмки — тесты в `test/` пишутся до кода (красные), затем исполнение (`build`-агент по `tasks.md`; аннотации `<!-- agent … -->` включают волны `/plan-apply`).
3. Гейт: `node --test` по приёмкам, `openspec validate <id>`, `openspec doctor` = ok.
4. Для выпуска сайта следуйте [проверкам публикации](RELEASE.md). Изменение только документации не требует публикации приложения.
5. `openspec archive <id>` — дельты вливаются в `openspec/specs`, change уходит в `changes/archive/`.

## Автоматизация, которая держит культуру

- `scripts/sync-version.mjs` — единственный источник версии (`package.json` → `APP_VERSION`, `SW CACHE`, `ASSETS`); тест `version-sync`.
- `test/docs-consistency.test.js` — версия в трёх местах, ARCHITECTURE/DESIGN, CHANGELOG, RELEASE/WORKFLOW, proposal/design.
- `scripts/release.mjs` относится к старой схеме выпуска. Не запускайте его с `--deploy` для сайта 0.69.2. Этот путь записывает ключ в публичный файл.
- `openspec archive` — спеки обновляются сами; переделка читается из `openspec/specs`, а не из чата.

## Ревью

1. Координатор: приёмки + дифф (агент не запускает shell; тесты гоняет координатор).
2. Независимые ревьюеры (по желанию, GigaChat `dispatch`, ≤4000 токенов): регресс, нативность, полнота тестов.
3. В PR перечислите запущенные проверки и их результат. В чистом клоне используйте `npm test`. Если доступен `check-diff.mjs`, укажите базовую ветку. Для падающих тестов сравните результаты с исходной ревизией.

## Грабли

- `skip_specs` без `schema: spec-driven` игнорируется.
- Задачи без чекбоксов = «No tasks».
- `archive` требует `## Why`/`## What Changes`.
- `dispatch`-агент без edit → кодинг `build`; вывод ограничен ~4096 токенов.

## Шаблон новой капсулы

`docs/templates/change/` — proposal (`## Why` / `## What Changes`), design, tasks с `<!-- agent … -->`,
`.openspec.yaml` для `skip_specs`. Копируйте в `openspec/changes/<id>/` и правьте — тогда `validate` и
`archive` проходят без предупреждений, а `/plan-apply` видит волны.

## Журнал решений

`docs/DECISIONS.md` (ADR-lite): причина, следствие, где проверяется. При переделке читаем решение,
а не переписку; устаревшее помечаем «superseded by ADR-NNNN».
