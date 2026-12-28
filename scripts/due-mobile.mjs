import assert from 'node:assert/strict'
import {setTimeout as delay} from 'node:timers/promises'
import {withBrowser} from './i0-browser.mjs'

await withBrowser(async ({cdp,evaluate,url})=>{
  await cdp('Page.enable')
  await cdp('Emulation.setTimezoneOverride',{timezoneId:'Europe/Moscow'})
  await cdp('Emulation.setDeviceMetricsOverride',{width:393,height:640,deviceScaleFactor:2,mobile:true})
  await cdp('Page.addScriptToEvaluateOnNewDocument',{source:`
    const now = Date.parse('2026-12-23T10:00:00+03:00')
    window.Date = class extends Date {
      constructor(...args) { super(...(args.length ? args : [now])) }
      static now() { return now }
    }`})
  await cdp('Page.navigate',{url})
  for(let i=0;i<100;i++){
    if(await evaluate('document.querySelectorAll("#list .note-due").length >= 3')) break
    await delay(100)
  }
  const rows = await evaluate(`Array.from(document.querySelectorAll('#list .note')).map(n=>[n.querySelector('.note-text').innerText,n.querySelector('.note-due')?.innerText||''])`)
  console.log(rows)
  for(const [text,label] of [['записаться к зубу в пятницу','Послезавтра'],['дочитать отчёт завтра в 11','Завтра к 11:00'],['позвонить маме до 20','Сегодня к 20:00']]){
    const matching=rows.filter(([s])=>s.startsWith(text))
    assert.equal(matching.length,1)
    assert.equal(matching[0][0].split('\n')[0],text)
    assert.equal(matching[0][1],label)
  }
  assert.equal(await evaluate('document.documentElement.scrollWidth > innerWidth'),false)
})
