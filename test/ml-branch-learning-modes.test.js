// ML обучение веток: режимы «рутина» (обычные сценарии) и «хард» (граничные/нагрузочные/злые).
// Тесты фиксируют фактическое поведение модулей www/js: classifier, learning-service,
// bandit-policy, adaptive-state, ml-config, ml-calibration.

import { describe, test } from 'node:test';
import assert from 'node:assert/strict';

import { SEEDS_DATA, SeedsClassifier, fallbackGuard } from '../www/js/classifier.js';
import { UserOverrideService } from '../www/js/learning-service.js';
import {
  ALPHA_ARMS, BANDIT_KEY, chooseArm, updateArm, initialBandit, contextKey,
  loadBandit, saveBandit
} from '../www/js/bandit-policy.js';
import { updateSStruct, clip01, sigmoid, DEFAULTS } from '../www/js/adaptive-state.js';
import {
  ML_DEFAULTS, ML_BOUNDS, clampConfigValue, resolveConfig, getConfigValue,
  loadConfig, saveConfig
} from '../www/js/ml-config.js';
import {
  appendSalienceSample, shouldRecalibrate, calibrateThetaSurface, calibrateAlpha,
  SALIENCE_STATS_MAX
} from '../www/js/ml-calibration.js';

// ── фикстуры ─────────────────────────────────────────────────────────────────

function fakeStorage() {
  return {
    data: {},
    getItem(k) { return Object.prototype.hasOwnProperty.call(this.data, k) ? this.data[k] : null; },
    setItem(k, v) { this.data[k] = String(v); },
  };
}

function fakeDB() {
  return {
    evidenceRows: [],
    metaRows: [],
    async getAllEvidence() { return this.evidenceRows.slice(); },
    async getAllMeta() { return this.metaRows.slice(); },
    async putEvidence(row) {
      this.evidenceRows = this.evidenceRows.filter(e => !(e.stem === row.stem && e.branch === row.branch));
      this.evidenceRows.push(row);
    },
    async putMeta(row) {
      this.metaRows = this.metaRows.filter(m => m.stem !== row.stem);
      this.metaRows.push(row);
    },
  };
}

const NOW = Date.UTC(2026, 0, 15, 12, 0, 0);

// ── РУТИНА ───────────────────────────────────────────────────────────────────

describe('ML обучение веток · рутина', () => {
  test('classify: биграмма «сдать отчёт» даёт ветку работа с уверенностью 0.95', () => {
    const r = SeedsClassifier.classify('сдать отчёт');
    assert.equal(r.branch, 'rabota');
    assert.equal(r.source, 'SEED');
    assert.equal(r.confidence, 0.95);
    assert.ok(r.matched.includes(' '), `ожидалась биграмма, получено: ${r.matched}`);
  });

  test('classify: точное слово «молоко» даёт ветку быт с уверенностью 1.0', () => {
    const r = SeedsClassifier.classify('молоко');
    assert.equal(r.branch, 'byt');
    assert.equal(r.confidence, 1.0);
    assert.equal(r.source, 'SEED');
  });

  test('classify: текст без сидов возвращает null (не выдумывает ветку)', () => {
    assert.equal(SeedsClassifier.classify(''), null);
    assert.equal(SeedsClassifier.classify('погода за окном'), null);
  });

  test('fallbackGuard: TIME_FALLBACK на 4+ словах схлопывается в NONE', () => {
    const g = fallbackGuard({ branch: 'rabota', source: 'TIME_FALLBACK', confidence: 0.2, matched: 't' }, 4);
    assert.deepEqual(g, { branch: '', source: 'NONE', confidence: 0, matched: '' });
  });

  test('fallbackGuard: TIME_FALLBACK на 1–3 словах проходит без изменений', () => {
    const src = { branch: 'rabota', source: 'TIME_FALLBACK', confidence: 0.2, matched: 't' };
    assert.equal(fallbackGuard(src, 3), src);
  });

  test('fallbackGuard: результат SEED не деградируется даже при 10 словах', () => {
    const src = { branch: 'rabota', source: 'SEED', confidence: 1, matched: 's' };
    assert.equal(fallbackGuard(src, 10), src);
  });

  test('override: создаёт evidence+meta (userCurated) для всех стемов текста', async () => {
    const db = fakeDB();
    const stems = await UserOverrideService.override('отчёт сдать', 'ucheba', 'n1', NOW, db);
    assert.ok(stems.includes('w:отчёт'), `стемы: ${stems}`);
    assert.equal(db.evidenceRows.length, stems.length);
    assert.ok(db.evidenceRows.every(e => e.branch === 'ucheba' && e.evidence === 1 && e.noteIds.includes('n1')));
    assert.ok(db.metaRows.every(m => m.userCurated === true && m.state === 'CONFIRMED'));
  });

  test('override: повторная коррекция другого текста той же ветки увеличивает evidence', async () => {
    const db = fakeDB();
    await UserOverrideService.override('отчёт сдать', 'ucheba', 'n1', NOW, db);
    await UserOverrideService.override('отчёт отправить', 'ucheba', 'n2', NOW + 1000, db);
    const row = db.evidenceRows.find(e => e.stem === 'w:отчёт' && e.branch === 'ucheba');
    assert.ok(row, 'строка evidence по стему w:отчёт должна существовать');
    assert.equal(row.evidence, 2);
    assert.equal(row.distinctNotes, 2);
    assert.deepEqual([...row.noteIds].sort(), ['n1', 'n2']);
  });

  test('findOverride: возвращает USER_OVERRIDE c confidence 1.0 для curated-стема', async () => {
    const db = fakeDB();
    await UserOverrideService.override('отчёт сдать', 'ucheba', 'n1', NOW, db);
    const r = UserOverrideService.findOverride('w:отчёт', db.metaRows, db.evidenceRows);
    assert.equal(r.source, 'USER_OVERRIDE');
    assert.equal(r.branch, 'ucheba');
    assert.equal(r.confidence, 1.0);
  });

  test('findOverride: без userCurated или без evidence>0 — null', () => {
    assert.equal(UserOverrideService.findOverride('w:x', [{ stem: 'w:x' }], [{ stem: 'w:x', branch: 'byt', evidence: 1 }]), null);
    assert.equal(UserOverrideService.findOverride('w:y', [{ stem: 'w:y', userCurated: true }], [{ stem: 'w:y', branch: 'byt', evidence: 0 }]), null);
  });

  test('contextKey: границы cold/warm/hot (29/30/99/100 событий)', () => {
    assert.equal(contextKey({ eventsCount: 0 }), 'cold');
    assert.equal(contextKey({ eventsCount: 29 }), 'cold');
    assert.equal(contextKey({ eventsCount: 30 }), 'warm');
    assert.equal(contextKey({ eventsCount: 99 }), 'warm');
    assert.equal(contextKey({ eventsCount: 100 }), 'hot');
    assert.equal(contextKey(null), 'cold');
  });

  test('chooseArm: холодный старт — score Infinity и alpha из набора рук', () => {
    const b = initialBandit();
    const r = chooseArm(b, 'cold');
    assert.ok(ALPHA_ARMS.includes(r.alpha));
    assert.equal(r.score, Infinity);
    assert.equal(r.n, 0);
  });

  test('updateArm: обновляет только копию (исходный бандит не мутируется)', () => {
    const b0 = initialBandit();
    const b1 = updateArm(b0, 'cold', 0.05, 1);
    assert.deepEqual(b0.contexts, {}, 'исходный объект изменился — нарушена неизменяемость');
    assert.equal(b1.contexts.cold.total, 1);
    const arm = b1.contexts.cold.arms.find(a => a.alpha === 0.05);
    assert.equal(arm.n, 1);
    assert.equal(arm.mean, 1);
  });

  test('updateArm: невалидный alpha при отсутствии контекста не создаёт контекст', () => {
    const b = initialBandit();
    const b1 = updateArm(b, 'cold', 999, 1);
    assert.deepEqual(b1.contexts, {});
  });

  test('updateArm: NaN-награда игнорируется (состояние не меняется)', () => {
    const b = updateArm(initialBandit(), 'cold', 0.05, 1);
    const b2 = updateArm(b, 'cold', 0.05, NaN);
    assert.deepEqual(b2, b);
  });

  test('chooseArm: при exploration=0 выбирает руку с максимальным средним', () => {
    let b = initialBandit();
    b = updateArm(b, 'cold', 0.2, 1);
    b = updateArm(b, 'cold', 0.2, 1);
    const r = chooseArm(b, 'cold', { exploration: 0 });
    assert.equal(r.alpha, 0.2);
    assert.equal(r.mean, 1);
  });

  test('saveBandit/loadBandit: круговой рейс через storage', () => {
    const s = fakeStorage();
    let b = updateArm(initialBandit(), 'warm', 0.08, -1);
    saveBandit(s, b);
    const loaded = loadBandit(s);
    assert.equal(loaded.contexts.warm.total, 1);
    assert.equal(loaded.contexts.warm.arms.find(a => a.alpha === 0.08).mean, -1);
    assert.equal(s.getItem(BANDIT_KEY) !== null, true);
  });

  test('loadBandit: битый JSON и отсутствие storage дают чистый initialBandit', () => {
    const bad = { getItem: () => '{not json', setItem: () => {} };
    assert.deepEqual(loadBandit(bad), initialBandit());
    assert.deepEqual(loadBandit(null), initialBandit());
  });

  test('updateSStruct: до minEvents держит prior, после — EMA от награды', () => {
    assert.equal(updateSStruct(0.9, 1, { eventsCount: 0 }), DEFAULTS.prior);
    assert.equal(updateSStruct(0.9, 1, { eventsCount: 29 }), DEFAULTS.prior);
    const up = updateSStruct(DEFAULTS.prior, 1, { eventsCount: 30 });
    assert.ok(Math.abs(up - (DEFAULTS.prior + DEFAULTS.alpha)) < 1e-12);
    const down = updateSStruct(DEFAULTS.prior, -1, { eventsCount: 30 });
    assert.ok(Math.abs(down - (DEFAULTS.prior - DEFAULTS.alpha)) < 1e-12);
  });

  test('updateSStruct: результат всегда в [0,1] (clip)', () => {
    assert.equal(updateSStruct(1, 100, { eventsCount: 30 }), 1);
    assert.equal(updateSStruct(0, -100, { eventsCount: 30 }), 0);
  });

  test('clip01/sigmoid: базовые значения и NaN-политика', () => {
    assert.equal(clip01(-1), 0);
    assert.equal(clip01(2), 1);
    assert.equal(clip01(NaN), DEFAULTS.prior);
    assert.ok(Math.abs(sigmoid(0) - 0.5) < 1e-12);
    assert.ok(sigmoid(1000) > 0.999999);
  });

  test('clampConfigValue: зажимает в границы, неизвестный ключ пропускает', () => {
    assert.equal(clampConfigValue('sStruct.alpha', 5), ML_BOUNDS['sStruct.alpha'][1]);
    assert.equal(clampConfigValue('sStruct.alpha', -1), ML_BOUNDS['sStruct.alpha'][0]);
    assert.equal(clampConfigValue('sStruct.alpha', NaN), ML_DEFAULTS['sStruct.alpha']);
    assert.equal(clampConfigValue('unknown.key', 7), 7);
  });

  test('resolveConfig/getConfigValue: дефолты, overrides и клампы', () => {
    const cfg = resolveConfig({ 'sStruct.alpha': 99, 'salience.thetaSurface': 0 });
    assert.equal(cfg['sStruct.alpha'], 0.3);
    assert.equal(cfg['salience.thetaSurface'], 0.5);
    assert.equal(getConfigValue({}, 'sStruct.alpha'), ML_DEFAULTS['sStruct.alpha']);
    assert.equal(getConfigValue({ 'sStruct.alpha': 0.5 }, 'sStruct.alpha'), 0.3);
  });

  test('loadConfig/saveConfig: рейс через storage и битый JSON → дефолты', () => {
    const s = fakeStorage();
    saveConfig(s, { 'sStruct.alpha': 0.5 });
    assert.equal(loadConfig(s)['sStruct.alpha'], 0.3);
    const bad = { getItem: () => '{oops', setItem: () => {} };
    assert.equal(loadConfig(bad)['sStruct.alpha'], ML_DEFAULTS['sStruct.alpha']);
  });

  test('appendSalienceSample: валидные добавляются, невалидные отбрасываются', () => {
    let st = [];
    st = appendSalienceSample(st, { openCount: 10, surfacedCount: 3, t: NOW });
    assert.equal(st.length, 1);
    st = appendSalienceSample(st, { openCount: 0, surfacedCount: 0 });
    st = appendSalienceSample(st, { openCount: 5, surfacedCount: 6 });
    st = appendSalienceSample(st, { openCount: NaN, surfacedCount: 1 });
    assert.equal(st.length, 1);
  });

  test('shouldRecalibrate: порог интервала событий', () => {
    assert.equal(shouldRecalibrate(100, 80, 20), true);
    assert.equal(shouldRecalibrate(99, 80, 20), false);
    assert.equal(shouldRecalibrate(100, 80, 0), false);
    assert.equal(shouldRecalibrate(NaN, 0, 20), false);
  });

  test('calibrateThetaSurface: мало сэмплов — значение не меняется', () => {
    const r = calibrateThetaSurface([], 1.5);
    assert.equal(r.value, 1.5);
    assert.equal(r.reason, 'insufficient-samples');
  });

  test('calibrateThetaSurface: слишком много surfaced — theta растёт', () => {
    const stats = Array.from({ length: 20 }, () => ({ openCount: 10, surfacedCount: 8 }));
    const r = calibrateThetaSurface(stats, 1.5);
    assert.equal(r.reason, 'calibrated');
    assert.ok(r.value > 1.5, `theta должна вырасти, получено ${r.value}`);
  });

  test('calibrateAlpha: высокая волатильность — alpha уменьшается', () => {
    const history = Array.from({ length: 20 }, (_, i) => ({ S: i % 2 ? 1 : 0 }));
    const r = calibrateAlpha(history, 0.08);
    assert.equal(r.reason, 'calibrated');
    assert.ok(r.value < 0.08, `alpha должна уменьшиться, получено ${r.value}`);
  });
});

// ── ХАРД ─────────────────────────────────────────────────────────────────────

describe('ML обучение веток · хард', () => {
  test('updateSStruct: 5000 итераций — без NaN и вне [0,1]', () => {
    let s = DEFAULTS.prior;
    for (let i = 0; i < 5000; i++) {
      s = updateSStruct(s, i % 3 === 0 ? 1 : -1, { eventsCount: 30 });
      assert.ok(Number.isFinite(s) && s >= 0 && s <= 1, `S вышла за пределы: ${s}`);
    }
  });

  test('updateArm: 300 наград ±1 — среднее сходится к нулю, счётчик точен', () => {
    let b = initialBandit();
    for (let i = 0; i < 300; i++) b = updateArm(b, 'hot', 0.05, i % 2 ? 1 : -1);
    const arm = b.contexts.hot.arms.find(a => a.alpha === 0.05);
    assert.equal(arm.n, 300);
    assert.equal(b.contexts.hot.total, 300);
    assert.ok(Math.abs(arm.mean) < 0.05, `среднее не сошлось: ${arm.mean}`);
  });

  test('chooseArm/updateArm: null и частично битые бандиты не роняют', () => {
    const r = chooseArm(null, 'cold');
    assert.ok(ALPHA_ARMS.includes(r.alpha));
    const b = { version: 1, contexts: { cold: { total: 0, arms: [] } } };
    const r2 = chooseArm(b, 'cold');
    assert.ok(ALPHA_ARMS.includes(r2.alpha), 'пустые руки должны до-инициализироваться');
    const b3 = updateArm({ version: 1, contexts: { cold: { arms: [{ alpha: 0.05 }] } } }, 'cold', 0.05, 1);
    assert.equal(b3.contexts.cold.arms[0].n, 1);
  });

  test('classify: 50k символов не роняют классификатор', () => {
    const r = SeedsClassifier.classify('x'.repeat(50000));
    assert.equal(r, null);
  });

  test('classify: верхний регистр «ОТЧЁТ СДАТЬ» всё ещё даёт работу', () => {
    const r = SeedsClassifier.classify('ОТЧЁТ СДАТЬ');
    assert.equal(r.branch, 'rabota');
  });

  test('override: 300 уникальных слов и эмодзи-текст — без падений, строки в БД', async () => {
    const db = fakeDB();
    const words = Array.from({ length: 300 }, (_, i) => `термин${i}`);
    const stems = await UserOverrideService.override('🔥 ' + words.join(' '), 'zdorovie', 'nX', NOW, db);
    assert.ok(stems.length > 0);
    assert.equal(db.evidenceRows.length, stems.length);
    assert.ok(db.evidenceRows.every(e => e.branch === 'zdorovie'));
  });

  test('override: пустой и мусорный текст возвращают []', async () => {
    const db = fakeDB();
    assert.deepEqual(await UserOverrideService.override('', 'byt', 'n0', NOW, db), []);
    assert.deepEqual(await UserOverrideService.override('！！！ 🔥', 'byt', 'n0', NOW, db), []);
  });

  test('clampConfigValue: экстремумы ±1e9 зажаты в границы', () => {
    for (const key of Object.keys(ML_BOUNDS)) {
      const [lo, hi] = ML_BOUNDS[key];
      assert.equal(clampConfigValue(key, 1e9), hi, key);
      assert.equal(clampConfigValue(key, -1e9), lo, key);
    }
  });

  test('resolveConfig: bypassClamp честно пропускает сырое значение', () => {
    const cfg = resolveConfig({ 'sStruct.alpha': 99 }, { bypassClamp: true });
    assert.equal(cfg['sStruct.alpha'], 99);
  });

  test('appendSalienceSample: лимит буфера держится, старые вытесняются', () => {
    let st = [];
    for (let i = 0; i < SALIENCE_STATS_MAX + 50; i++) {
      st = appendSalienceSample(st, { openCount: 5, surfacedCount: 1, t: i });
    }
    assert.equal(st.length, SALIENCE_STATS_MAX);
    assert.equal(st[st.length - 1].t, SALIENCE_STATS_MAX + 49);
  });

  test('calibrateThetaSurface: totalOpen=0 — no-data, значение не меняется', () => {
    const stats = Array.from({ length: 20 }, () => ({ openCount: 0, surfacedCount: 0 }));
    const r = calibrateThetaSurface(stats, 1.5);
    assert.equal(r.reason, 'no-data');
    assert.equal(r.value, 1.5);
  });

  test('calibrateAlpha: нечисловая история — insufficient-samples', () => {
    const r = calibrateAlpha([{ S: 'x' }, { S: null }, {}], 0.08);
    assert.equal(r.reason, 'insufficient-samples');
  });
});
