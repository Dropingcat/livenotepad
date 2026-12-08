# M5-001 — entities + cooccurrence

## Что сделано
- www/js/entities.js: extractEntities, computeCooccurrence (чистые функции)
- test/entities.test.js: 11 тестов
- www/index.html: DB v2->v3, note_entities + entity_cooccurrence store, методы, хук в addNote
- www/sw.js: ASSETS + entities.js, CACHE v3

## Проверки
- npm test: 354/354, pass 0, fail 0
- node --check: entities.js, index.html inline -- exit 0