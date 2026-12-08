# SHT-004 — документация и версии

**Дата:** 2026-11-27
**Роль:** worker

## Изменённые файлы

| Файл | Что сделано |
|---|---|
| `PROGRESS.md` | M8 обновлён: все SHT-001…003 выполнены, SHT-004 открыт, SHT-005 опционально; `npm test 390`, порог 5, полоска листов, тост |
| `README.md` | `npm test` → 390; статус v0.4.0; M8 добавлен; sheets упомянуты в описании и структуре файлов |
| `docs/CHANGELOG.md` | Добавлена запись `2026-11-27 — M8: листы веток (v0.4)` |
| `docs/ARCHITECTURE.md` | Добавлен §14 «Листы веток»: функции, порог, полоска, фильтрация, API тостов, SW v4 |
| `docs/PROBLEMS_REGISTER.md` | TD-DEV-22/23/24 → CLOSED, комментарий «Реализовано в M8» |
| `package.json` | `version: "0.4.0"` |
| `docs/PWA.md` | SW v4, CACHE `livenotepad-v4`, ASSETS `./js/sheets.js` |
| `docs/GETTING_STARTED.md` | `npm test → 390`; примечание о листах в описание жестов |

## Проверки

- `npm test`: 390 тестов, fail 0 ✅
- `node --check www/sw.js`: OK

## Итог

WROTE SHT-004: 8 файлов. npm test: fail 0.