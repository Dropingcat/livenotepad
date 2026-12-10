# Spec: index.html post-extraction contract (fix-pwa-index-drift)

Контракт исполняемого truth дерева (после 12cc4cb + v0.5.1). Только test/*.test.js.

## pwa.test.js

Given: indexSource = readFileSync(join(root/www/index.html)), appJsSource = readFileSync(join(root/www/js/app.js)), pkgVersion = package.json version (runtime read, без хардкода).
When: тесты исполняются против рабочей копии.
Then:

1. module-graph: indexSource match /<script type="module" src="\.\/js\/app\.js"><\/script>/; indexSource doesNotMatch /sheets\.js/ (ни одного упоминания прямого импорта); appJsSource match /from '\.\/sheets\.js'/ (путь относительно www/js/, НЕ './js/sheets.js').
   Что ломается при нарушении: точка входа получает второй загрузчик/прямой импорт sheets.js → дублирование инициализации и молчаливый откат экстракции; './js/sheets.js' в app.js — модуль вообще не грузится (www/js/js/sheets.js, TD-DEV-2 след).
2. nav: indexSource match /<nav[^>]*class="sheet-bar"[^>]*aria-label="Листы"/ (id между class и aria-label допустим).
   Что ломается: UI-якорь меню листов без читаемой метки — пункт недоступен скринридерам, регрессия a11y молча катится (gate не видит инлайн-модуль, этот пин — единственная автоматическая проверка nav).
3. version: footer-line (строка с id="footer") contains pkgVersion (0.5.1, read from package.json) AND indexSource doesNotMatch /\d+ тестов/ (счётчик тестов не живёт в UI).
   Что ломается: ML-13 десинк версии (relase identity + cache-bust) и возврат счётчика в футер — оба дрейф-класса уже случались (613/390/362), пин обязан сравнивать с package.json во время теста, не с константой в тесте.
4. sw network-first (восстановить тело исходного теста, uncommitted-реврайт его выкинул): swSource match request.method !== 'GET', request.mode === 'navigate', caches.match('./index.html'), caches.match(request), response.clone(), url.origin !== self.location.origin; indexSource match serviceWorker.register('./sw.js') и updateViaCache: 'none'; регистрация идёт ПОСЛЕ определения const Audit (indexOf('const Audit') < indexOf("serviceWorker.register('./sw.js')")).
   Что ломается: офлайн-fallback и порядок регистрации (Audit нужен до register) — единственный автоматический пин §8 SW-контракта.

## sheets-ui.test.js

Given/When те же.
Then:
1. index.html не импортирует sheets.js напрямую: doesNotMatch /['"]\.\/js\/sheets\.js['"]/ и doesNotMatch /sheets\.js/.
2. футер: версия из package.json (не v0.4), без счётчика «NN тестов» (doesNotMatch /\d+ тестов/; не contains 'тестов').
Что ломается: тот же дрейф — stale-assert превращает gate в ложный красный и учит не верить ему; прямое утверждение v0.4 десинхронизирует ML-13.

## Out of scope
www/* (код не меняется), test/app.test.js и пины B-серии (не ослабляются), серия из 6 fail вне pwa/sheets-ui отсутствует — воротами является 0 fail в этих двух файлах и отсутствие новых fail в полном suite.