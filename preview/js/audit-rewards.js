// www/js/audit-rewards.js
// Чистый маппинг событий аудита в награды. Без DOM, без IndexedDB.

import { updateSStruct } from './adaptive-state.js';

export const REWARDS = Object.freeze({
  OPEN_BRANCH_SHEET: +0.4,   // открыл лист ветки >5с или добавил туда заметку
  REASSIGN_BRANCH: +0.3,     // вручную переназначил ветку заметке
  UNDO_AUTO_COLLAPSE: -0.5,  // развернул капсулу обратно в течение 30с
  IGNORE_CAPSULE: -0.2,      // игнорирует капсулу, пишет в «Сегодня»
});

export function rewardForEvent(event) {
  if (!event || typeof event.type !== 'string') return 0;
  return REWARDS[event.type] ?? 0;
}

export function shouldCountEvent(event) {
  return rewardForEvent(event) !== 0;
}

// Композиция: чистая, но зависит от updateSStruct (оба модуля чистые).
// state = { S_struct, eventsCount, ... }
export function applyAuditEvent(state, event, opts = {}) {
  const r = rewardForEvent(event);
  if (r === 0) return state;

  const eventsCount = (state.eventsCount ?? 0) + 1;
  const S_struct = updateSStruct(state.S_struct, r, { ...opts, eventsCount });

  return { ...state, S_struct, eventsCount, lastReward: r };
}