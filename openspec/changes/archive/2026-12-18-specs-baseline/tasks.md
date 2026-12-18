# Tasks: specs-baseline

- [x] 1.1 Нормализовать `fix-gh-pages-utf8-serve`: `.openspec.yaml` (schema+skip_specs), секции `## Why` / `## What Changes`, закрыть задачи по факту (деплой выполнен `release.mjs`, живой сайт v0.60 UTF-8). <!-- agent: docs-engineer.fast, depends_on: [], touches: [openspec/changes/fix-gh-pages-utf8-serve/**] -->
- [x] 1.2 Нормализовать `fix-ui-backend-desync`: `.openspec.yaml`, `## Why` / `## What Changes`, T7 закрыт фактом деплоя, T8 вынесен в PROBLEMS_REGISTER (вне скоупа). <!-- agent: docs-engineer.fast, depends_on: [], touches: [openspec/changes/fix-ui-backend-desync/**] -->
- [x] 1.3 Нормализовать `fix-cap8-surfacing`: добавить `proposal.md` (Why/What Changes), `.openspec.yaml`, задачи уже `[x]`. <!-- agent: docs-engineer.fast, depends_on: [], touches: [openspec/changes/fix-cap8-surfacing/**] -->
- [x] 2.1 Базовая спека `openspec/specs/deploy/spec.md`: single-source версии, UTF-8 на gh-pages, релизный гейт; требования проверяемы тестами. <!-- agent: docs-engineer.fast, depends_on: [], touches: [openspec/specs/deploy/spec.md] -->
- [x] 3.1 `docs/DECISIONS.md` — ADR-lite: 6 решений с причиной и последствием. <!-- agent: docs-engineer.fast, depends_on: [], touches: [docs/DECISIONS.md] -->
- [x] 3.2 `docs/templates/change/` — proposal/design/tasks/.openspec.yaml с `<!-- agent … -->` аннотациями. <!-- agent: docs-engineer.fast, depends_on: [], touches: [docs/templates/change/**] -->
- [x] 4.1 Обновить `docs/WORKFLOW.md`: ссылки на шаблон и DECISIONS. <!-- agent: docs-engineer.fast, depends_on: [3.1,3.2], touches: [docs/WORKFLOW.md] -->
- [x] 5.1 Гейт: `openspec validate --all`, `openspec doctor`, `node --test test/docs-consistency.test.js test/version-sync.test.js`, архив трёх legacy + этого change. <!-- agent: qa-engineer.fast, depends_on: [1.1,1.2,1.3,2.1,3.1,3.2,4.1], touches: [] -->
