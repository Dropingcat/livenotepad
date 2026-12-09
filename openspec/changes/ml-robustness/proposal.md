# Proposal: ml-robustness

Исследовать ML-блоки «Живого блокнота» на возможные улучшения, мутабельные формы и отказы.
Не новый алгоритм и не изменение поведения — инвентаризация + укрепление: перечислить каждую
экспортируемую функцию 8 ML-модулей, которая мутирует аргументы/хранилище/глобал; перечислить
каждый отказ, который модуль реально может произвести (NaN/Infinity, пустые массивы, битый JSON
в livenotepad.mlConfig / livenotepad.bandit / livenotepad.trainingLog, отсутствующее хранилище,
eventsCount<minEvents, totalOpen=0, arm not found, ctx missing, alpha не в ALPHA_ARMS,
seed не конечный, openCount<=0, surfacedCount>openCount); закрепить каждый инвариант тестом,
где его сейчас нет. Если отказ нельзя закрепить без изменения поведения — записать решение
(concept в megamemory), а не менять код.

## What is reused
- www/js/ml-config.js — ML_DEFAULTS (16 ключей, version:1), ML_BOUNDS, clampConfigValue (не-число → дефолт, неизвестный ключ → как есть), resolveConfig (оверрайды клипаются), loadConfig/saveConfig (битый JSON → дефолт), getConfigValue.
- www/js/bandit-policy.js — UCB1, ALPHA_ARMS [0.02,0.05,0.08,0.12,0.2], contextKey cold/warm/hot (<30/30-99/100+), холодный sentinel Infinity только при ctx.total===0, гейт bandit.minEvents=100 (ниже — alpha из конфига = поведение v0.47).
- www/js/adaptive-state.js — clip01, sigmoid, updateSStruct (EMA + decay; cold-start возвращает prior при eventsCount<minEvents), computeCTension, computeSalience.
- www/js/ml-calibration.js — appendSalienceSample (кап 200), shouldRecalibrate (интервал 20, false на не-конечных), calibrateThetaSurface (шаг 0.1, цель 0.3), calibrateAlpha (цель stdDev 0.03), инвариант: samples<minSamples или totalOpen=0 → config не меняется.
- www/js/synthetic-events.js — seeded mulberry32, asymmetricReward (бонус 0.6, шум 0.3), runSyntheticBandit (предзасеянный контекст warm, 1 наблюдение/руку, детерминизм по seed).
- www/js/training-audit.js — append-only livenotepad.trainingLog, кап 5000, битый JSON → [].
- www/js/service-monitor.js — buildMonitorData, buildSparklinePath (SVG, без библиотек).
- www/js/context-mood.js — tokenize/computeFeatures/computeMood → moodToOKLCH → cssVarsForMood (перекрашивание акцента из содержимого).
- Гейт: node --test test/*.test.js = 613 тестов, 610 pass / 3 fail (3 fail — дрейф контента index.html, вне ML-контура).

## Tasks
1. Map mutable forms — таблица функция → мутирует (аргумент/хранилище/глобал) → есть чистый аналог → тест, который ловит мутацию. fullstack-engineer.
2. Failure-mode inventory — каждый отказ: текущее поведение (return/throw/silent) + штифтующий тест. qa-engineer.
3. Cold-start sentinel proof — проверить, что пресид warm даёт чистый UCB с первого шага; добавить тест: chooseArm после одного updateArm на холодном контексте не возвращает sentinel-руку. qa-engineer.
4. Calibration invariant under mutation — тест: deep-copy входов, computeCalibration, оригиналы не изменились. qa-engineer.
5. Config drift guard — тест: loadConfig(storage) с {thetaSurface: 9.9} возвращает клип, не 9.9; документировать bypass прямого localStorage.setItem как известное ограничение (нет сервера). backend-engineer.
6. Bandit engagement threshold — buildMonitorData получает banditEngaged: boolean; вкладка «Обучение» показывает eventsCount vs minEvents и «bandit: off/on». fullstack-engineer.
7. Asymmetric reward convergence floor — тест: холодный контекст (без пресида) сходится к bestArmIndex при exploration=0.5 в N испытаниях, либо документированный floor. qa-engineer.
8. Findings decision — если задачи 1–7 нашли реальную мутацию/незащищённый отказ, который нельзя закрепить тестом без изменения поведения, записать decision-concept в megamemory с обоснованием; иначе записать «ML contour: no unguarded mutable forms / отказы found; sentinel is engineering fix, not prod-convergence proof». fullstack-engineer.

## Out of scope
- Никакого нового алгоритма (Thompson, reward shaping) — это укрепление, не метод.
- bandit.minEvents (100) и ALPHA_ARMS не меняются — это поведенческое решение, не robustness.
- Инлайн-модуль index.html (TD-DEV-2) — отдельный change.
- APK / extension-host — отдельный канал.

## Total
8 задач; специалисты: qa-engineer ×4, backend-engineer ×1; fullstack-engineer ×3 (fallback — специалиста ml-engineer нет, записано как отсутствующая специализация). 0 аннотаций build/plan (primary пользователя).