import { describe, it } from 'node:test'
import assert from 'node:assert/strict'
import { rankAgenda } from '../www/js/agenda-order.js'

const NOW = 1797700000000
const note = (id, f = {}) => ({ id, text: f.text || '', createdAt: f.createdAt ?? NOW, completedAt: f.completedAt ?? null, deletedAt: f.deletedAt ?? null, dueAt: f.dueAt ?? null, dueDate: f.dueDate ?? null, dueSource: f.dueSource ?? 'NONE', importance: f.importance ?? 0, branch: f.branch || '' })

describe('rankAgenda', () => {
  const f = { dc: note('due-condition', { dueDate: '2026-12-20', dueSource: 'CONDITION' }), dd: note('due-date', { dueAt: NOW + 3600000 }), mk: note('marked', { importance: 1 }), r1: note('rest-one', {}), r2: note('rest-two', {}), done: note('done', { completedAt: NOW - 86400000 }), del: note('deleted', { deletedAt: NOW - 86400000 }) }
  const input = [f.dc, f.dd, f.mk, f.r1, f.r2, f.done, f.del]
  const result = rankAgenda(input, NOW)
  it('order', () => {
    assert.deepStrictEqual(result.order, ['due-date', 'due-condition', 'marked', 'rest-one', 'rest-two'])
    assert.ok(!result.order.includes('done') && !result.order.includes('deleted'))
    assert.deepStrictEqual(result.order.slice(3), ['rest-one', 'rest-two'])
  })
  it('orders deadlines by type, time, creation and id without disturbing other groups', () => {
    const rows = Object.freeze([
      note('c2', {dueDate:'2026-12-19', dueSource:'CONDITION'}),
      note('tomorrow', {dueAt:NOW+86400000, createdAt:1}),
      note('z'), note('m2', {importance:1}), note('todayB', {dueAt:NOW}),
      note('c1', {dueDate:'2026-12-18', dueSource:'CONDITION'}),
      note('todayA', {dueAt:NOW}), note('a'), note('m1', {importance:2}),
      note('yesterday', {dueAt:NOW-86400000}), note('todayZ', {dueAt:NOW, createdAt:2})
    ])
    const due = ['yesterday','todayZ','todayA','todayB','tomorrow','c1','c2']
    assert.deepEqual(rankAgenda(rows, NOW).order, [...due,'m2','m1','z','a'])
    assert.deepEqual(rankAgenda([...rows].reverse(), NOW).order, [...due,'m1','m2','a','z'])
  })
  it('reasons', () => assert.deepStrictEqual(result.reasons, { 'due-condition': 'due-condition', 'due-date': 'due-date', marked: 'marked' }))
  it('spans', () => {
    const now = new Date(2026, 5, 15, 12).getTime()
    const dayNames = ['воскресенье', 'понедельник', 'вторник', 'среда', 'четверг', 'пятница', 'суббота']
    const s = (id, f = {}) => note(id, f)
    const dueToday17 = s('due-today-17', { dueAt: new Date(2026, 5, 15, 17).getTime() })
    const dueTomorrow9 = s('due-tomorrow-9', { dueAt: new Date(2026, 5, 16, 9).getTime() })
    const dueFri9 = s('due-fri-9', { dueAt: new Date(2026, 5, 18, 9).getTime() })
    const cond = s('due-condition-span', { dueDate: '2026-06-16', dueSource: 'CONDITION' })
    const mk = s('marked-span', { importance: 1 })
    const rest = s('rest-span', {})
    const r = rankAgenda([dueToday17, dueTomorrow9, dueFri9, cond, mk, rest], now)
    const expected = {
      'due-today-17': 'сегодня к 17:00',
      'due-tomorrow-9': 'завтра',
      'due-fri-9': 'в ' + dayNames[new Date(2026, 5, 18).getDay()],
      'due-condition-span': 'завтра'
    }
    assert.deepStrictEqual(r.spans, expected)
  })
})
