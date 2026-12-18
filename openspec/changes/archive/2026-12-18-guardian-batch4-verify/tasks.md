# Tasks: guardian-batch4-verify

- [x] 1.1 Ревью A (LLM-клиент: ключ, таймаут, кэш, прокси, ошибки) на GigaChat → `review-a.md` с находками и вердиктом. <!-- agent: verification-engineer.fast, depends_on: [], touches: [openspec/changes/guardian-batch4-verify/review-a.md] -->
- [x] 1.2 Ревью B (шаблоны/память/дайджест + приватность payload) на GigaChat → `review-b.md` с находками и вердиктом. <!-- agent: verification-engineer.fast, depends_on: [], touches: [openspec/changes/guardian-batch4-verify/review-b.md] -->
- [x] 2.1 Исправить подтверждённые находки, каждая — с регресс-тестом (сначала красный). <!-- agent: frontend-engineer.build, depends_on: [1.1,1.2], touches: [www/js/guardian-*.js, test/guardian-batch4.test.js] -->
- [x] 3.1 Гейт: guardian-наборы зелёные (фактический вывод), `openspec validate --all`, `doctor`; капсула заархивирована. <!-- agent: qa-engineer.fast, depends_on: [2.1], touches: [] -->
