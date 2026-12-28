import test from 'node:test';
import assert from 'node:assert/strict';
import {TIMEOUT_MS,buildCloudRequest} from '../www/js/guardian-llm.js';
test('E5 foreground and prefetch use explicit profile and canonical timeout',()=>{
 assert.equal(TIMEOUT_MS,6500);
 const body=JSON.parse(buildCloudRequest({role:'neya'},'fake',{model:'test/model',temperature:0}).body);
 assert.equal(body.model,'test/model');
 assert.equal(body.temperature,0);
});
