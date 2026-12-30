import test from 'node:test';
import assert from 'node:assert/strict';
import * as b from '../www/js/constants.js';
test('E2 branch labels preserve ID, reject duplicates and unsafe markup',()=>{
 const store={setItem(){}};
 const name='а'.repeat(28);
 const id=b.saveLabel(store,'',name);
 assert.ok(b.BRANCH_KEYS.includes(id));
 assert.throws(()=>b.saveLabel(store,'',name));
 assert.throws(()=>b.saveLabel(store,id,'<img>'));
 assert.throws(()=>b.saveLabel(store,id,name+'я'));
 assert.equal(b.saveLabel(store,id,'Моя работа'),id);
 assert.equal(b.BRANCHES[id].name,'Моя работа');
});
