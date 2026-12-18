# Proposal: specs-baseline

## Why

Три change-капсулы (`fix-gh-pages-utf8-serve`, `fix-ui-backend-desync`, `fix-cap8-surfacing`) остались в `openspec/changes/` в довалидном виде: у них нет дельт в формате schema `spec-driven`, proposal без обязательных секций `## Why` / `## What Changes`, задачи не закрыты. Из-за этого `openspec validate --all` красный, `openspec list` показывает «0/7» у давно выполненной работы, а `openspec archive` не может их закрыть. Плюс в проекте нет базовой спеки `deploy` — единственного места, где записано, как выпускается сайт, — и нет ADR-журнала решений, поэтому при переделке приходится восстанавливать причины по переписке.

## What Changes

- `fix-gh-pages-utf8-serve`, `fix-ui-backend-desync`, `fix-cap8-surfacing`: добавлены `.openspec.yaml` (`schema: spec-driven`, `skip_specs: true` — это багфикс-записи без поведенческих дельт), proposal приведён к обязательным секциям, задачи закрыты по факту (деплой выполнен через `release.mjs`, живой сайт v0.60 UTF-8 подтверждён 2026-12-17), change заархивированы.
- Новая базовая спека `openspec/specs/deploy/spec.md`: единственный источник версии, UTF-8 на gh-pages, релизный гейт (sync-version → docgen → тесты → validate/doctor → deploy+ключ → live LLM).
- `docs/DECISIONS.md`: ADR-lite журнал (text/plain-CORS, ключ runtime > файл > env, антиповтор > избранное, single-source версии, генерируемые инвентари, нормализация legacy-капсул).
- `docs/templates/change/`: шаблон капсулы (proposal с `## Why`/`## What Changes`, tasks с `<!-- agent … -->`, `.openspec.yaml`) — чтобы новые change рождались валидными и пригодными для волн `/plan-apply`.
- `docs/WORKFLOW.md`: ссылки на шаблон и ADR-журнал.

## Impact

- Affected specs: `deploy` (новая базовая)
- Affected code: нет изменений рантайма; только `openspec/`, `docs/`
