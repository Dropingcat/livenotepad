const KINDS = new Set(['created', 'closed', 'reopened']);

function isTime(v) {
  return typeof v === 'number' && Number.isFinite(v);
}

function notDeleted(note) {
  return !note.deleted && note.deletedAt == null;
}

function localMidnight(ms) {
  const d = new Date(ms);
  return new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime();
}

function buildEvents(note) {
  const events = [];
  if (isTime(note.createdAt)) events.push({ at: note.createdAt, kind: 'created' });
  if (isTime(note.completedAt)) events.push({ at: note.completedAt, kind: 'closed' });
  if (Array.isArray(note.dayEvents)) {
    for (const e of note.dayEvents) {
      if (e && isTime(e.at) && KINDS.has(e.kind)) events.push({ at: e.at, kind: e.kind });
    }
  }
  const seen = new Set();
  const out = [];
  for (const e of events) {
    const key = e.at + '\u0000' + e.kind;
    if (!seen.has(key)) {
      seen.add(key);
      out.push(e);
    }
  }
  return out;
}

export function dayIndex(notes, now) {
  const history = new Map();
  const flow = new Map();
  const overdue = [];
  const undated = [];

  const today = localMidnight(isTime(now) ? now : Date.now());

  for (const note of notes) {
    if (!notDeleted(note)) continue;

    const events = buildEvents(note);
    if (events.length > 0) {
      const byDay = new Map();
      for (const e of events) {
        const day = localMidnight(e.at);
        if (!byDay.has(day)) byDay.set(day, []);
        byDay.get(day).push(e);
      }
      for (const [day, evs] of byDay) {
        evs.sort((a, b) => b.at - a.at);
        if (!history.has(day)) history.set(day, []);
        history.get(day).push({ note, events: evs });
      }
    }

    if (note.completedAt == null) {
      if (!isTime(note.dueAt)) {
        undated.push(note);
      } else {
        const dueDay = localMidnight(note.dueAt);
        if (dueDay < today) overdue.push(note);
        else {
          if (!flow.has(dueDay)) flow.set(dueDay, []);
          flow.get(dueDay).push(note);
        }
      }
    }
  }

  for (const rows of history.values()) {
    rows.sort((a, b) => {
      if (a.events[0].at !== b.events[0].at) return b.events[0].at - a.events[0].at;
      return a.note.id < b.note.id ? -1 : a.note.id > b.note.id ? 1 : 0;
    });
  }

  return { history, flow, overdue, undated };
}

export function shiftMonth(ms, delta) {
  const d = new Date(ms);
  const day = d.getDate();
  const y = d.getFullYear();
  const m = d.getMonth() + delta;
  const last = new Date(y, m + 1, 0).getDate();
  const target = new Date(y, m, Math.min(day, last), d.getHours(), d.getMinutes(), d.getSeconds(), d.getMilliseconds());
  return target.getTime();
}

export function periodStats(index, start, end, {openOnly=false}={}) {
  const notes = new Map();
  for (const rows of index.history.values()) for (const row of rows) notes.set(row.note.id, row.note);
  for (const list of index.flow.values()) for (const note of list) notes.set(note.id, note);
  for (const note of index.overdue) notes.set(note.id, note);
  for (const note of index.undated) notes.set(note.id, note);

  const inRange = (v) => isTime(v) && localMidnight(v) >= start && localMidnight(v) <= end;

  const created = new Set();
  const closed = new Set();
  const planned = new Set();
  const unique = new Set();

  for (const note of notes.values()) {
    if (inRange(note.createdAt)) { created.add(note.id); unique.add(note.id); }
    if (inRange(note.completedAt)) { closed.add(note.id); unique.add(note.id); }
    for(const {at,kind} of buildEvents(note)) {
      if (!inRange(at)) continue;
      unique.add(note.id);
      if (kind==='closed') closed.add(note.id);
      if (kind==='created') created.add(note.id);
    }
    if ((!openOnly || note.completedAt==null) && inRange(note.dueAt)) { planned.add(note.id); unique.add(note.id); }
  }

  const branches = {};
  for (const id of unique) {
    const branch = notes.get(id).branch;
    if (branch != null) branches[branch] = (branches[branch] || 0) + 1;
  }

  return { unique: unique.size, created: created.size, closed: closed.size, planned: planned.size, branches };
}
