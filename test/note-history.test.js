import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { historyDays, archiveMonth } from '../www/js/note-history.js';
import { startOfDay } from '../www/js/time.js';

describe('архив картотеки', () => {
  it('считает февраль местными датами с понедельника и различает годы', () => {
    const leap = new Date(2024,1,29).getTime();
    const cells = archiveMonth([{day:leap,notes:[{},{}]}],2024,1);
    assert.equal(cells.length,32);
    assert.deepEqual(cells.slice(0,3),[null,null,null]);
    assert.deepEqual(cells.at(-1),{day:leap,count:2});
    assert.equal(archiveMonth([],2025,1).at(-1).day,new Date(2025,1,28).getTime());
  });

  it('совмещает ветку, маркер, звезду, поиск и исключает удалённое', () => {
    const now = new Date(2026,0,2).getTime();
    const base = {text:'Письмо',createdAt:now-86400000,branch:'rabota'};
    const notes = [{...base,id:'a',importance:1},{...base,id:'b',ink:[[0,2,'mint']]},
      {...base,id:'c',branch:'byt',importance:1},{...base,id:'d',deletedAt:now,importance:1}];
    assert.deepEqual(historyDays(notes,now,'ПИСЬ',{branch:'rabota',filter:'star'})[0].notes,[notes[0]]);
    assert.deepEqual(historyDays(notes,now,'',{filter:'ink'})[0].notes,[notes[1]]);
    assert.deepEqual(historyDays(notes,now,'',{filter:'ink',branch:'byt'}),[]);
  });
});

describe('historyDays', () => {
  it('uses local midnight and orders entries by the displayed event', () => {
    const t = new Date(2026,11,22).getTime();
    const notes = [{id:'a',createdAt:t-200},{id:'b',createdAt:t-400,completedAt:t-1},{id:'c',createdAt:t}];
    assert.deepEqual(historyDays(notes,t)[0].notes.map(n=>n.id),['b','a']);
    assert.equal(historyDays(notes,t-1).length,0);
  });
  it('returns empty array for no notes', () => {
    const now = Date.now();
    assert.deepEqual(historyDays([], now), []);
  });

  it('groups by completion timestamp when completed before today', () => {
    const now = Date.now();
    const today = startOfDay(now);
    const completedTs = today - 100000;
    const createdTs = today - 200000;
    const notes = [{ id: '1', text: 'done', createdAt: createdTs, completedAt: completedTs, deletedAt: null }];
    const result = historyDays(notes, now);
    assert.equal(result.length, 1);
    assert.equal(result[0].day, startOfDay(completedTs));
    assert.equal(result[0].notes.length, 1);
  });

  it('groups by creation timestamp when not completed before today', () => {
    const now = Date.now();
    const today = startOfDay(now);
    const createdTs = today - 100000;
    const notes = [{ id: '1', text: 'open', createdAt: createdTs, completedAt: null, deletedAt: null }];
    const result = historyDays(notes, now);
    assert.equal(result.length, 1);
    assert.equal(result[0].day, startOfDay(createdTs));
  });

  it('excludes notes created today and not completed', () => {
    const now = Date.now();
    const today = startOfDay(now);
    const notes = [{ id: '1', text: 'today', createdAt: today + 1000, completedAt: null, deletedAt: null }];
    assert.deepEqual(historyDays(notes, now), []);
  });

  it('excludes deleted notes', () => {
    const now = Date.now();
    const today = startOfDay(now);
    const notes = [{ id: '1', text: 'gone', createdAt: today - 1000, completedAt: null, deletedAt: today - 1 }];
    assert.deepEqual(historyDays(notes, now), []);
  });

  it('filters by case-insensitive trimmed substring in note.text only', () => {
    const now = Date.now();
    const today = startOfDay(now);
    const createdTs = today - 100000;
    const notes = [
      { id: '1', text: 'Hello World', createdAt: createdTs, completedAt: null, deletedAt: null },
      { id: '2', text: 'unrelated', createdAt: createdTs, completedAt: null, deletedAt: null },
    ];
    const result = historyDays(notes, now, '  hello  ');
    assert.equal(result.length, 1);
    assert.equal(result[0].notes.length, 1);
    assert.equal(result[0].notes[0].id, '1');
  });

  it('sorts days newest first and does not mutate input', () => {
    const now = Date.now();
    const today = startOfDay(now);
    const day1 = today - 100000;
    const day2 = startOfDay(day1) - 1;
    const notes = [
      { id: '1', text: 'a', createdAt: day1, completedAt: null, deletedAt: null },
      { id: '2', text: 'b', createdAt: day2, completedAt: null, deletedAt: null },
    ];
    const copy = JSON.parse(JSON.stringify(notes));
    const result = historyDays(notes, now);
    assert.deepEqual(result.map(r => r.day), [startOfDay(day1),startOfDay(day2)]);
    assert.deepEqual(notes, copy);
  });

  it('includes each note once even if completed and created on different days', () => {
    const now = Date.now();
    const today = startOfDay(now);
    const createdTs = startOfDay(today - 1) - 300000;
    const completedTs = today - 100000;
    const notes = [{ id: '1', text: 'x', createdAt: createdTs, completedAt: completedTs, deletedAt: null }];
    const result = historyDays(notes, now);
    assert.equal(result.length, 1);
    assert.equal(result[0].day, startOfDay(completedTs));
    assert.equal(result[0].notes.length, 1);
  });
});
