export const now = Date.parse('2026-12-21T12:00:00+03:00')
const hour = 3600000

function note(id, branch, hoursAgo, fields = {}) {
  return {
    id, text: id, branch, createdAt: now - hoursAgo * hour,
    branchSource: 'SEED', branchConfidence: 1, matchedToken: null,
    completedAt: null, deletedAt: null, reopenedAt: null,
    dueAt: null, dueSource: fields.dueAt ? 'PARSED' : 'NONE',
    dueConfidence: fields.dueAt ? 1 : 0, importance: 0,
    correctionCount: 0, context: null, schemaVersion: 3, ...fields
  }
}

export const notes = [
  note('d-marked', 'byt', 4, { importance: 2 }),
  note('b-done-today', 'rabota', 7, { completedAt: now - hour }),
  note('g-shared-today', 'rabota', 5, { dueAt: now + 5 * hour }),
  note('i-trash-yesterday', 'byt', 34, { deletedAt: now - 24 * hour }),
  note('a-undated', 'byt', 30),
  note('c-done-yesterday', 'rabota', 32, { completedAt: now - 23 * hour }),
  note('f-separate-today', 'byt', 2, { dueAt: now + 3 * hour }),
  note('e-shared-overdue', 'rabota', 8, { dueAt: now - 2 * hour }),
  note('h-trash-today', 'byt', 6, { deletedAt: now - 3 * hour })
]

export const entities = ['e-shared-overdue', 'g-shared-today'].map(noteId => ({
  noteId, entities: ['shared'], ts: now
}))

export const expected = {
  stored: ['a-undated', 'b-done-today', 'c-done-yesterday', 'd-marked',
    'e-shared-overdue', 'f-separate-today', 'g-shared-today', 'h-trash-today', 'i-trash-yesterday'],
  live: ['a-undated', 'b-done-today', 'd-marked', 'e-shared-overdue', 'f-separate-today', 'g-shared-today'],
  agenda: ['e-shared-overdue', 'f-separate-today', 'g-shared-today', 'd-marked', 'a-undated'],
  sheet: ['f-separate-today', 'g-shared-today', 'd-marked', 'a-undated'],
  overdue: ['e-shared-overdue'],
  done: ['b-done-today'],
  trash: ['h-trash-today'],
  digest: ['e-shared-overdue', 'g-shared-today']
}
