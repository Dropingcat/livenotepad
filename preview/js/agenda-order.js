const DAY_NAMES = ['в воскресенье', 'в понедельник', 'во вторник', 'в среду', 'в четверг', 'в пятницу', 'в субботу']

function pad2(v) { return v < 10 ? '0' + v : String(v) }

function localMidnight(ms) {
  const d = new Date(ms)
  return new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime()
}

function dueSpan(n, nowMidnight) {
  let dueMs = null
  if (n.dueAt != null) dueMs = n.dueAt
  else if (n.dueDate != null && n.dueSource === 'CONDITION') {
    const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(n.dueDate)
    if (m) dueMs = new Date(+m[1], +m[2] - 1, +m[3]).getTime()
  }
  if (dueMs == null) return null
  const diff = Math.round((localMidnight(dueMs) - nowMidnight) / 86400000)
  const d = new Date(dueMs)
  if (diff === 0) return n.dueAt != null ? 'сегодня к ' + pad2(d.getHours()) + ':' + pad2(d.getMinutes()) : 'сегодня'
  if (diff === 1) return 'завтра'
  if (diff >= 2 && diff <= 7) return DAY_NAMES[d.getDay()]
  if (diff < 0) return 'просрочено'
  return pad2(d.getDate()) + '.' + pad2(d.getMonth() + 1)
}

export function hasAgendaDue(n) {
  return n.dueAt != null || (n.dueDate != null && n.dueSource === 'CONDITION')
}

function lexical(a, b) {
  return a < b ? -1 : a > b ? 1 : 0
}

export function compareDue(a, b) {
  return Number(a.dueAt == null) - Number(b.dueAt == null)
    || lexical(a.dueAt ?? a.dueDate, b.dueAt ?? b.dueDate)
    || (a.createdAt ?? 0) - (b.createdAt ?? 0)
    || lexical(String(a.id), String(b.id))
}

export function rankAgenda(notes, now) {
  const active = (notes || []).filter(n => n && n.completedAt === null && n.deletedAt === null)
  const reasons = {}
  const spans = {}
  const nowMidnight = localMidnight(now)

  const due = []
  const marked = []
  const rest = []

  for (const n of active) {
    if (hasAgendaDue(n)) {
      due.push(n)
      reasons[n.id] = n.dueAt != null ? 'due-date' : 'due-condition'
      spans[n.id] = dueSpan(n, nowMidnight)
    } else if (n.importance > 0) {
      marked.push(n)
      reasons[n.id] = 'marked'
    } else {
      rest.push(n)
    }
  }

  due.sort(compareDue)
  const order = [...due, ...marked, ...rest].map(n => n.id)
  return { order, reasons, spans }
}
