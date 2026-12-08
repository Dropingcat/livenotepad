# M5-002 — clustering + digest

## Что сделано
- `www/js/entities.js`: +computeEdgeWeight (IDF + порог + sameBranch/temporal), +clusterNotes (Union-Find)
- `www/index.html`: DB getAllNoteEntities/getAllCooccurrence, дайджест-блок в render() при OVERDUE/DUE_TODAY
- `test/entities.test.js`: 8 новых тестов (edgeWeight ×5, clusterNotes ×3)

## Проверки
- npm test: 362/362, pass 0, fail 0
- node --check: entities.js, inline — exit 0