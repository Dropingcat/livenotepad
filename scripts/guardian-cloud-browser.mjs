import {withBrowser} from './i0-browser.mjs'
import assert from 'node:assert/strict'
import {setTimeout as delay} from 'node:timers/promises'

await withBrowser(async ({cdp,evaluate:E,url})=>{
  await cdp('Page.enable')
  await cdp('Page.addScriptToEvaluateOnNewDocument',{source:`
    window.calls=[]
    window.fetch=async(url,opts)=>{
      if(!String(url).includes('foundation-models.api.cloud.ru')) throw Error('unexpected')
      const msgs=JSON.parse(opts.body).messages
      calls.push(msgs)
      if(window.fail)return {ok:false}
      const n=calls.length
      if(window.slow)await new Promise(r=>setTimeout(r,700))
      return {ok:true,json:async()=>({choices:[{message:{content:'Облачная фраза '+n}}]})}
    }`})
  await cdp('Page.navigate',{url})
  async function wait(expr){
    for(let i=0;i<100;i++){await delay(60);if(await E('!!('+expr+')'))return}
    throw Error(expr+' '+await E('JSON.stringify([girlName.innerText,guardianSource.innerText,calls.length])'))
  }
  await wait('document.querySelector("#list .note")')
  await E("guardianRhythm.value='quiet';guardianRhythm.dispatchEvent(new Event('change'));assistantToken.value='mock';assistantConnect.click()")
  const switchTo=role=>E("paperGuardian.value='"+role+"';paperGuardian.dispatchEvent(new Event('change'))")
  let n=0
  for(const [role,voice] of Object.entries({neya:'Нея',cat:'Кошка',dog:'Пёс',crow:'Ворона',listik:'Листик',neya2:'Нея'})){
    await switchTo(role.replace('2',''))
    await E('guardianHome.click()')
    await wait("guardianSource.textContent==='Cloud.ru'")
    assert.equal(await E('girlPhrase.textContent'),'Облачная фраза '+ ++n)
    assert.ok(await E('calls.at(-1)[0].content.includes('+JSON.stringify(voice)+')'))
    assert.doesNotMatch(await E('JSON.stringify(calls)'),/позвонить маме|купить молоко/i)
  }
  await switchTo('dog')
  await E('window.slow=true;guardianHome.click()')
  await switchTo('cat')
  await E('window.slow=false;guardianHome.click()')
  await delay(850)
  assert.equal(await E('girlPhrase.textContent'),'Облачная фраза 8')
  await switchTo('listik')
  await E('window.fail=true;guardianHome.click()')
  await wait("guardianSource.textContent.includes('нет ответа')")
  assert.equal(await E('girlThinking.hidden'),true)
  await E('assistantConnect.click();guardianHome.click()')
  assert.equal(await E('guardianSource.textContent'),'Локально')
  await switchTo('off')
  assert.equal(await E('guardianHome.hidden'),true)
  assert.equal(await E('calls.length'),9)
  console.log('Five roles, repeat, late reply, fallback, disconnect, off PASS')
})
