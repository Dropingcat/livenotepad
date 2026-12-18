// Narrow textual tripwires, NOT an AST or proof of purity; see README.
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {resolve} from 'node:path';
const root=resolve(process.env.LN_ROOT||process.cwd());
const phase=Number(process.argv[2]);
assert.ok([1,2,3,4].includes(phase),'usage: node scripts/refactor/check-static.mjs 1|2|3|4');
const read=p=>readFile(resolve(root,p),'utf8');
const app=await read('www/js/app.js');
if(phase>=1){
  await read('www/js/bootstrap.js');
  assert.doesNotMatch(app,/\bwindow\s*\.\s*localStorage\b/,'use safe storage adapter');
  assert.doesNotMatch(app,/livenotepad\.repairSeen/,'migration marker must be DB-owned');
  assert.doesNotMatch(app,/\uFFFD/,'inspect replacement character');
}
if(phase>=2){const sheets=await read('www/js/sheets.js');assert.match(sheets,/SHEET_MAIN\s*=\s*['"]main['"]/);}
if(phase>=3){
  await read('www/js/runtime/state-store.js');await read('www/js/storage/maintenance.js');
  const renderer=await read('www/js/ui/renderer.js');
  assert.doesNotMatch(renderer,/\b(?:appendSalienceSample|updateArm)\s*\(|\beventsCount\s*(?:\+\+|\+=|=(?!=))/);
  const baseline=Number(process.env.LN_BASELINE_APP_LINES);
  if(baseline>0) console.log(`app.js LOC reduction: ${((1-app.split('\n').length/baseline)*100).toFixed(1)}% (informational)`);
}
if(phase>=4){
  const html=await read('www/index.html');
  assert.doesNotMatch(html,/serviceWorker\s*\.\s*register\s*\(/);
  assert.doesNotMatch(app,/serviceWorker\s*\.\s*register\s*\(/);
  await read('www/js/platform/sw-manager.js');
  const pkg=JSON.parse(await read('package.json')), mf=JSON.parse(await read('www/manifest.json'));
  const normalize=v=>{const s=String(v).replace(/^v/,'');return s.match(/^0\.\d\d$/)?`0.${s[2]}.${s[3]}`:s;};
  const title=html.match(/<title>[^<]*?\bv?(\d+\.\d+(?:\.\d+)?)\s*<\/title>/i)?.[1];
  const js=app.match(/APP_VERSION\s*=\s*['"]v?([^'"]+)['"]/)?.[1];
  assert.ok(title&&js&&mf.version,'missing version fields; adapt explicit release format if necessary');
  for(const v of [title,js,mf.version]) assert.equal(normalize(v),normalize(pkg.version));
}
console.log(`Static tripwires P1..P${phase} passed`);
