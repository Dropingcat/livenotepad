# Tasks: guardian-voice

- [x] 1.1 Промпт по ролям + запрет цифровых списков и нулей. <!-- agent: frontend-engineer.fast, depends_on: [], touches: [www/js/guardian-llm.js] -->
- [x] 1.2 Имена веток в слоте и в payload LLM. <!-- agent: frontend-engineer.fast, depends_on: [], touches: [www/js/app.js] -->
- [x] 1.3 Индикатор «думаю…» и сброс кэша при смене роли. <!-- agent: frontend-engineer.fast, depends_on: [], touches: [www/js/app.js, www/index.html] -->
- [x] 2.1 Тесты: промпт ролей, роль в ключе кэша, имена веток. 33/33. <!-- agent: qa-engineer.fast, depends_on: [1.1,1.2,1.3], touches: [test/guardian-batch4.test.js] -->
- [x] 2.2 Деплой v0.64 и живой прогон: фраза без цифрового отчёта, «думаю…» виден. <!-- agent: qa-engineer.fast, depends_on: [2.1], touches: [] -->
