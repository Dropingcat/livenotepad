# Tasks: <change-id>

<!-- Каждая задача — чекбокс. Аннотация agent/touches/depends_on включает волны /plan-apply.
     Один пункт = один коммит при применении. touches сериализует задачи с общими файлами. -->

- [ ] 1.1 <Что сделать; критерий готовности — проверяемая команда или файл> <!-- agent: docs-engineer.fast, depends_on: [], touches: [path] -->
- [ ] 2.1 <Тест, который ловит баг/фичу (сначала красный)> <!-- agent: qa-engineer.fast, depends_on: [1.1], touches: [test/x.test.js] -->
- [ ] 3.1 Гейт: тесты, `openspec validate <id>`, `openspec doctor` <!-- agent: qa-engineer.fast, depends_on: [1.1,2.1], touches: [] -->
