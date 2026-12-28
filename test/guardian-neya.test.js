import test from 'node:test';
import assert from 'node:assert/strict';
import { neyaLines, neyaFrame } from '../www/js/guardian-neya.js';
import { TEMPLATES, ROLE_STYLES } from '../www/js/guardian-templates.js';
import { systemPromptFor, pickRegister } from '../www/js/guardian-llm.js';

import { meetNeya, neyaPool } from '../www/js/guardian-neya.js';
import { loadMemory, saveMemory } from '../www/js/guardian-memory.js';

test('Нея узнаёт по разным дням встреч, без серии и без текста заметок', () => {
  const storage = new Map();
  storage.getItem = storage.get.bind(storage);
  storage.setItem = storage.set.bind(storage);
  const visit = day => {
    const memory = loadMemory(storage);
    memory.neya = meetNeya(memory.neya, new Date(2026,11,day,10).getTime());
    saveMemory(storage,memory);
    return loadMemory(storage).neya;
  };
  assert.equal(visit(1).days,1);
  assert.equal(visit(1).days,1);
  assert.equal(visit(4).days,2);
  assert.equal(visit(2).days,2);
  const familiar = visit(6);
  assert.equal(familiar.days,3);
  assert.ok(neyaPool('day',familiar).some(line=>!neyaLines.day.includes(line)));
  for (const d of [7,8,9,10,11]) visit(d);
  const close = visit(12);
  assert.equal(close.days,7);
  assert.notDeepEqual(neyaPool('day',close),neyaPool('day',familiar));
  assert.deepEqual(neyaPool('concern',close),neyaLines.concern);
  assert.deepEqual(Object.keys(close).sort(),['days','lastDay']);
  saveMemory(storage,{neya:{days:999,lastDay:'broken'}});
  assert.equal(visit(13).days,1);
});

test('Нея меняет голос и выражение по времени и при давней просрочке', () => {
  assert.equal(ROLE_STYLES.neya.name, 'Нея');
  const faces = new Set();
  for (const [hour, overdue, mood] of [[8,0,'morning'],[13,0,'day'],[20,0,'evening'],[13,1,'concern']]) {
    const ctx = { now: new Date(2026,11,22,hour).getTime(), overdue, maxOverdueDays: overdue*3 };
    assert.equal(pickRegister(ctx), mood);
    assert.match(systemPromptFor('neya',ctx), /Нея/);
    faces.add(neyaFrame(mood));
    const pool = neyaLines[mood];
    assert.ok(pool.length >= 6 && pool.every(line => TEMPLATES.neya.includes(line)));
    assert.ok(pool.filter(line => !pool.slice(0,2).includes(line)).length >= 4);
  }
  assert.equal(faces.size,4);
});
