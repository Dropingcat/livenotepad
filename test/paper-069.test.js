import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const html=readFileSync(new URL('../www/index.html',import.meta.url),'utf8');
test('C1 only sticker and view in the toolbar',()=>{
  const bar=html.split('class="header-tools">')[1].split('</div>')[0];
  assert.deepEqual([...bar.matchAll(/id="(.*?)"/g)].map(m=>m[1]),['liftSticker','viewBtn']);
  assert.match(html,/id="historyBtn"[^>]*>[\s\S]*?id="dateSub"/);
});
