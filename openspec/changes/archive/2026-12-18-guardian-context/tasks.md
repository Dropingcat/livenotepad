# Tasks: guardian-context

- [x] 1.1 `ROLE_REGISTERS` (4 регистра × 4 роли) и `pickRegister` (время + тревога). <!-- agent: frontend-engineer.fast, depends_on: [], touches: [www/js/guardian-llm.js] -->
- [x] 1.2 `computeGuardianContext`: серия, неделя, любимая ветка, возраст просрочки. <!-- agent: frontend-engineer.fast, depends_on: [], touches: [www/js/guardian-digest.js] -->
- [x] 1.3 Промпт с контекстом (не более одного факта), payload с агрегатами. <!-- agent: frontend-engineer.fast, depends_on: [1.1,1.2], touches: [www/js/guardian-llm.js, www/js/app.js] -->
- [x] 1.4 Тесты: регистры, контекст, агрегаты, приватность. 33/33. <!-- agent: qa-engineer.fast, depends_on: [1.3], touches: [test/guardian-batch4.test.js] -->
- [x] 2.1 Деплой v0.67 и живой прогон: фраза в регистре вечера, контекст упомянут. <!-- agent: qa-engineer.fast, depends_on: [1.4], touches: [] -->
