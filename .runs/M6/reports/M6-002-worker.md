# M6-002 — Нативная интеграция (рабочий отчёт)

**Дата:** 2026-11-27  
**Статус:** DONE  

## Изменённые файлы (3)

| Файл | Изменение |
|------|-----------|
| `www/js/capacitor.js` | Добавлена `scheduleOverdueCheck(notes)` — планирует LocalNotifications для просроченных заметок (макс. 5, через 1 сек) |
| `www/index.html` | 1. Пункт «Поделиться» после «Изменить текст» в `openBranchMenu`.<br>2. Обработчик `data-action="share"` → `shareNote(note.text)`.<br>3. Haptics: `hapticLight()` при `toggleNote`, `hapticSuccess()` при `deleteNote`/`restoreNote`.<br>4. Импорт всех capacitor-функций в init-блок, сохранение в `window.__*`.<br>5. Вызов `scheduleOverdueCheck(state.notes)` после `initCapacitor()`. |
| `www/sw.js` | Добавлен `./js/capacitor.js` в ASSETS (чинил тест #353). |

## Проверки

| Проверка | Результат |
|----------|-----------|
| `node --check www/js/capacitor.js` | OK (без вывода) |
| `npm test` | **362 pass, 0 fail** |

## Финальное

**WROTE M6-002: 3 файла. npm test: fail 0.**