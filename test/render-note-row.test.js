import test from 'node:test';
import assert from 'node:assert/strict';
import { escapeHtml, renderNoteRow } from '../www/js/render-note-row.js';

const note = (over = {}) => ({ id: 'n1', text: 'купить хлеб', completedAt: null, ...over });

test('escapeHtml: все пять спецсимволов', () => {
  assert.equal(escapeHtml('<a & "b" \'c\'>'), '&lt;a &amp; &quot;b&quot; &#39;c&#39;&gt;');
});

test('escapeHtml: null/undefined → ""', () => {
  assert.equal(escapeHtml(null), '');
  assert.equal(escapeHtml(undefined), '');
});

test('renderNoteRow: null → ""', () => {
  assert.equal(renderNoteRow(null), '');
  assert.equal(renderNoteRow(undefined), '');
  assert.equal(renderNoteRow('x'), '');
});

test('renderNoteRow: базовый sheet без опций', () => {
  const html = renderNoteRow(note());
  assert.equal(html, '<div class="note" data-id="n1"><div class="note-text">купить хлеб</div><span class="note-hint" aria-hidden="true">⋮</span></div>');
});

test('renderNoteRow: completed добавляет класс', () => {
  const html = renderNoteRow(note({ completedAt: 1000 }));
  assert.ok(html.includes('class="note completed"'));
});

test('renderNoteRow: capsule variant', () => {
  const html = renderNoteRow(note(), { variant: 'capsule' });
  assert.ok(html.includes('class="note note--capsule"'));
});

test('renderNoteRow: panel variant', () => {
  const html = renderNoteRow(note(), { variant: 'panel' });
  assert.ok(html.includes('class="note note--panel"'));
});

test('renderNoteRow: экранирует текст', () => {
  const html = renderNoteRow(note({ text: '<b>x</b>' }));
  assert.ok(html.includes('&lt;b&gt;x&lt;/b&gt;'));
  assert.ok(!html.includes('<b>x</b>'));
});

test('renderNoteRow: branch badge с style', () => {
  const html = renderNoteRow(note(), {
    branchName: () => 'Работа',
    branchStyle: () => 'background: red',
  });
  assert.ok(html.includes('<span class="note-branch" style="background: red">Работа</span>'));
});

test('renderNoteRow: branchName null → без badge', () => {
  const html = renderNoteRow(note(), { branchName: () => null });
  assert.ok(!html.includes('note-branch'));
});

test('renderNoteRow: due badge', () => {
  const html = renderNoteRow(note(), { formatDue: (n, now) => 'сегодня' });
  assert.ok(html.includes('<span class="note-due">сегодня</span>'));
});

test('renderNoteRow: due null → без badge', () => {
  const html = renderNoteRow(note(), { formatDue: () => null });
  assert.ok(!html.includes('note-due'));
});

test('renderNoteRow: pinned badge', () => {
  const html = renderNoteRow(note({ pinned: true }));
  assert.ok(html.includes('note-pin'));
});

test('renderNoteRow: showPin=false убирает pin', () => {
  const html = renderNoteRow(note({ pinned: true }), { showPin: false });
  assert.ok(!html.includes('note-pin'));
});

test('renderNoteRow: showCompleted=false убирает completed-класс', () => {
  const html = renderNoteRow(note({ completedAt: 1000 }), { showCompleted: false });
  assert.ok(!html.includes('completed'));
});

test('renderNoteRow: capsule + showMove добавляет capsule-move один раз', () => {
  const html = renderNoteRow(note(), { variant: 'capsule', showMove: true });
  assert.equal(html.split('class="capsule-move"').length - 1, 1);
  assert.ok(html.includes('data-action="capsule-move"'));
  assert.ok(html.includes('aria-label="перенести"'));
});

test('renderNoteRow: default variant без showMove не содержит capsule-move', () => {
  const html = renderNoteRow(note());
  assert.ok(!html.includes('capsule-move'));
});