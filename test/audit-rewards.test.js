import test from 'node:test';
import assert from 'node:assert/strict';
import {
  rewardForEvent, shouldCountEvent, applyAuditEvent,
} from '../www/js/audit-rewards.js';

test('reward: each known event', () => {
  assert.equal(rewardForEvent({ type: 'OPEN_BRANCH_SHEET' }), +0.4);
  assert.equal(rewardForEvent({ type: 'REASSIGN_BRANCH' }), +0.3);
  assert.equal(rewardForEvent({ type: 'UNDO_AUTO_COLLAPSE' }), -0.5);
  assert.equal(rewardForEvent({ type: 'IGNORE_CAPSULE' }), -0.2);
});

test('reward: unknown type -> 0', () => assert.equal(rewardForEvent({ type: 'X' }), 0));
test('reward: null -> 0', () => assert.equal(rewardForEvent(null), 0));
test('reward: object without type -> 0', () => assert.equal(rewardForEvent({}), 0));

test('shouldCountEvent: true for known', () => {
  assert.equal(shouldCountEvent({ type: 'OPEN_BRANCH_SHEET' }), true);
});
test('shouldCountEvent: false for unknown', () => {
  assert.equal(shouldCountEvent({ type: 'X' }), false);
});

test('applyAuditEvent: increments eventsCount and updates S', () => {
  const state = { S_struct: 0.5, eventsCount: 31 };
  const next = applyAuditEvent(state, { type: 'OPEN_BRANCH_SHEET' });
  assert.equal(next.eventsCount, 32);
  assert.ok(next.S_struct > 0.5);
  assert.equal(next.lastReward, +0.4);
});

test('applyAuditEvent: ignores unknown events', () => {
  const state = { S_struct: 0.5, eventsCount: 31 };
  assert.equal(applyAuditEvent(state, { type: 'X' }), state);
});

test('applyAuditEvent: cold start keeps prior', () => {
  const state = { S_struct: 0.5, eventsCount: 5 };
  const next = applyAuditEvent(state, { type: 'OPEN_BRANCH_SHEET' });
  assert.equal(next.S_struct, 0.5);
  assert.equal(next.eventsCount, 6);
});