import test from 'node:test';
import assert from 'node:assert/strict';
import {
  initialCapsuleState, toggleCapsule, closeCapsuleOnSheetChange,
  trackCapsuleAppearance, shouldEmitUndo,
} from '../www/js/capsule-ui.js';

test('initial: closed, нет appearedAt', () => {
  const s = initialCapsuleState();
  assert.equal(s.open, false);
  assert.equal(s.appearedAt, null);
});

test('toggle: открывает и закрывает ту же ветку', () => {
  let s = initialCapsuleState();
  s = toggleCapsule(s, 'work', 1000);
  assert.equal(s.open, true);
  assert.equal(s.branchKey, 'work');
  s = toggleCapsule(s, 'work', 2000);
  assert.equal(s.open, false);
});

test('toggle: смена ветки оставляет открытой и меняет branchKey', () => {
  let s = toggleCapsule(initialCapsuleState(), 'work', 1000);
  s = toggleCapsule(s, 'home', 2000);
  assert.equal(s.open, true);
  assert.equal(s.branchKey, 'home');
});

test('toggle: открытие сбрасывает appearedAt', () => {
  let s = trackCapsuleAppearance(initialCapsuleState(), true, 'work', 1000);
  assert.equal(s.appearedAt, 1000);
  s = toggleCapsule(s, 'work', 2000);
  assert.equal(s.appearedAt, null);
});

test('closeOnSheetChange: закрывает при смене листа', () => {
  let s = toggleCapsule(initialCapsuleState(), 'work', 1000);
  s = closeCapsuleOnSheetChange(s, 'home');
  assert.equal(s.open, false);
});

test('closeOnSheetChange: не трогает при том же листе', () => {
  const s = toggleCapsule(initialCapsuleState(), 'work', 1000);
  assert.deepEqual(closeCapsuleOnSheetChange(s, 'work'), s);
});

test('trackAppearance: фиксирует момент появления', () => {
  const s = trackCapsuleAppearance(initialCapsuleState(), true, 'work', 5000);
  assert.equal(s.appearedAt, 5000);
  assert.equal(s.appearedBranchKey, 'work');
});

test('trackAppearance: пропажа капсулы обнуляет appearedAt', () => {
  let s = trackCapsuleAppearance(initialCapsuleState(), true, 'work', 1000);
  s = trackCapsuleAppearance(s, false, 'work', 2000);
  assert.equal(s.appearedAt, null);
});

test('trackAppearance: повторное появление обновляет время', () => {
  let s = trackCapsuleAppearance(initialCapsuleState(), true, 'work', 1000);
  s = trackCapsuleAppearance(s, false, 'work', 2000);
  s = trackCapsuleAppearance(s, true, 'work', 3000);
  assert.equal(s.appearedAt, 3000);
});

test('shouldEmitUndo: true в пределах 30с', () => {
  const s = trackCapsuleAppearance(initialCapsuleState(), true, 'work', 1000);
  assert.equal(shouldEmitUndo(s, 1000 + 29000), true);
  assert.equal(shouldEmitUndo(s, 1000 + 31000), false);
});

test('shouldEmitUndo: false если капсулы не было', () => {
  assert.equal(shouldEmitUndo(initialCapsuleState(), 1000), false);
});