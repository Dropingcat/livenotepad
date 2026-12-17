# guardian-ml-finish · design

## Архитектура проводки (T1)

`www/js/app.js` — единственная точка интеграции. Импорты:
- `guardian-templates.js`: `pickPhrase`, `renderTemplate`, `ROLE_STYLES`, `timeOfDay`, `truncateNote`, `pluralRu`
- `guardian-memory.js`: `emptyMemory`, `recordReaction`, `addFavorite`, `loadMemory`, `saveMemory`
- `guardian-digest.js`: `computeDailyDigest`
- `guardian-llm.js`: `resolveKey`, `buildPayload`, `fetchGuardianReply`, `KEY_FILE_GLOBAL`
- `guardian-key.js`: `GUARDIAN_KEY_B64`

`showGirl()`:
1. `digest = computeDailyDigest(state.notes, {now})`
2. `tpl = pickPhrase({role: state.guardian, rng: Math.random, history: state.guardianHistory (последние 2), favorites: state.guardianMemory.favorites})`
3. `text = renderTemplate(tpl, {branch: digest.topBranch || '', count: digest.added, plural: pluralRu(digest.added), time: timeOfDay(now), note: truncateNote(удаляемая заметка)})`
4. Показ пузырька с `text`. LLM-ветка: если `resolveKey(null, GUARDIAN_KEY_B64)` не null И `navigator.onLine !== false` → `fetchGuardianReply({payload: buildPayload({role, digest, time, locale:'ru'}), key, fetchImpl: fetch, storage: window.localStorage, offline: navigator.onLine === false})`; строка → подменить пузырёк при приходе (≤2 с), null → оставить шаблон.

Реакции:
- `#girlUndo` клик → `recordReaction(mem, {type:'accepted', phraseId, ts})`
- `hideGirl` по таймеру → `type:'dismissed'`
- показ → `type:'shown'`
- `saveMemory(window.localStorage, mem)` → `state.guardianMemory = mem`

Инициализация: `state.guardianMemory = loadMemory(window.localStorage)`.

## Приоритет (T2)

- `comparePriority(a, b)` — сортировка `open`/`allOpen`; tie-break: `note.createdAt` (старое выше).
- `markerFor(importance)` → m0 (2px) / m1 (3px) / m2 (4px) / m3 (5px); цвет — `branchStyleFn` оттенок ветки, просрочка → `--overdue`.
- Меню заметки: три пункта (↑↑ / ↑ / обычное) → `note.importance = 0|1|2` + `DB.putNote` + аудит.

## Счётчики (T3)

- `postpone`: при сохранении правки `dueAt` с `newDue > oldDue` → `note.postponeCount = bumpPostpone(note.postponeCount)` + запись `priority_metric` с `clientEventId`.
- `stall_eval`: раз в сутки на ветку, dedupe по `clientEventId`.
- `state.salienceStats` персистится в localStorage (`load` при старте, `save` при изменении).

## FLIP + контраст (T4)

- `toggleCapsule`: measure → invert → play; длительность `resolveFlipDuration()` = 200 мс (токен `--flip-ms`).
- `test/helpers/contrast.js`: `oklchToSrgb` → WCAG ratio; тест 5 палитр × 5 веток ≥ 3:1.

## Версии

- `package.json` → 0.6.0
- `www/js/constants.js` → `APP_VERSION = 'v0.60'`
- `www/sw.js` → `CACHE = CACHE_PREFIX + 'v0.60'`
- `scripts/sync-version.mjs .` — единый источник, ASSETS из фактического www/js/*.js (52 файла).

## Документация

- `ARCHITECTURE.md` (корень — единственный источник): 52 модуля, раздел Guardian & LLM channel (opt-in, ключ runtime>файл, локальный прокси, CORS text/plain, таймаут 2 с, кэш, только агрегаты), «no network API» → «сеть только для опционального LLM-канала».
- `docs/ARCHITECTURE.md` — короткий указатель на корневой (одна ссылка + предупреждение).
- `DESIGN.md` — токены `--surface/--text/--border/--label-mix/--mood-from/--mood-to/--flip-ms`, палитры 5, `.note-marker` m0–m3, свайп-подложка, hint ⋮, reduced-motion, FLIP 200 мс.
- `docs/RELEASE.md` — runbook gh-pages + guardian-key + ротация ключа после публичной выкладки.
- `docs/CHANGELOG.md` — 2026-12-16 v0.60 сверху, v0.51–0.54 кратко.
- `PROGRESS.md` — раздел «сейчас»: M0…T4, статусы.