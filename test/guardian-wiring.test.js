// Проводка хранителя и LLM в приложение (задача оркестратора, приёмка для opencode).
// Тест статический: проверяет, что app.js реально использует модули хранителя и LLM-клиент,
// и что ключ-файл для сайта пуст по умолчанию (реальный ключ в репо не коммитится).
import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const app = readFileSync(new URL('../www/js/app.js', import.meta.url), 'utf8');
const keyFile = readFileSync(new URL('../www/js/guardian-key.js', import.meta.url), 'utf8');

describe('Проводка хранителя (приёмка оркестратора)', () => {
  test('W-01 app.js импортирует модули хранителя и использует их', () => {
    assert.ok(/from '\.\/guardian-templates\.js'/.test(app), 'импорт guardian-templates');
    assert.ok(/from '\.\/guardian-memory\.js'/.test(app), 'импорт guardian-memory');
    assert.ok(/from '\.\/guardian-digest\.js'/.test(app), 'импорт guardian-digest');
    assert.ok(/from '\.\/guardian-llm\.js'/.test(app), 'импорт guardian-llm');
    assert.ok(app.includes('pickPhrase'), 'выбор фразы через pickPhrase');
    assert.ok(app.includes('renderTemplate'), 'подстановка слотов через renderTemplate');
    assert.ok(app.includes('computeDailyDigest'), 'дайджест используется');
  });

  test('W-02 ключ-файл сайта пуст по умолчанию; app.js его читает через resolveKey', () => {
    assert.match(keyFile, /GUARDIAN_KEY_B64\s*=\s*''/);
    assert.ok(app.includes('GUARDIAN_KEY_B64') || app.includes('guardian-key.js'), 'ключ-файл подключён');
    assert.ok(app.includes('resolveKey'), 'приоритет ключей через resolveKey');
  });

  test('W-03 реакция на «вернуть» пишется в память (recordReaction)', () => {
    assert.ok(app.includes('recordReaction'), 'запись реакций');
    assert.ok(app.includes('loadMemory'), 'загрузка памяти');
  });

  test('W-04 домик хранителя: кнопка в разметке, клик/Esc и состояние в app.js', () => {
    const html = readFileSync(new URL('../www/index.html', import.meta.url), 'utf8');
    assert.match(html, /id="guardianHome"/, 'кнопка домика');
    assert.match(html, /aria-label="Хранитель/, 'aria-label домика');
    assert.match(html, /class="guardian-home"/, 'класс домика');
    assert.ok(app.includes('renderGuardianHome'), 'рендер домика');
    assert.ok(app.includes("getElementById('guardianHome')"), 'обработчик домика');
    assert.ok(app.includes("e.key !== 'Escape'"), 'Esc закрывает пузырёк');
    assert.match(html, /\.guardian-home[^}]*position: fixed/, 'домик закреплён');
    assert.ok(app.includes('scheduleGuardianPrefetch'), 'prefetch реплик');
  });
});
