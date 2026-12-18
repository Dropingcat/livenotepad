# Tasks: guardian-llm-latency

- [x] 1.1 `TIMEOUT_MS = 6500`; тест контракта обновлён. <!-- agent: frontend-engineer.fast, depends_on: [], touches: [www/js/guardian-llm.js, test/guardian-batch4.test.js] -->
- [x] 1.2 Регресс: медленный ответ 3 с при дефолтном таймауте возвращается и кэшируется. <!-- agent: qa-engineer.fast, depends_on: [1.1], touches: [test/guardian-batch4.test.js] -->
- [x] 1.3 Пузырёк: при ключе ждёт ответ до 6 с, после подмены продлевает показ на 3.7 с. <!-- agent: frontend-engineer.fast, depends_on: [1.1], touches: [www/js/app.js] -->
- [x] 2.1 Деплой v0.63 через `release.mjs --deploy` и живой прогон: фраза подменяется ответом LLM. <!-- agent: qa-engineer.fast, depends_on: [1.1,1.2,1.3], touches: [] -->
