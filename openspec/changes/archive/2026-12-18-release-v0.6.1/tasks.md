# Tasks: release-v0.6.1

- [x] 1.1 Санитизация публичных доков и скриптов (LAN-IP, Wi-Fi, локальные пути). <!-- agent: docs-engineer.fast, depends_on: [], touches: [README.md, docs/**, scripts/release.mjs, scripts/llm-live-check.mjs, openspec/changes/archive/**] -->
- [x] 2.1 Bump 0.6.1 + CHANGELOG; `sync-version` и `docgen` без расхождений. <!-- agent: docs-engineer.fast, depends_on: [1.1], touches: [package.json, www/js/constants.js, www/sw.js, docs/CHANGELOG.md, ARCHITECTURE.md] -->
- [x] 3.1 Очистка gh-pages от служебного мусора в релизном гейте. <!-- agent: frontend-engineer.fast, depends_on: [], touches: [scripts/release.mjs] -->
- [x] 4.1 `release.mjs release-v0.6.1 --deploy`: тесты, validate/doctor, деплой с ключом, живой LLM. <!-- agent: qa-engineer.fast, depends_on: [1.1,2.1,3.1], touches: [] -->
- [x] 5.1 Живая проверка: v0.61 на сайте, `.runs` → 404, мусор отсутствует; капсула заархивирована. <!-- agent: qa-engineer.fast, depends_on: [4.1], touches: [] -->
