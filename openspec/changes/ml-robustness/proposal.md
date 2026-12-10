# Proposal: ml-robustness

Исследовать ML-блоки «Живого блокнота» на возможные улучшения, мутабельные формы и отказы.
Не новый алгоритм и не изменение поведения — инвентаризация + укрепление: перечислить каждую
экспортируемую функцию 8 ML-модулей, которая мутирует аргументы/хранилище/глобал; перечислить
каждый отказ, который модуль реально может произвести (NaN/Infinity, пустые массивы, битый JSON
в `livenotepad.mlConfig` / `livenotepad.bandit` / `livenotepad.trainingLog`, отсутствующее хранилище,
`eventsCount < minEvents`, `totalOpen = 0`, «arm not found», «ctx missing», «alpha не в ALPHA_ARMS»,
seed не конечный, `openCount <= 0`, `surfacedCount > openCount`); закрепить каждый инвариант тестом,
где его сейчас нет. Если отказ нельзя закрепить тестом без изменения поведения — записать решение
(concept в megamemory), а не менять код.

## What is reused
- `www/js/ml-config.js` — `ML_DEFAULTS` (16 ключей, `version:1`), `ML_BOUNDS` (клип каждого ключа),
  `clampConfigValue` (не-число → дефолт, неизвестный ключ → как есть), `resolveConfig`
  (оверрайды клипаются), `loadConfig`/`saveConfig` (битый JSON → дефолт), `getConfigValue`.
- `www/js/bandit-policy.js` — UCB1 по рукам `[0.02,0.05,0.08,0.12,0.2]`, контексты cold/warm/hot
  по `eventsCount` (`contextKey`), `chooseArm`/`updateArm` без мутаций входа (`cloneBandit`),
  холодный старт берёт первую руку и конечный UCB-пол (`max(n,1)`), гейт `bandit.minEvents=100`
  (ниже него alpha берётся из конфига — поведение ровно v0.47).
- `www/js/adaptive-state.js` — `clip01`/`sigmoid`, `updateSStruct` (EMA + decay; cold-start
  возвращает `prior` при `eventsCount < minEvents`), `computeCTension`, `computeSalience`.
- `www/js/ml-calibration.js` — `appendSalienceSample` (кап `SALIENCE_STATS_MAX=200`),
  `shouldRecalibrate` (интервал 20 событий, false на не-конечных), `calibrateThetaSurface`
  (шаг 0.1, цель 0.3), `calibrateAlpha` (цель stdDev 0.03), инвариант «samples < minSamples
  или totalOpen=0 → config не меняется», `computeCalibration` не мутирует входы (строит nextConfig).
- `www/js/synthetic-events.js` — seeded `mulberry32`, `asymmetricReward` (bonus 0.6, noise 0.3),
  `runSyntheticBandit` (предзасеянный контекст `warm`, 1 наблюдение/руку, детерминизм по seed).
- `www/js/training-audit.js` — append-only `livenotepad.trainingLog`, кап 5000, битый JSON → `[]`.
- `www/js/service-monitor.js` — `buildMonitorData`, `buildSparklinePath` (SVG, без библиотек).
- `www/js/context-mood.js` — `tokenize`/`computeFeatures`/`computeMood` → `moodToOKLCH` →
  `cssVarsForMood` (перекрашивание акцента из содержимого).
- Гейт: `node --test test\*.test.js` = 613 тестов (из вывода `node --test`, не из памяти);
  4 красных — `index.html` content drift, вне ML-контура; контур ML обязан остаться 610 pass.

## Tasks
1. [ ] Map mutable forms across the 8 ML modules — fullstack-engineer.build — depends_on: [] — touches: www/js/ml-config.js, www/js/bandit-policy.js, www/js/adaptive-state.js, www/js/ml-calibration.js, www/js/synthetic-events.js, www/js/training-audit.js, www/js/service-monitor.js, www/js/context-mood.js
2. [ ] Failure-mode inventory (отказы → поведение → штифтующий тест) — qa-engineer.build — depends_on: [1] — touches: те же 8 модулей + test/*.test.js
3. [ ] Cold-start sentinel proof (chooseArm после updateArm на cold — конечный score, не sentinel) — qa-engineer.build — depends_on: [1] — touches: www/js/bandit-policy.js, test/bandit-policy.test.js
4. [ ] Calibration invariant under mutation (deep-copy входов, computeCalibration не мутирует) — qa-engineer.fast — depends_on: [2] — touches: www/js/ml-calibration.js, test/ml-calibration.test.js
5. [ ] Config drift guard (loadConfig с thetaSurface 9.9 → клип 3.0; документировать bypass) — backend-engineer.build — depends_on: [2] — touches: www/js/ml-config.js, test/ml-config.test.js
6. [ ] Bandit engagement visibility (buildMonitorData получает banditEngaged + banditEventsRemaining; UI вкладки «Обучение» их читает) — fullstack-engineer.build — depends_on: [3] — touches: www/js/service-monitor.js, test/service-monitor.test.js
7. [ ] Asymmetric reward convergence floor (холодный контекст без pre-seed, exploration 0.5, N=400) — qa-engineer.build — depends_on: [3] — touches: www/js/synthetic-events.js, test/synthetic-events.test.js
8. [ ] Findings decision (megamemory concept ml-robustness-findings; код не меняется, если GAP нельзя закрепить тестом без изменения поведения) — fullstack-engineer.plan — depends_on: [4,5,6,7] — touches: .megamemory/ (concept), без правки кода

## Out of scope
- Никакого нового алгоритма (Thompson, reward shaping) — это укрепление, не метод.
- `bandit.minEvents` (100) и `ALPHA_ARMS` не меняются — это поведенческое решение, не robustness.
- Инлайн-модуль `index.html` (TD-DEV-2 half 3) — отдельный change.
- APK / extension-host — отдельный канал.

## Total
8 задач; специалисты: qa-engineer.build ×4, backend-engineer.build ×1, fullstack-engineer.build ×2,
fullstack-engineer.plan ×1. `fullstack-engineer` — fallback, но здесь каждый task имеет специалиста;
0 аннотаций `build`/`plan` (первичные пользователя).