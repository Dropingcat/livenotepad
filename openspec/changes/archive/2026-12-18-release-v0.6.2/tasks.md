# Tasks: release-v0.6.2

- [x] 1.1 sync-version пишет title/footer; тест D-05 красный→зелёный. <!-- agent: docs-engineer.fast, depends_on: [], touches: [scripts/sync-version.mjs, test/version-sync.test.js, www/index.html] -->
- [x] 2.1 Bump 0.6.2, CHANGELOG, деплой `release.mjs release-v0.6.2 --deploy`. <!-- agent: qa-engineer.fast, depends_on: [1.1], touches: [package.json, package-lock.json, docs/CHANGELOG.md] -->
- [x] 3.1 Живая проверка: v0.62 в constants/sw/index; капсула заархивирована. <!-- agent: qa-engineer.fast, depends_on: [2.1], touches: [] -->
