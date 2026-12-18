# Tasks: guardian-home

- [x] 1.1 Кнопка-домик + CSS (позиция, фокус, reduced-motion, скрытие при off). <!-- agent: frontend-engineer.fast, depends_on: [], touches: [www/index.html] -->
- [x] 1.2 `renderGuardianHome`, клик/Esc, синхронизация aria-pressed и иконки роли. <!-- agent: frontend-engineer.fast, depends_on: [1.1], touches: [www/js/app.js] -->
- [x] 1.3 Prefetch после закрытия пузырька и на старте. <!-- agent: frontend-engineer.fast, depends_on: [1.2], touches: [www/js/app.js] -->
- [x] 1.4 Тест W-04 (домик в разметке, обработчики, Esc). <!-- agent: qa-engineer.fast, depends_on: [1.1,1.2], touches: [test/guardian-wiring.test.js] -->
- [x] 2.1 Деплой v0.66 и живой прогон: клик/Esc, роль, off, кэш после prefetch. <!-- agent: qa-engineer.fast, depends_on: [1.4], touches: [] -->
