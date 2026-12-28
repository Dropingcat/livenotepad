// Дневная сводка для хранителя: счётчики дня, открытые по веткам, верхняя ветка.
// Границы суток — локальные; вход не мутируется.

function dayStartOf(ts) {
  const d = new Date(ts);
  d.setHours(0, 0, 0, 0);
  return d.getTime();
}

function nextDayStartOf(ts) {
  const d = new Date(ts);
  d.setHours(0, 0, 0, 0);
  d.setDate(d.getDate() + 1);
  return d.getTime();
}

function dateKeyOf(ts) {
  const d = new Date(ts);
  const mm = String(d.getMonth() + 1).padStart(2, '0');
  const dd = String(d.getDate()).padStart(2, '0');
  return `${d.getFullYear()}-${mm}-${dd}`;
}

export function computeDailyDigest(notes, { now = Date.now() } = {}) {
  const list = Array.isArray(notes) ? notes : [];
  const start = dayStartOf(now);
  const end = nextDayStartOf(now);
  let added = 0;
  let completed = 0;
  let overdue = 0;
  const byBranch = {};

  for (const n of list) {
    if (!n || typeof n !== 'object' || n.deletedAt != null) continue;
    const created = Number(n.createdAt);
    if (Number.isFinite(created) && created >= start && created < end) added += 1;
    const done = Number(n.completedAt);
    if (n.completedAt != null && Number.isFinite(done) && done >= start && done < end) completed += 1;
    const isOpen = n.completedAt == null;
    if (isOpen) {
      const due = Number(n.dueAt);
      if (n.dueAt != null && Number.isFinite(due) && due < now) overdue += 1;
      const key = n.branch == null ? null : String(n.branch);
      if (key) byBranch[key] = (byBranch[key] || 0) + 1;
    }
  }

  let topBranch = null;
  let topCount = 0;
  for (const key of Object.keys(byBranch).sort()) {
    if (byBranch[key] > topCount) { topCount = byBranch[key]; topBranch = key; }
  }

  return { dateKey: dateKeyOf(now), added, completed, overdue, byBranch, topBranch };
}

// Расширенный контекст: серия дней, просрочка в днях, любимая ветка недели.
// Только агрегаты — тексты заметок сюда не попадают.
export function computeGuardianContext(notes, { now = Date.now() } = {}) {
  const list = Array.isArray(notes) ? notes : [];
  const base = computeDailyDigest(list, { now });
  const DAY = 24 * 3600 * 1000;
  let maxOverdueDays = 0;
  let weekCompleted = 0;
  const completedByBranch = {};
  const daysWithDone = new Set();

  for (const n of list) {
    if (!n || typeof n !== 'object' || n.deletedAt != null) continue;
    const due = Number(n.dueAt);
    if (n.completedAt == null && n.dueAt != null && Number.isFinite(due) && due < now) {
      const days = Math.floor((now - due) / DAY);
      if (days > maxOverdueDays) maxOverdueDays = days;
    }
    if (n.completedAt != null) {
      const done = Number(n.completedAt);
      if (Number.isFinite(done)) {
        daysWithDone.add(new Date(done).toDateString());
        if (done >= now - 7 * DAY && done <= now) {
          weekCompleted += 1;
          const k = n.branch == null ? null : String(n.branch);
          if (k) completedByBranch[k] = (completedByBranch[k] || 0) + 1;
        }
      }
    }
  }

  const favoriteBranch = Object.keys(completedByBranch)
    .sort((a, b) => completedByBranch[b] - completedByBranch[a] || a.localeCompare(b))[0] || null;

  let streakDays = 0;
  let cursor = new Date(now);
  if (!daysWithDone.has(cursor.toDateString())) cursor = new Date(now - DAY);
  while (daysWithDone.has(cursor.toDateString())) {
    streakDays += 1;
    cursor = new Date(cursor.getTime() - DAY);
  }

  return { ...base, maxOverdueDays, weekCompleted, favoriteBranch, streakDays };
}
