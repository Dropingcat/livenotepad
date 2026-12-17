# guardian-ml-finish · tasks

- [x] 1.1 Проводка хранителя в www/js/app.js: импорты guardian-templates/memory/digest/llm/key; showGirl через pickPhrase+renderTemplate+computeDailyDigest; история из реакций shown (антиповтор).
- [x] 1.2 Реакции и память: shown/dismissed/accepted → recordReaction + saveMemory; state.guardianMemory при старте.
- [x] 1.3 LLM-ветка: resolveKey(runtime > файл) + fetchGuardianReply (cloud|proxy), fallback на шаблон, кэш/таймаут/PII — только агрегаты.
- [x] 1.4 Приоритет в UI: comparePriority в сортировках, .note-marker m0–m3, меню важности (0..2) с записью importance.
- [x] 1.5 Счётчики: postpone при сдвиге dueAt, stall_eval с суточным dedupe, персист salienceStats.
- [x] 1.6 Движение: FLIP капсул через resolveFlipDuration, reduced-motion → 0.
- [x] 1.7 Приёмки: guardian-batch4/wiring, priority-wiring, postpone-wiring, flip-contrast — зелёные.