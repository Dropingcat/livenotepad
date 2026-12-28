import test from 'node:test'
import assert from 'node:assert/strict'
import { boot } from '../www/js/boot.js'

test('preferences are ready at the first application import',async()=>{
  let ready=false
  await boot(async()=>{await Promise.resolve();ready=true},()=>assert.equal(ready,true))
})
