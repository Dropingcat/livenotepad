import {test} from 'node:test'
import assert from 'node:assert/strict'
import {reviewDraft} from '../www/js/draft-review.js'

const now = new Date(2026,11,27,10).getTime()
const text = 'Отчёт в последний день года в 11, test@example.org'
const answer = {branch:'rabota',date:'2026-12-31',time:'11:00'}
const response = value=>({ok:true,json:async()=>({choices:[{message:{content:JSON.stringify(value)}}]})})

test('сверка одной строки с маскированием контактов',async()=>{
  const result=await reviewDraft({text,now,key:'test',fetchImpl:async(url,req)=>{
    assert.match(url,/^https:\/\/foundation-models\.api\.cloud\.ru\//)
    assert.equal(req.headers.authorization,'Bearer test')
    assert.ok(!req.body.includes('test@example.org'))
    return response(answer)
  }})
  assert.equal(result.branch,'rabota')
  assert.equal(result.dueAt,new Date(2026,11,31,11).getTime())
})
test('нет ключа, сеть недоступна, ложная дата или произвольная команда',async()=>{
  let calls=0
  const fetchImpl=async()=>{calls++;throw Error('offline')}
  assert.equal(await reviewDraft({text,now,fetchImpl}),null)
  assert.equal(calls,0)
  assert.equal(await reviewDraft({text,key:'test',now,fetchImpl}),null)
  for(const bad of [{branch:'unknown'},{date:'2027-02-29'},{time:'25:00'},{delete:true}]){
    assert.equal(await reviewDraft({text,now,key:'test',fetchImpl:async()=>response({...answer,...bad})}),null)
  }
})

test('просроченный ответ после отмены и отказ сервиса не меняют выбор', async()=>{
  const controller=new AbortController()
  const aborted=await reviewDraft({text,now,key:'test',signal:controller.signal,fetchImpl:async()=>{
    controller.abort()
    return response(answer)
  }})
  assert.equal(aborted,null)
  assert.equal(await reviewDraft({text,now,key:'test',fetchImpl:async()=>({...response(answer),ok:false})}),null)
})
