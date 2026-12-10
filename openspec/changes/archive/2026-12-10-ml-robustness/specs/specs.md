# Specs: ml-robustness

Поведенческие спецификации (Given/When/Then) для задач, которые предстоит закрепить тестом.
Это контракт, а не реализация; реализация не меняет поведение, кроме явно помеченных
«additive» полей (задача 6 — новое read-only поле `banditEngaged`/`banditEventsRemaining`
в `buildMonitorData`, UI читает их, бандит не меняется).

## S1 (task 1) — Mutable-form inventory
Given список экспортов 8 ML-модулей (ml-config, bandit-policy, adaptive-state, ml-calibration,
synthetic-events, training-audit, service-monitor, context-mood).
When для каждой функции определено: мутирует ли она (а) аргумент, (б) хранилище (localStorage),
(в) глобал (window.*).
Then таблица «function → mutates → has pure counterpart → test that catches it» записана в
артефакт задачи; любая функция без теста помечена GAP и переходит в задачу 8 как кандидат
на decision (не на код).

## S2 (task 2) — Failure-mode inventory
Given каждый отказ из списка (NaN/Infinity, пустой массив, битый JSON в трёх ключах,
отсутствующее хранилище, eventsCount<minEvents, totalOpen=0, arm not found, ctx missing,
alpha не в ALPHA_ARMS, seed не конечный, openCount<=0, surfacedCount>openCount).
When функция вызывается с этим отказом.
Then фиксируется фактическое поведение (return/throw/silent) + существующий тест-штифт;
отказ без штифта → GAP → задача 8.

## S3 (task 3) — Cold-start sentinel
Given contextKey(eventsCount) = 'cold' (eventsCount < 30) и ctx.total === 0.
When chooseArm(bandit, 'cold') вызывается до любого updateArm.
Then score холодной руки = Infinity (sentinel), выбирается первая рука — это зафиксировано.
Given тот же контекст после одного updateArm(cold, alpha, reward≠0).
When chooseArm вызывается снова.
Then все руки имеют конечный score; ни одна рука не выбирается только потому, что она первая.
Test: `chooseArm after one updateArm on a previously cold context must not return the sentinel arm`.

## S4 (task 4) — Calibration does not mutate inputs
Given state.mlConfig, opts.salienceStats, opts.history (deep-copied, snapshot taken).
When computeCalibration(state, opts) выполняется.
Then state.mlConfig, opts.salienceStats, opts.history побайтово равны снапшоту;
изменения только в возвращённом { config, changes, theta, alpha }.
Test: deep-copy inputs, run, assert originals unchanged.

## S5 (task 5) — Config drift guard
Given storage с livenotepad.mlConfig = JSON { 'salience.thetaSurface': 9.9 } (валидное, но вне границ [0.5..3.0]).
When loadConfig(storage) выполняется.
Then возвращённое значение 'salience.thetaSurface' === 3.0 (клип), не 9.9.
Known limit (documented, не тест): прямой localStorage.setItem в обход resolveConfig не клипается —
нет сервера, который мог бы нормализовать; это предел архитектуры, записывается в задачу 8.

## S6 (task 6, additive) — Bandit engagement visibility
Given state.eventsCount и ML_DEFAULTS['bandit.minEvents'].
When buildMonitorData(state, opts) выполняется.
Then результат содержит `banditEngaged: boolean` (eventsCount >= minEvents) и
`banditEventsRemaining: number` (max(0, minEvents - eventsCount)).
UI (вкладка «Обучение») читает эти поля и показывает «bandit: off|on» + счётчик до включения.
Поведение бандита не меняется — только read-only поле в мониторе.

## S7 (task 7) — Asymmetric reward convergence floor
Given runSyntheticBandit с холодным контекстом (без pre-seed warm), exploration=0.5,
asymmetricReward (bonus 0.6, noise 0.3), seed фиксирован.
When trials >= N (N подобрать так, чтобы утверждение было стабильным; начать с 400).
Then bestArmIndex выбирается чаще любой другой руки в последней трети испытаний,
ИЛИ фиксируется floor (холодный контекст не сходится без pre-seed) — тогда это decision в задаче 8,
а не изменение алгоритма.

## S8 (task 8) — Findings decision
Given результаты задач 1–7.
When есть GAP, который нельзя закрыть тестом без изменения поведения.
Then записывается decision-concept в megamemory (id: ml-robustness-findings), rationale — почему
не меняется код; если GAP-ов нет — записывается «no unguarded mutable forms / отказы found;
sentinel is engineering fix, not prod-convergence proof».

## Gate (не меняется)
node --test test/*.test.js: 613 pass / 0 fail — 4 fail вне ML-контура (index.html content drift),
ML-часть обязана остаться 610 pass; новые тесты добавляются, существующие не удаляются
и не ослабляются.