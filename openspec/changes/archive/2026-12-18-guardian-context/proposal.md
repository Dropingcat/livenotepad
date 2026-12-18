# Proposal: guardian-context

## Why

Роль хранителя была жёсткой: один и тот же тон в любое время и при любой тревоге, а в LLM уходил только дневной дайджест (счётчики и ветки). Фразы получались «хокку про вечер», но без реакции на серию дней, старую просрочку и любимую ветку.

## What Changes

- `ROLE_REGISTERS`: у каждой роли четыре регистра — утро, день, вечер, забота (concern при просрочке ≥2 дней); `pickRegister` выбирает по времени и тревоге.
- `computeGuardianContext` (guardian-digest): серия дней с завершёнными, завершено за неделю, любимая ветка недели, возраст самой старой просрочки — только агрегаты, тексты заметок не участвуют.
- Промпт получает контекст и разрешает упомянуть **один** факт; payload несёт `streakDays/maxOverdueDays/weekCompleted/favoriteBranch`.
- Тесты: регистры (фиксированное время), контекст в промпте, корректность агрегатов, приватность payload.

## Impact

- Affected specs: `guardian` (регистры роли, агрегатный контекст)
- Affected code: `www/js/guardian-llm.js`, `www/js/guardian-digest.js`, `www/js/app.js`, `test/guardian-batch4.test.js`
