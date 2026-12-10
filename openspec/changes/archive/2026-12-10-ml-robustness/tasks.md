# Tasks: ml-robustness

Задачи в порядке зависимостей. Каждая — одна атомарная единица (один коммит при применении).
agent: имя файла из `.opencode/agents/*.md` (без `build`/`plan` — это primary пользователя).
tier: subagent (все задачи — исследование/тесты, не UI-страницы; `fullstack-engineer` — fallback,
специалиста `ml-engineer` в каталоге нет — записано как отсутствующая специализация).
depends_on: идентификатор задачи, которая должна быть завершена до старта (не номера строк).
touches: файлы, которые задача читает/правит (правка только в тестах и в одном additive-поле
`buildMonitorData`; поведение не меняется).

1. [x] Map mutable forms across the 8 ML modules <!-- agent: fullstack-engineer.build, depends_on: [], touches: [www/js/ml-config.js, www/js/bandit-policy.js, www/js/adaptive-state.js, www/js/ml-calibration.js, www/js/synthetic-events.js, www/js/training-audit.js, www/js/service-monitor.js, www/js/context-mood.js] -->
2. [x] Failure-mode inventory (отказы → поведение → штифтующий тест) <!-- agent: qa-engineer.build, depends_on: [1], touches: [www/js/ml-config.js, www/js/bandit-policy.js, www/js/adaptive-state.js, www/js/ml-calibration.js, www/js/synthetic-events.js, www/js/training-audit.js, www/js/service-monitor.js, www/js/context-mood.js, test/*.test.js] -->
3. [x] Cold-start sentinel proof (chooseArm после updateArm на cold — конечный score, не sentinel) <!-- agent: qa-engineer.build, depends_on: [1], touches: [www/js/bandit-policy.js, test/bandit-policy.test.js] -->
4. [x] Calibration invariant under mutation (deep-copy входов, оригиналы не меняются) <!-- agent: qa-engineer.fast, depends_on: [2], touches: [www/js/ml-calibration.js, test/ml-calibration.test.js] -->
5. [x] Config drift guard (loadConfig с thetaSurface 9.9 → клип 3.0; документировать bypass) <!-- agent: backend-engineer.build, depends_on: [2], touches: [www/js/ml-config.js, test/ml-config.test.js] -->
6. [x] Bandit engagement visibility (buildMonitorData получает banditEngaged + banditEventsRemaining; UI вкладки «Обучение» их читает) <!-- agent: fullstack-engineer.build, depends_on: [3], touches: [www/js/service-monitor.js, test/service-monitor.test.js] -->
7. [x] Asymmetric reward convergence floor (холодный контекст без pre-seed, exploration 0.5, N=400) <!-- agent: qa-engineer.build, depends_on: [3], touches: [www/js/synthetic-events.js, test/synthetic-events.test.js] -->
8. [x] Findings decision (megamemory concept ml-robustness-findings; код не меняется, если GAP нельзя закрепить тестом без изменения поведения) <!-- agent: fullstack-engineer.plan, depends_on: [4,5,6,7], touches: [.megamemory/, без правки кода] -->

## Notes
- Ни одна задача не меняет ML_DEFAULTS/ML_BOUNDS/ALPHA_ARMS/bandit.minEvents — это поведенческие решения, вне scope.
- Тест-гейт: 613 всего, 610 pass / 0 fail (4 fail — index.html content drift, вне ML). ML-часть обязана остаться 610 pass; новые тесты добавляются, существующие не удаляются и не ослабляются.
- Если задача 8 находит реальную мутацию/незащищённый отказ без штифта — это decision-concept, не код.