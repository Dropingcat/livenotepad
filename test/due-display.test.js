import assert from 'node:assert/strict'
import test from 'node:test'
import { DueParser } from '../www/js/due-parser.js'
import { formatDue } from '../www/js/time.js'
import { rankAgenda } from '../www/js/agenda-order.js'

const now = new Date(2026, 11, 23, 10).getTime()
for (const [text, label] of [
  ['записаться к зубу в пятницу', 'Послезавтра'],
  ['дочитать отчёт завтра в 11', 'Завтра к 11:00'],
  ['позвонить маме до 20', 'Сегодня к 20:00'],
]) test(text, () => assert.equal(formatDue(DueParser.parse(text, now).dueAt, now), label))

test('год, полночь и форма дня недели', () => {
  assert.equal(formatDue(new Date(2027, 0, 5, 0).getTime(), now), '5 января 2027 к 00:00')
  assert.equal(formatDue(now, now + 86400000), 'Вчера к 10:00')
  for (const [offset, expected] of [[2,'в пятницу'], [3,'в субботу'], [6,'во вторник'], [7,'в среду']]) {
    const row = {id:'n', dueAt:now + offset * 86400000, completedAt:null, deletedAt:null}
    assert.equal(rankAgenda([row], now).spans.n, expected)
  }
})

test('календарные даты и время по местным часам', () => {
  for (const text of ['врач 05.01.2027 в 9:30','врач до 05.01 в 9:30','врач 5 января в 9:30'])
    assert.equal(DueParser.parse(text, now)?.dueAt, new Date(2027,0,5,9,30).getTime())
  assert.equal(DueParser.parse('31.02.2027 в 10', now), null)
  assert.equal(DueParser.parse('версия 1.2.3', now), null)
  assert.equal(DueParser.parse('29.02.2028', now).dueAt,new Date(2028,1,29,23,59).getTime())
})
import {reminderStatus, syncReminders} from '../www/js/capacitor.js'

test('напоминания только по просьбе и с указанным временем',()=>{
  assert.equal(reminderStatus('напомни завтра в 11',now+60000,now),'ready')
  assert.equal(reminderStatus('не напоминай завтра в 11',now+60000,now),'')
  assert.equal(reminderStatus('не напомни в 11',now+60000,now),'')
  assert.equal(reminderStatus('завтра в 11',now+60000,now),'')
  assert.match(reminderStatus('напомни завтра',new Date(2026,11,24,23,59).getTime(),now),/время/)
  assert.match(reminderStatus('напомни в 9',now-60000,now),/прошёл/)
})

test('планирование, перенос, закрытие и удаление без повторов и чужих отмен',async()=>{
  let pending=[{id:1000}]
  let requests=0
  const plugin={
    getPending:async()=>({notifications:pending}),
    cancel:async({notifications})=>{ pending=pending.filter(n=>!notifications.some(c=>c.id===n.id)) },
    checkPermissions:async()=>({display:'granted'}),
    schedule:async({notifications})=>{requests++;pending.push(...notifications)}
  }
  const note={id:'n',text:'Напомни врачу в 11',dueAt:now+3600000}
  const sync=()=>syncReminders([note],plugin,now)
  await sync()
  await sync()
  assert.equal(requests,1)
  assert.equal(pending[1].schedule.at,new Date(note.dueAt).toISOString())
  note.dueAt+=60000
  await sync()
  assert.equal(pending.length,2)
  assert.equal(pending[1].extra.dueAt,note.dueAt)
  note.completedAt=now
  await sync()
  assert.deepEqual(pending,[{id:1000}])
  note.completedAt=null
  await sync()
  note.deletedAt=now
  await sync()
  assert.deepEqual(pending,[{id:1000}])
})

test('отказ в разрешении не оставляет старый будильник и не создаёт новый',async()=>{
  const cancelled=[]
  const plugin={
    getPending:async()=>({notifications:[{id:2,extra:{notebookId:'old'}}]}),
    cancel:async({notifications})=>cancelled.push(...notifications),
    checkPermissions:async()=>({display:'denied'}),
    schedule:async()=>assert.fail('Уведомление без разрешения')
  }
  await syncReminders([{id:'n',text:'Напомни в 12',dueAt:now+7200000}],plugin,now)
  assert.deepEqual(cancelled,[{id:2}])
})
