
import { TUNING, BRANCHES, BRANCH_KEYS } from './constants.js';
import { Tokenizer } from './stemmer.js';
import { SeedsClassifier, fallbackGuard } from './classifier.js';
import { DueParser } from './due-parser.js';
import { DueState, DueStateCalculator, isOverdue } from './due-state.js';
import { filterLiveSheet, filterDeletedToday } from './live-sheet.js';
import { branchStatuses } from './branches.js';
import { nextMidnight, startOfDay } from './time.js';
import { applyTextEdit } from './note-edit.js';
import { GESTURE, resolveTouchAction, resolveMouseAction, placeMenu } from './gestures.js';
import { isDuplicateAdd } from './dedup.js';
import { createSerialQueue } from './add-queue.js';
import { validateImport, planImport } from './import.js';
import { buildExport, validateExport, computeFileHash } from './export-format.js';
import { promTx, applyMergePlan, readSnapshot, applyDecay } from './idb.js';
import { extractEntities, computeCooccurrence, clusterNotes } from './entities.js';
import { computeSheets, overflowKeys, filterBySheet, resolveActiveSheet, shiftSheet, sheetTitle } from './sheets.js';
import { computeCollapseThreshold, partitionNotes } from './sheet-policy.js';
import { computeSalience } from './adaptive-state.js';
import { applyAuditEventTo } from './audit.js';
import { computeMood, cssVarsForMood } from './context-mood.js';
import { applyPlatformClass, hapticLight, shareText, safeAreaInsets } from './platform.js';
import { loadBias, saveBias, biasToLabel, biasToAriaValueText } from './mood-bias.js';
import { loadConfig, saveConfig, getConfigValue } from './ml-config.js';
import { appendSalienceSample, shouldRecalibrate, computeCalibration } from './ml-calibration.js';
import { renderNoteRow } from './render-note-row.js';
import { pushHistory, buildMonitorData, buildSparklinePath } from './service-monitor.js';
import { installControlSystem, getViewportMetrics } from './control.js';
import { SHORTCUT_ACTIONS, installShortcuts } from './shortcuts.js';
import { contextKey, chooseArm, updateArm, loadBandit, saveBandit } from './bandit-policy.js';
import { appendTrainingRecord, summarizeTraining, readTrainingLog, exportTrainingLog, clearTrainingLog } from './training-audit.js';
import {
  initialCapsuleState, toggleCapsule, closeCapsuleOnSheetChange,
  trackCapsuleAppearance, shouldEmitUndo,
  shouldEmitIgnore, markIgnoreEmitted,
} from './capsule-ui.js';
import {
  makeEvent, errorEvent, createSessionId, getOrCreateDeviceId,
  truncateText, buildAuditExport, createFallbackQueue, flushAuditQueue, readAuditLogs, DEFAULT_FALLBACK_KEY
} from './audit.js';
import { makeEvent as makeActionEvent, typeFilterTypes, typeTagClass } from './action-log.js';
import { UserOverrideService } from './learning-service.js';

const APP_VERSION = 'v0.51';

export { APP_VERSION };

let diagTapCount = 0;
let diagTapTimer = null;

if (typeof window !== 'undefined') { window.handleVersionTap = function handleVersionTap() {
  diagTapCount++;
  clearTimeout(diagTapTimer);
  diagTapTimer = setTimeout(() => { diagTapCount = 0; }, 1500);
  if (diagTapCount >= 7) {
    diagTapCount = 0;
    state.diagMode = !state.diagMode;
    toast(state.diagMode ? 'РњРѕРЅРёС‚РѕСЂ РѕС‚РєСЂС‹С‚' : 'РњРѕРЅРёС‚РѕСЂ СЃРєСЂС‹С‚');
    if (!state.diagMode) document.body.classList.remove('diag-on');
    render();
  }
};
}

const DB = (() => {
  let db = null;
  return {
    async init() {
      return new Promise((resolve, reject) => {
        const req = indexedDB.open('livenotepad', 3);
        req.onupgradeneeded = e => {
          const d = e.target.result;
          if (!d.objectStoreNames.contains('notes')) {
            const ns = d.createObjectStore('notes', { keyPath: 'id' });
            ns.createIndex('completedAt', 'completedAt');
            ns.createIndex('deletedAt', 'deletedAt');
          }
          if (!d.objectStoreNames.contains('word_evidence')) d.createObjectStore('word_evidence', { keyPath: ['stem', 'branch'] });
          if (!d.objectStoreNames.contains('word_meta')) d.createObjectStore('word_meta', { keyPath: 'stem' });
          if (!d.objectStoreNames.contains('training_log')) d.createObjectStore('training_log', { keyPath: 'id', autoIncrement: true });
          if (!d.objectStoreNames.contains('backup')) {
            d.createObjectStore('backup', { keyPath: 'id', autoIncrement: true });
          }
          if (!d.objectStoreNames.contains('note_entities')) {
            const ns = d.createObjectStore('note_entities', { keyPath: 'id', autoIncrement: true });
            ns.createIndex('by_noteId', 'noteId', { unique: false });
          }
          if (!d.objectStoreNames.contains('entity_cooccurrence')) {
            d.createObjectStore('entity_cooccurrence', { keyPath: ['entityA', 'entityB'] });
          }
        };
        req.onsuccess = e => { db = e.target.result; resolve(db); };
        req.onerror = e => reject(e.target.error);
        req.onblocked = () => reject(new Error('DB blocked'));
      });
    },
    isReady() { return db !== null; },
    async getAllNotes() { if (!db) throw new Error('DB not initialized'); const tx = db.transaction('notes', 'readonly'); return promTx(tx, tx.objectStore('notes').getAll()); },
    async putNote(note) { if (!db) throw new Error('DB not initialized'); const tx = db.transaction('notes', 'readwrite'); return promTx(tx, tx.objectStore('notes').put(note)); },
    async getAllEvidence() { if (!db) throw new Error('DB not initialized'); const tx = db.transaction('word_evidence', 'readonly'); return promTx(tx, tx.objectStore('word_evidence').getAll()); },
    async putEvidence(e) { if (!db) throw new Error('DB not initialized'); const tx = db.transaction('word_evidence', 'readwrite'); return promTx(tx, tx.objectStore('word_evidence').put(e)); },
    async deleteEvidence(key) { if (!db) throw new Error('DB not initialized'); const tx = db.transaction('word_evidence', 'readwrite'); return promTx(tx, tx.objectStore('word_evidence').delete(key)); },
    async getAllMeta() { if (!db) throw new Error('DB not initialized'); const tx = db.transaction('word_meta', 'readonly'); return promTx(tx, tx.objectStore('word_meta').getAll()); },
    async putMeta(m) { if (!db) throw new Error('DB not initialized'); const tx = db.transaction('word_meta', 'readwrite'); return promTx(tx, tx.objectStore('word_meta').put(m)); },
    async deleteMeta(stem) { if (!db) throw new Error('DB not initialized'); const tx = db.transaction('word_meta', 'readwrite'); return promTx(tx, tx.objectStore('word_meta').delete(stem)); },
    async getAllLogs() { if (!db) throw new Error('DB not initialized'); const tx = db.transaction('training_log', 'readonly'); return promTx(tx, tx.objectStore('training_log').getAll()); },
    async getSnapshot() {
      if (!db) throw new Error('DB not initialized');
      const tx = db.transaction(['notes', 'word_evidence', 'word_meta', 'training_log'], 'readonly');
      return readSnapshot(tx);
    },
    async addLog(entry) { if (!db) throw new Error('DB not initialized'); const tx = db.transaction('training_log', 'readwrite'); return promTx(tx, tx.objectStore('training_log').add(entry)); },
    async clearLogs() { if (!db) throw new Error('DB not initialized'); const tx = db.transaction('training_log', 'readwrite'); return promTx(tx, tx.objectStore('training_log').clear()); },
    async clearAll() {
      if (!db) throw new Error('DB not initialized');
      const tx = db.transaction(['notes', 'word_evidence', 'word_meta', 'training_log'], 'readwrite');
      tx.objectStore('notes').clear();
      tx.objectStore('word_evidence').clear();
      tx.objectStore('word_meta').clear();
      tx.objectStore('training_log').clear();
      return promTx(tx, tx.objectStore('notes').count());
    },
    async mergeAll(plan) {
      if (!db) throw new Error('DB not initialized');
      const tx = db.transaction(['notes', 'word_evidence', 'word_meta', 'training_log'], 'readwrite');
      const countReq = applyMergePlan(tx, plan);
      return promTx(tx, countReq);
    },
    async createBackup(reason) {
      if (!db) throw new Error('DB not initialized');
      const snapshot = await this.getSnapshot();
      const backup = {
        exportedAt: Date.now(),
        reason: reason || 'manual',
        notes: snapshot.notes,
        word_evidence: snapshot.evidence,
        word_meta: snapshot.meta,
        training_log: snapshot.logs
      };
      const tx = db.transaction('backup', 'readwrite');
      const req = tx.objectStore('backup').add(backup);
      return promTx(tx, req);
    },
    async listBackups() {
      if (!db) throw new Error('DB not initialized');
      const tx = db.transaction('backup', 'readonly');
      const req = tx.objectStore('backup').getAll();
      const backups = await promTx(tx, req);
      return backups.sort((a, b) => b.exportedAt - a.exportedAt);
    },
    async restoreBackup(backupId) {
      if (!db) throw new Error('DB not initialized');
      const tx = db.transaction('backup', 'readonly');
      const backup = await promTx(tx, tx.objectStore('backup').get(backupId));
      if (!backup) throw new Error('Р‘СЌРєР°Рї РЅРµ РЅР°Р№РґРµРЅ');
      const rwTx = db.transaction(['notes', 'word_evidence', 'word_meta', 'training_log'], 'readwrite');
      rwTx.objectStore('notes').clear();
      rwTx.objectStore('word_evidence').clear();
      rwTx.objectStore('word_meta').clear();
      rwTx.objectStore('training_log').clear();
      for (const note of (backup.notes || [])) rwTx.objectStore('notes').put(note);
      for (const row of (backup.word_evidence || [])) rwTx.objectStore('word_evidence').put(row);
      for (const row of (backup.word_meta || [])) rwTx.objectStore('word_meta').put(row);
      for (const entry of (backup.training_log || [])) {
        if (Number.isInteger(entry.id) && entry.id >= 0) {
          rwTx.objectStore('training_log').put(entry);
        } else {
          const { id, ...rest } = entry;
          rwTx.objectStore('training_log').add(rest);
        }
      }
      return promTx(rwTx, rwTx.objectStore('notes').count());
    },
    async deleteBackup(backupId) {
      if (!db) throw new Error('DB not initialized');
      const tx = db.transaction('backup', 'readwrite');
      const req = tx.objectStore('backup').delete(backupId);
      return promTx(tx, req);
    },
    async replaceAll(data) {
      if (!db) throw new Error('DB not initialized');
      const tx = db.transaction(['notes', 'word_evidence', 'word_meta', 'training_log'], 'readwrite');
      tx.objectStore('notes').clear();
      tx.objectStore('word_evidence').clear();
      tx.objectStore('word_meta').clear();
      tx.objectStore('training_log').clear();
      for (const note of (data.notes || [])) tx.objectStore('notes').put(note);
      for (const row of (data.word_evidence || [])) tx.objectStore('word_evidence').put(row);
      for (const row of (data.word_meta || [])) tx.objectStore('word_meta').put(row);
      for (const entry of (data.training_log || [])) {
        if (Number.isInteger(entry.id) && entry.id >= 0) {
          tx.objectStore('training_log').put(entry);
        } else {
          const { id, ...rest } = entry;
          tx.objectStore('training_log').add(rest);
        }
      }
      return promTx(tx, tx.objectStore('notes').count());
    },
    async putNoteEntities(noteId, entities) {
      if (!db) throw new Error('DB not initialized');
      const tx = db.transaction('note_entities', 'readwrite');
      const record = { noteId, entities, ts: Date.now() };
      const req = tx.objectStore('note_entities').add(record);
      return promTx(tx, req);
    },
    async getNoteEntities(noteId) {
      if (!db) throw new Error('DB not initialized');
      const tx = db.transaction('note_entities', 'readonly');
      const req = tx.objectStore('note_entities').index('by_noteId').get(noteId);
      return promTx(tx, req);
    },
    async putCooccurrence(a, b, weight) {
      if (!db) throw new Error('DB not initialized');
      const readTx = db.transaction('entity_cooccurrence', 'readonly');
      const existing = await promTx(readTx, readTx.objectStore('entity_cooccurrence').get([a, b]));
      const writeTx = db.transaction('entity_cooccurrence', 'readwrite');
      if (existing) {
        existing.weight += weight;
        writeTx.objectStore('entity_cooccurrence').put(existing);
      } else {
        writeTx.objectStore('entity_cooccurrence').put({ entityA: a, entityB: b, weight });
      }
      return promTx(writeTx, writeTx.objectStore('entity_cooccurrence').count());
    },
    async getAllNoteEntities() {
      if (!db) throw new Error('DB not initialized');
      const tx = db.transaction('note_entities', 'readonly');
      return promTx(tx, tx.objectStore('note_entities').getAll());
    },
    async getAllCooccurrence() {
      if (!db) throw new Error('DB not initialized');
      const tx = db.transaction('entity_cooccurrence', 'readonly');
      return promTx(tx, tx.objectStore('entity_cooccurrence').getAll());
    }
  }
})();

// в”Ђв”Ђ РђСѓРґРёС‚ РґРµР№СЃС‚РІРёР№ Рё РѕС€РёР±РѕРє в”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђ
function auditStorage() {
  try { return typeof localStorage !== 'undefined' ? localStorage : null; } catch (e) { return null; }
}

const Audit = (() => {
  const storage = auditStorage();
  const meta = {
    sessionId: createSessionId(),
    deviceId: getOrCreateDeviceId(storage),
    appVersion: APP_VERSION
  };
  const fallback = createFallbackQueue(storage, DEFAULT_FALLBACK_KEY, 200);
  let pushWarned = false;

  // РџРѕСЃС‚Р°РЅРѕРІРєР° РІ fallback СЃ СѓС‡С‘С‚РѕРј СЂРµР·СѓР»СЊС‚Р°С‚Р° push (R-7): СЃР±РѕР№ РІРёРґРµРЅ РІ РєРѕРЅСЃРѕР»Рё
  // СЂРѕРІРЅРѕ РѕРґРёРЅ СЂР°Р·, РїРѕС‚РµСЂРё СЃС‡РёС‚Р°РµС‚ СЃР°РјР° РѕС‡РµСЂРµРґСЊ (fallback.lost()).
  function queueEvent(ev) {
    const ok = fallback.push(ev);
    if (!ok && !pushWarned) {
      pushWarned = true;
      console.warn('[audit] fallback push failed');
    }
    return ok;
  }

  function userAgent() {
    try { return navigator.userAgent || ''; } catch (e) { return ''; }
  }

  function platform() {
    try {
      if (navigator.userAgentData && navigator.userAgentData.platform) return navigator.userAgentData.platform;
      return navigator.platform || '';
    } catch (e) { return ''; }
  }

  function event(payload) {
    return makeEvent(payload, meta);
  }

  // РќРµ Р±Р»РѕРєРёСЂСѓРµС‚ UI: РїСЂРё СЃР±РѕРµ Р‘Р” СЃРѕР±С‹С‚РёРµ СѓС…РѕРґРёС‚ РІ fallback-РѕС‡РµСЂРµРґСЊ.
  function log(payload) {
    let ev;
    try { ev = event(payload); } catch (e) { console.error('[audit] event build failed:', e); return null; }
    // Р”Рѕ РёРЅРёС†РёР°Р»РёР·Р°С†РёРё Р‘Р” СЌС‚Рѕ РЅРµ РѕС€РёР±РєР°: РєРѕРїРёРј РІ fallback Рё Р·Р°РїРёС€РµРј РЅР° APP_START.
    if (!DB.isReady()) {
      queueEvent(ev);
      return ev;
    }
    try {
      const res = DB.addLog(ev);
      if (res && typeof res.catch === 'function') {
        res.catch(err => {
          queueEvent(ev);
          console.error('[audit] DB addLog failed:', err);
        });
      }
    } catch (err) {
      queueEvent(ev);
      console.error('[audit] DB addLog threw:', err);
    }
    return ev;
  }

  function error(context, err, details) {
    try {
      return log(errorEvent(context, err, { ...meta, details }));
    } catch (e) {
      console.error('[audit] error() failed:', e);
      return null;
    }
  }

  // РџРµСЂРµРЅРѕСЃ РЅР°РєРѕРїР»РµРЅРЅРѕР№ РѕС‡РµСЂРµРґРё РІ Р‘Р” (APP_START).
  // РЎРЅР°С‡Р°Р»Р° addLog, СѓРґР°Р»РµРЅРёРµ вЂ” С‚РѕР»СЊРєРѕ РїРѕСЃР»Рµ СѓСЃРїРµС…Р°; СЃР±РѕР№РЅС‹Рµ РІРѕР·РІСЂР°С‰Р°СЋС‚СЃСЏ РІ РѕС‡РµСЂРµРґСЊ.
  async function flush() {
    const res = await flushAuditQueue(fallback, ev => DB.addLog(ev));
    if (res.lastError) console.error('[audit] flush failed:', res.lastError);
    return res.written;
  }

  async function buildExport() {
    let logs;
    try {
      logs = await readAuditLogs(() => DB.getAllLogs());
    } catch (err) {
      // РЎР±РѕР№ С‡С‚РµРЅРёСЏ РЅРµ РјР°СЃРєРёСЂСѓРµРј РїСѓСЃС‚С‹Рј СЃРїРёСЃРєРѕРј (R-1): РЅР°СЂСѓР¶Сѓ вЂ” РѕС€РёР±РєР°.
      console.error('[audit] buildExport DB:', err);
      throw err;
    }
    // Pending РёР· fallback РїРѕРґРјРµС€РёРІР°СЋС‚СЃСЏ СЃ РґРµРґСѓРїР»РёРєР°С†РёРµР№ РїРѕ eventId (R-11).
    const pendingEvents = fallback.snapshot();
    return buildAuditExport(logs, {
      ...meta,
      userAgent: userAgent(),
      platform: platform(),
      pendingEvents,
      pending: pendingEvents.length,
      lost: fallback.lost()
    });
  }

  async function copy() {
    const data = await buildExport();
    return JSON.stringify(data, null, 2);
  }

  return { meta, event, log, error, flush, buildExport, copy };
})();

const WordLearningService = {
  async onCorrection(text, fromBranch, toBranch, now, originalSeedConf, noteId) {
    if (originalSeedConf >= TUNING.HIGH_CONFIDENCE_GUARD) return;
    const stems = Tokenizer.stems(text);
    if (stems.length === 0) return;
    for (const stem of stems) {
      const all = await DB.getAllEvidence();
      const existing = all.find(e => e.stem === stem && e.branch === toBranch);
      const updated = existing
        ? { ...existing, evidence: existing.evidence + 1, lastSeenAt: now,
            noteIds: existing.noteIds ? [...new Set([...existing.noteIds, noteId])] : [noteId],
            distinctNotes: new Set([...(existing.noteIds || []), noteId]).size }
        : { stem, branch: toBranch, evidence: 1, distinctNotes: 1, lastSeenAt: now,
            noteIds: [noteId] };
      await DB.putEvidence(updated);
      await this.recomputeMeta(stem);
    }
  },
  async recomputeMeta(stem) {
    const all = await DB.getAllEvidence();
    const rows = all.filter(e => e.stem === stem && e.evidence > 0);
    if (rows.length === 0) return;
    const total = rows.reduce((s, r) => s + r.evidence, 0);
    const best = rows.reduce((a, b) => a.evidence > b.evidence ? a : b);
    const ratio = best.evidence / total;
    const existing = (await DB.getAllMeta()).find(m => m.stem === stem) || {};
    const state = (best.evidence >= TUNING.CONFIRMED_MIN_EVIDENCE && best.distinctNotes >= TUNING.CONFIRMED_MIN_DISTINCT_NOTES && ratio >= TUNING.CONFIRMED_MIN_RATIO)
      ? 'CONFIRMED'
      : (best.distinctNotes >= TUNING.PROVISIONAL_MIN_DISTINCT_NOTES ? 'PROVISIONAL' : 'CANDIDATE');
    await DB.putMeta({ stem, state, distinctNotes: best.distinctNotes, userCurated: existing.userCurated || false });
  },
  async effectiveBranch(stem, allMeta, allEvidence) {
    const meta = Array.isArray(allMeta) ? allMeta : await DB.getAllMeta();
    const m = meta.find(x => x.stem === stem);
    if (!m || m.state === 'CANDIDATE') return null;
    const ev = Array.isArray(allEvidence) ? allEvidence : await DB.getAllEvidence();
    const rows = ev.filter(e => e.stem === stem && e.evidence > 0);
    if (rows.length === 0) return null;
    const best = rows.reduce((a, b) => a.evidence > b.evidence ? a : b);
    const total = rows.reduce((s, r) => s + r.evidence, 0);
    const ratio = best.evidence / total;
    if (ratio < TUNING.CONFLICT_RATIO_THRESHOLD) return null;
    const conf = m.state === 'CONFIRMED' ? Math.max(ratio, TUNING.LEARNED_CONFIRMED_CONFIDENCE) : Math.max(ratio, TUNING.LEARNED_MIN_CONFIDENCE);
    return { branch: best.branch, confidence: conf };
  }
};

async function classify(text, ctx) {
  const stems = Tokenizer.stems(text);
  if (stems.length === 0) return { branch: '', source: 'NONE', confidence: 0, matched: '' };
  
  // batch-С‡С‚РµРЅРёРµ evidence + meta РѕРґРЅРёРј РІС‹Р·РѕРІРѕРј
  const [allEvidence, allMeta] = await Promise.all([DB.getAllEvidence(), DB.getAllMeta()]);
  
  // 1. USER_OVERRIDE вЂ” РјР°РєСЃРёРјР°Р»СЊРЅС‹Р№ РїСЂРёРѕСЂРёС‚РµС‚
  for (const s of stems) {
    const override = UserOverrideService.findOverride(s, allMeta, allEvidence);
    if (override) return override;
  }
  // РђР±Р±СЂРµРІРёР°С‚СѓСЂС‹ РёС‰СѓС‚СЃСЏ РїРѕ a: РїСЂРµС„РёРєСЃСѓ
  const tokens = Tokenizer.tokens(text);
  for (const tok of tokens) {
    const override = UserOverrideService.findOverride(tok.stem, allMeta, allEvidence);
    if (override) return override;
  }
  
  // 2. SEED (Р±РёРіСЂР°РјРјС‹ + СЃР»РѕРІР° + fuzzy)
  const seedResult = SeedsClassifier.classify(text);
  if (seedResult && seedResult.confidence >= TUNING.SEED_HIGH_CONFIDENCE) return { ...seedResult, source: 'SEED' };
  
  // 3. Learned CONFIRMED
  const learnedHits = [];
  for (const stem of stems) {
    try {
      const r = await effectiveBranch(stem, allMeta, allEvidence);
      if (r) learnedHits.push({ stem, branch: r.branch, confidence: r.confidence });
    } catch (e) { console.error('effectiveBranch error:', e); Audit.error('note', e, { action: 'effectiveBranch', stem }); }
  }
  const confirmed = learnedHits.filter(h => h.confidence >= TUNING.LEARNED_CONFIRMED_CONFIDENCE).sort((a,b) => b.confidence - a.confidence)[0];
  if (confirmed) return { branch: confirmed.branch, source: 'LEARNED_CONFIRMED', confidence: confirmed.confidence, matched: confirmed.stem };
  
  // 4. SEED (low confidence)
  if (seedResult) return { ...seedResult, source: 'SEED' };
  
  // 5. Learned PROVISIONAL
  const provisional = learnedHits.filter(h => h.confidence >= TUNING.LEARNED_MIN_CONFIDENCE).sort((a,b) => b.confidence - a.confidence)[0];
  if (provisional) return { branch: provisional.branch, source: 'LEARNED_PROVISIONAL', confidence: provisional.confidence, matched: provisional.stem };
  
  // 6. TIME_FALLBACK / NONE
  if (ctx.bootMs < TUNING.MIN_BOOT_MS_FOR_FALLBACK) return fallbackGuard({ branch: '', source: 'NONE', confidence: 0, matched: '' }, ctx.wordCount);
  const h = ctx.hour, weekend = ctx.isWeekend;
  let fb = null;
  if (!weekend && h >= 9 && h <= 17) fb = { branch: 'rabota', confidence: 0.35 };
  else if (!weekend && h >= 18 && h <= 22) fb = { branch: 'byt', confidence: 0.30 };
  else if (weekend) fb = { branch: 'byt', confidence: 0.25 };
  if (fb) return fallbackGuard({ branch: fb.branch, source: 'TIME_FALLBACK', confidence: fb.confidence, matched: '' }, ctx.wordCount);
  return fallbackGuard({ branch: '', source: 'NONE', confidence: 0, matched: '' }, ctx.wordCount);
}

const Corrections = (() => {
  const chains = new Map();
  const timers = new Map();
  return {
    correct(note, newBranch, now = Date.now(), originalSeedConf = 0) {
      if (timers.has(note.id)) clearTimeout(timers.get(note.id));
      let chain = chains.get(note.id);
      if (!chain) {
        chains.set(note.id, { originalBranch: note.branch, noteText: note.text, lastBranch: newBranch, lastTs: now, originalSeedConf });
      } else {
        if (newBranch === chain.originalBranch) { chains.delete(note.id); timers.delete(note.id); updatePendingUI(); return; }
        chain.lastBranch = newBranch; chain.lastTs = now;
      }
      updatePendingUI();
      timers.set(note.id, setTimeout(async () => {
        const c = chains.get(note.id);
        if (c && c.lastBranch !== c.originalBranch) {
          try {
            // M3-LEARN: override С‡РµСЂРµР· UserOverrideService (Р±РµР· guard)
            const now = Date.now();
            const createdStems = await UserOverrideService.override(c.noteText, c.lastBranch, note.id, now, DB);
            // РЎС‚Р°СЂРѕРµ РѕР±СѓС‡РµРЅРёРµ С‚РѕР¶Рµ СЂР°Р±РѕС‚Р°РµС‚ (РґР»СЏ learned, РЅРѕ guard РѕСЃС‚Р°С‘С‚СЃСЏ)
            await WordLearningService.onCorrection(c.noteText, c.originalBranch, c.lastBranch, now, c.originalSeedConf, note.id);
            Audit.log({ ts: now, type: 'CORRECT', source: 'ui', result: 'ok', noteId: note.id, from: c.originalBranch, to: c.lastBranch });
            Audit.log({ ts: now, type: 'BRANCH_CHANGE', source: 'ui', result: 'ok', noteId: note.id, from: c.originalBranch, to: c.lastBranch });
            const notes = await DB.getAllNotes();
            const n = notes.find(x => x.id === note.id);
            if (n) {
              n.branch = c.lastBranch;
              n.branchSource = 'USER_CORRECTED';
              n.correctionCount = (n.correctionCount || 0) + 1;
              await DB.putNote(n);
              await loadNotes();
              await render();
              // toast СЃ СѓС‡С‘С‚РѕРј Р»РёСЃС‚РѕРІ + undo
              const cur = state.notes.find(x => x.id === note.id);
              if (cur) {
                const tgt = noteTargetSheet(cur, computeSheets(state.notes));
                if (tgt !== state.activeSheet) {
                  toast(`Р—Р°РїРѕРјРЅРёР»: в†’ ${BRANCHES[c.lastBranch]?.name || 'РїСѓСЃС‚Рѕ'} В· РЅР° Р»РёСЃС‚Рµ`, { actionLabel: 'РћС‚РєСЂС‹С‚СЊ', onAction: () => switchSheetTo(tgt), duration: 4000 });
                } else {
                  showOverrideToast(createdStems, c.lastBranch, note.id);
                }
              }
            }
          } catch (e) { console.error('correction commit error:', e); Audit.error('db', e, { action: 'correctionCommit', noteId: note.id }); }
        }
        chains.delete(note.id);
        timers.delete(note.id);
        updatePendingUI();
      }, TUNING.CORRECTION_DEBOUNCE_MS));
    },
    pendingCount() { return chains.size; }
  };
})();

function updatePendingUI() {
  const el = document.getElementById('corrPending');
  const n = Corrections.pendingCount();
  if (n > 0) {
    el.textContent = `РєРѕСЂСЂРµРєС†РёСЏ: ${n} В· ${Math.ceil(TUNING.CORRECTION_DEBOUNCE_MS/1000)}СЃ`;
    el.classList.add('show');
  } else {
    el.classList.remove('show');
  }
}

function collectContext(text) {
  const now = Date.now();
  const d = new Date(now);
  const dow = d.getDay();
  const words = text ? text.trim().split(/\s+/).filter(w => w.length > 0) : [];
  const wordCount = words.length;
  const todayStart = startOfDay(now);
  // activeBranches: branches most used today among open notes, sorted desc
  const todayOpen = state.notes.filter(n => n.createdAt >= todayStart && n.completedAt === null);
  const branchCounts = {};
  for (const n of todayOpen) {
    if (n.branch) branchCounts[n.branch] = (branchCounts[n.branch] || 0) + 1;
  }
  const activeBranches = Object.entries(branchCounts)
    .sort((a, b) => b[1] - a[1])
    .map(([branch]) => branch);
  // recentBranches: branches of the last 5 notes created today
  const recentBranches = state.notes
    .filter(n => n.createdAt >= todayStart)
    .sort((a, b) => b.createdAt - a.createdAt)
    .slice(0, 5)
    .map(n => n.branch)
    .filter(Boolean);
  return {
    ts: now, hour: d.getHours(), dayOfWeek: dow,
    isWeekend: dow === 0 || dow === 6,
    bootMs: performance.now(),
    isOnline: navigator.onLine,
    wordCount,
    isBoot: performance.now() < TUNING.MIN_BOOT_MS_FOR_FALLBACK,
    activeBranches,
    recentBranches
  };
}

const state = typeof window !== 'undefined' ? { notes: [], diagMode: false, pendingDelete: null, girlTimer: null, diagTapCount: 0, lastAdd: null, adding: false, trashExpanded: false, activeSheet: null, S_struct: 0.5, eventsCount: 0, lastReward: 0, capsuleUi: initialCapsuleState(), capsuleCount: 0, moodBias: loadBias(window.localStorage), mlConfig: loadConfig(window.localStorage), mlHistory: [], salienceStats: [], lastCalibrationAtEvents: 0, lastMood: null, capsuleIgnoreTimer: null, bandit: loadBandit(window.localStorage), controlProfile: null, shortcutsActive: false } : null;
const addQueue = createSerialQueue();

function liveSheet() { return filterLiveSheet(state.notes, Date.now()); }

function applyMlEvent(ev) {
  const beforeS = state.S_struct;
  const context = contextKey(state);
  const minEvents = getConfigValue(state.mlConfig, 'bandit.minEvents');

  let alpha = getConfigValue(state.mlConfig, 'sStruct.alpha');
  let armChoice = null;
  if (state.eventsCount >= minEvents) {
    armChoice = chooseArm(state.bandit, context, {
      exploration: getConfigValue(state.mlConfig, 'bandit.exploration'),
    });
    alpha = armChoice.alpha;
  }

  const next = applyAuditEventTo(state, ev, { alpha });
  const reward = next.lastReward ?? 0;

  if (armChoice && reward !== 0) {
    state.bandit = updateArm(state.bandit, context, armChoice.alpha, reward);
    saveBandit(window.localStorage, state.bandit);
  }

  state.S_struct = next.S_struct;
  state.eventsCount = next.eventsCount;
  state.lastReward = next.lastReward;

  appendTrainingRecord(
    window.localStorage,
    {
      type: ev?.type ?? 'UNKNOWN',
      context,
      alpha,
      reward,
      S_before: beforeS,
      S_after: state.S_struct,
      eventsCount: state.eventsCount,
      config: {
        thetaSurface: getConfigValue(state.mlConfig, 'salience.thetaSurface'),
        alphaDefault: getConfigValue(state.mlConfig, 'sStruct.alpha'),
      },
    },
    getConfigValue(state.mlConfig, 'training.maxRecords')
  );

  const interval = getConfigValue(state.mlConfig, 'calibration.intervalEvents');
  if (shouldRecalibrate(state.eventsCount, state.lastCalibrationAtEvents, interval)) {
    const cal = computeCalibration(state, { config: state.mlConfig });
    state.mlConfig = cal.config;
    state.lastCalibrationAtEvents = state.eventsCount;
    saveConfig(window.localStorage, state.mlConfig);
  }
}

function showCapsuleToast(count, branchKey) {
  clearTimeout(state.capsuleIgnoreTimer);
  const windowMs = getConfigValue(state.mlConfig, 'capsule.ignoreWindowMs');

  toast(`РЎРІРµСЂРЅСѓР» РІ РєР°РїСЃСѓР»Сѓ В· ${count}`, {
    actionLabel: 'Р Р°Р·РІРµСЂРЅСѓС‚СЊ',
    duration: windowMs,
    onAction: () => {
      clearTimeout(state.capsuleIgnoreTimer);
      state.capsuleIgnoreTimer = null;
      state.capsuleUi = toggleCapsule(state.capsuleUi, branchKey, Date.now());
      applyMlEvent(makeEvent({
        type: 'UNDO_AUTO_COLLAPSE',
        source: 'ui',
        result: 'ok',
        details: { sheet: branchKey, count },
      }));
      render();
    },
  });

  state.capsuleIgnoreTimer = setTimeout(() => {
    if (shouldEmitIgnore(state.capsuleUi, Date.now(), windowMs)) {
      applyMlEvent(makeEvent({
        type: 'IGNORE_CAPSULE',
        source: 'system',
        result: 'ok',
        details: { sheet: branchKey, count },
      }));
      state.capsuleUi = markIgnoreEmitted(state.capsuleUi);
    }
    state.capsuleIgnoreTimer = null;
  }, windowMs + 500);
}

function generateId() {
  if (typeof crypto !== 'undefined' && crypto.randomUUID) return crypto.randomUUID();
  return 'id-' + Date.now().toString(36) + '-' + Math.random().toString(36).slice(2, 10);
}

async function addNote(text) {
  const trimmed = text.trim();
  if (!trimmed || state.adding) return;
  const now = Date.now();
  if (isDuplicateAdd(state.lastAdd, trimmed, now, TUNING.DUPLICATE_ADD_WINDOW_MS)) return;
  state.adding = true;
  try {
    const ctx = collectContext(trimmed);
    const due = DueParser.parse(trimmed, now);
    const cls = await classify(trimmed, ctx);
    const note = {
      id: generateId(),
      text: trimmed, createdAt: now, completedAt: null, reopenedAt: null,
      dueAt: due ? due.dueAt : null,
      dueSource: due ? due.source : 'NONE',
      dueConfidence: due ? due.confidence : 0,
      branch: cls.branch, branchSource: cls.source, branchConfidence: cls.confidence,
      matchedToken: cls.matched, correctionCount: 0,
      context: ctx, deletedAt: null, schemaVersion: 3
    };
    await DB.putNote(note);
    // M5-001: РёР·РІР»РµС‡РµРЅРёРµ СЃСѓС‰РЅРѕСЃС‚РµР№ Рё РєРѕРєСѓСЂСЂРµРЅС†РёРё
    const entities = extractEntities(trimmed);
    if (entities.length > 0) {
      await DB.putNoteEntities(note.id, entities);
      const pairs = computeCooccurrence(entities);
      for (const p of pairs) {
        await DB.putCooccurrence(p.entityA, p.entityB, 1);
      }
    }
    Audit.log({ ts: now, type: 'CREATE', source: 'ui', result: 'ok', noteId: note.id, branch: cls.branch, text: truncateText(trimmed) });
    state.lastAdd = { text: trimmed, ts: now };
    await loadNotes();
    await render();
    const sheets = computeSheets(state.notes);
    notifyIfOtherSheet(note, sheets);
  } finally {
    state.adding = false;
  }
}

async function toggleNote(id) {
  const n = state.notes.find(x => x.id === id);
    if (!n) return;
    hapticLight();
    const now = Date.now();
  const completing = n.completedAt === null;
  n.completedAt = completing ? now : null;
  n.reopenedAt = completing ? null : now;
  await DB.putNote(n);
  Audit.log({ ts: now, type: n.completedAt !== null ? 'COMPLETE' : 'REOPEN', source: 'ui', result: 'ok', noteId: n.id });
  const prev = state.activeSheet;
  await render();
  checkSheetDisappear(prev);
}

async function deleteNote(id) {
  const n = state.notes.find(x => x.id === id);
  if (!n) return;
  const hapticFn = window.__hapticSuccess;
  if (hapticFn) hapticFn();
  n.deletedAt = Date.now();
  await DB.putNote(n);
  Audit.log({ ts: n.deletedAt, type: 'DELETE', source: 'ui', result: 'ok', noteId: n.id });
  const prev = state.activeSheet;
  await render();
  checkSheetDisappear(prev);
}

async function restoreNote(id) {
  const n = state.notes.find(x => x.id === id);
  if (!n) return;
  const hapticFn = window.__hapticSuccess;
  if (hapticFn) hapticFn();
  n.deletedAt = null;
  await DB.putNote(n);
  Audit.log({ ts: Date.now(), type: 'RESTORE', source: 'ui', result: 'ok', noteId: n.id });
  // Р’РѕСЃСЃС‚Р°РЅРѕРІР»РµРЅРёРµ РёР· РєРѕСЂР·РёРЅС‹ Рё В«РІРµСЂРЅСѓС‚СЊВ» Р›РёСЃС‚РёРєР° вЂ” РѕРґРЅРѕ Рё С‚Рѕ Р¶Рµ РґРµР№СЃС‚РІРёРµ РґР»СЏ РїРѕР»СЊР·РѕРІР°С‚РµР»СЏ:
  // РіР°СЃРёРј РїРѕРґСЃРєР°Р·РєСѓ, С‡С‚РѕР±С‹ РїРѕРІС‚РѕСЂРЅРѕРµ В«РІРµСЂРЅСѓС‚СЊВ» РЅРµ РґР°Р»Рѕ Р»РѕР¶РЅС‹Р№ UNDO_DELETE.
  hideGirl();
  state.pendingDelete = null;
  await render();
}

async function undoDelete() {
  if (!state.pendingDelete) return;
  const id = state.pendingDelete;
  const n = state.notes.find(x => x.id === id);
  // Р—Р°РјРµС‚РєР° СѓР¶Рµ РЅРµ СѓРґР°Р»РµРЅР° (РµС‘ РІРµСЂРЅСѓР»Рё РёР· РєРѕСЂР·РёРЅС‹) РёР»Рё РёСЃС‡РµР·Р»Р° вЂ” РЅРµ РїРёС€РµРј Р»РѕР¶РЅС‹Р№ UNDO_DELETE.
  if (!n || n.deletedAt == null) {
    hideGirl();
    return;
  }
  n.deletedAt = null;
  await DB.putNote(n);
  Audit.log({ ts: Date.now(), type: 'UNDO_DELETE', source: 'ui', result: 'ok', noteId: n.id });
  hideGirl();
  await render();
}

async function loadNotes() {
  // РџСЂРёРјРµРЅРёС‚СЊ decay СЃ retire РєРѕ РІСЃРµРј evidence
  try {
    const now = Date.now();
    const evidence = await DB.getAllEvidence();
    const retireAfterMs = TUNING.RETIRE_AFTER_DAYS * 86400000;
    for (const row of evidence) {
      const decayed = applyDecay(row, now);
      if (decayed !== row) {
        await DB.putEvidence(decayed);
        await WordLearningService.recomputeMeta(row.stem);
      }
      // Retire: СѓРґР°Р»РёС‚СЊ РµСЃР»Рё evidence=0 Рё РёСЃС‚С‘Рє RETIRE_AFTER_DAYS
      if (decayed.evidence <= 0 && now - (decayed.lastSeenAt || now) > retireAfterMs) {
        if (!decayed.userCurated) {
          await DB.deleteEvidence([decayed.stem, decayed.branch]);
        }
      }
    }
  } catch (e) { console.error('decay pass error:', e); Audit.error('note', e, { action: 'decayPass' }); }
  state.notes = await DB.getAllNotes();
}

function formatDue(dueAt) {
  const now = new Date(); now.setHours(0,0,0,0);
  const d = new Date(dueAt);
  const dDay = new Date(d); dDay.setHours(0,0,0,0);
  const dayDiff = Math.round((dDay - now) / 86400000);
  const hh = d.getHours().toString().padStart(2,'0');
  const mm = d.getMinutes().toString().padStart(2,'0');
  const months = ['СЏРЅРІ','С„РµРІ','РјР°СЂ','Р°РїСЂ','РјР°СЏ','РёСЋРЅ','РёСЋР»','Р°РІРі','СЃРµРЅ','РѕРєС‚','РЅРѕСЏ','РґРµРє'];
  let dayLabel;
  if (dayDiff === 0) dayLabel = 'СЃРµРіРѕРґРЅСЏ';
  else if (dayDiff === 1) dayLabel = 'Р·Р°РІС‚СЂР°';
  else if (dayDiff === 2) dayLabel = 'РїРѕСЃР»РµР·Р°РІС‚СЂР°';
  else if (dayDiff === -1) dayLabel = 'РІС‡РµСЂР°';
  else dayLabel = `${d.getDate()} ${months[d.getMonth()]}`;
  const timeLabel = `${hh}:${mm}`;
  if (timeLabel === '23:59') return dayLabel;
  return `${dayLabel} ${timeLabel}`;
}

function formatTimeAgo(ts) {
  const diff = Date.now() - ts;
  const mins = Math.floor(diff / 60000);
  if (mins < 1) return 'С‚РѕР»СЊРєРѕ С‡С‚Рѕ';
  if (mins < 60) return `${mins} РјРёРЅ РЅР°Р·Р°Рґ`;
  const hours = Math.floor(mins / 60);
  if (hours < 24) return `${hours} С‡ РЅР°Р·Р°Рґ`;
  const days = Math.floor(hours / 24);
  return `${days} РґРЅ РЅР°Р·Р°Рґ`;
}

function formatTimeUntil(ts) {
  const diff = ts - Date.now();
  if (diff < 0) return 'РїСЂРѕСЃСЂРѕС‡РµРЅРѕ';
  const mins = Math.floor(diff / 60000);
  if (mins < 60) return `С‡РµСЂРµР· ${mins} РјРёРЅ`;
  const hours = Math.floor(mins / 60);
  if (hours < 24) return `С‡РµСЂРµР· ${hours} С‡`;
  const days = Math.floor(hours / 24);
  return `С‡РµСЂРµР· ${days} РґРЅ`;
}

function formatDate(ts) {
  const d = new Date(ts);
  const days = ['РІРѕСЃРєСЂРµСЃРµРЅСЊРµ','РїРѕРЅРµРґРµР»СЊРЅРёРє','РІС‚РѕСЂРЅРёРє','СЃСЂРµРґР°','С‡РµС‚РІРµСЂРі','РїСЏС‚РЅРёС†Р°','СЃСѓР±Р±РѕС‚Р°'];
  const months = ['СЏРЅРІР°СЂСЏ','С„РµРІСЂР°Р»СЏ','РјР°СЂС‚Р°','Р°РїСЂРµР»СЏ','РјР°СЏ','РёСЋРЅСЏ','РёСЋР»СЏ','Р°РІРіСѓСЃС‚Р°','СЃРµРЅС‚СЏР±СЂСЏ','РѕРєС‚СЏР±СЂСЏ','РЅРѕСЏР±СЂСЏ','РґРµРєР°Р±СЂСЏ'];
  return `${days[d.getDay()]}, ${d.getDate()} ${months[d.getMonth()]}`;
}

function branchStyle(branch) {
  const b = BRANCHES[branch] || { color: 'var(--branch-none)', form: 'solid' };
  const c = b.color;
  if (b.form === 'solid') return `background: ${c}`;
  if (b.form === 'dashed') return `background: repeating-linear-gradient(to bottom, ${c} 0 4px, transparent 4px 8px)`;
  if (b.form === 'dotted') return `background: radial-gradient(circle, ${c} 1.5px, transparent 1.5px) 0 0 / 4px 4px`;
  if (b.form === 'wavy') return `background: repeating-linear-gradient(45deg, ${c}, ${c} 2px, transparent 2px, transparent 6px)`;
  if (b.form === 'double') return `background: linear-gradient(to right, ${c} 30%, transparent 30%, transparent 70%, ${c} 70%)`;
  return `background: ${c}`;
}

function escapeHtml(s) {
  if (s == null) return '';
  return String(s).replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
}

function renderSheetBar(sheets, activeKey) {
  const bar = document.getElementById('sheetBar');
  if (sheets.length <= 1) {
    bar.hidden = true;
    return;
  }
  bar.hidden = false;
  // Р—Р°РіРѕР»РѕРІРѕРє
  const active = sheets.find(s => s.key === activeKey) || sheets[0];
  document.getElementById('sheetTitle').textContent = `${active.title} В· ${active.count}`;
  // РўРѕС‡РєРё
  const dots = document.getElementById('sheetDots');
  dots.innerHTML = sheets.map(s => {
    const isActive = s.key === activeKey;
    const color = s.key === null ? 'var(--accent)' : `var(--branch-${s.key})`;
    return `<button class="sheet-dot${isActive ? ' active' : ''}" type="button" data-sheet="${s.key === null ? 'main' : s.key}" style="--dot-color: ${color}" aria-label="${s.title}, Р·Р°РјРµС‚РѕРє: ${s.count}" ${isActive ? 'aria-current="page"' : ''}></button>`;
  }).join('');
  // РЎС‚СЂРµР»РєРё
  const idx = sheets.indexOf(active);
  document.getElementById('sheetPrev').disabled = idx <= 0;
  document.getElementById('sheetNext').disabled = idx >= sheets.length - 1;
}

function switchSheetTo(key) {
  const sheets = computeSheets(state.notes);
  if (key !== null) key = resolveActiveSheet(sheets, key);
  if (key === state.activeSheet) return;
    state.activeSheet = key;
    state.capsuleUi = closeCapsuleOnSheetChange(state.capsuleUi, key);
    render();
  document.getElementById('list').scrollTop = 0;
    hapticLight();
    Audit.log({ type: 'UI', source: 'ui', result: 'ok', details: { action: 'sheetSwitch', sheet: key ?? 'main' } });
    if (key != null) {
      const ev = makeEvent({ type: 'OPEN_BRANCH_SHEET', source: 'ui', result: 'ok', details: { sheet: key } });
            applyMlEvent(ev);
    }
  }

function switchSheetBy(delta) {
  const sheets = computeSheets(state.notes);
  const next = shiftSheet(sheets, state.activeSheet, delta);
  if (next === null || next === state.activeSheet) return;
  switchSheetTo(next);
}

function noteTargetSheet(note, sheets) {
  const overflow = new Set(overflowKeys(sheets));
  return (note.branch && overflow.has(note.branch)) ? note.branch : null;
}

function notifyIfOtherSheet(note, sheets) {
  const target = noteTargetSheet(note, sheets);
  if (target === state.activeSheet) return;
  const title = target === null ? 'РіР»Р°РІРЅРѕРј' : `В«${sheetTitle(target)}В»`;
  toast(`Р—Р°РјРµС‚РєР° РЅР° ${title}`, { actionLabel: 'РћС‚РєСЂС‹С‚СЊ', onAction: () => switchSheetTo(target), duration: 4000 });
}

function checkSheetDisappear(prevActive) {
  if (prevActive === null) return;
  const sheets = computeSheets(state.notes);
  if (!resolveActiveSheet(sheets, prevActive)) {
    toast(`Р›РёСЃС‚ В«${sheetTitle(prevActive)}В» СЃРІРµСЂРЅСѓР»СЃСЏ вЂ” Р·Р°РјРµС‚РєРё СЃРЅРѕРІР° РЅР° РіР»Р°РІРЅРѕРј`);
  }
}

async function render() {
  document.getElementById('dateTitle').textContent = 'РЎРµРіРѕРґРЅСЏ';
  document.getElementById('dateSub').textContent = formatDate(Date.now());
  const list = document.getElementById('list');
  const now = Date.now();

  // Р›РёСЃС‚С‹
  const sheets = computeSheets(state.notes);
  state.activeSheet = resolveActiveSheet(sheets, state.activeSheet);
  const activeKey = state.activeSheet;
  const overflow = new Set(overflowKeys(sheets));

  // Р–РёРІРѕР№ Р»РёСЃС‚, РѕС‚С„РёР»СЊС‚СЂРѕРІР°РЅРЅС‹Р№ РїРѕ Р°РєС‚РёРІРЅРѕРјСѓ Р»РёСЃС‚Сѓ
    const allSheet = liveSheet();
    const sheet = filterBySheet(allSheet, activeKey, overflow);
    const open = sheet.filter(n => n.completedAt === null);
    const closed = sheet.filter(n => n.completedAt !== null);
    // РќР°СЃС‚СЂРѕРµРЅРёРµ Р»РёСЃС‚Р°: С‡РёСЃС‚Р°СЏ С„СѓРЅРєС†РёСЏ, render() С‚РѕР»СЊРєРѕ РїСЂРёРјРµРЅСЏРµС‚ СЂРµР·СѓР»СЊС‚Р°С‚
    const mood = computeMood(sheet, {
      branchKey: activeKey ?? null,
      bias: state.moodBias ?? 0,
      now,
    });
    const moodVars = cssVarsForMood(mood.oklch);
    for (const [k, v] of Object.entries(moodVars)) {
      document.documentElement.style.setProperty(k, v);
    }
    state.lastMood = mood;
        const prevMl = state.mlHistory[state.mlHistory.length - 1];
        const nextMl = { t: now, S: state.S_struct, C: mood.C_tension };
        if (!prevMl || prevMl.S !== nextMl.S || prevMl.C !== nextMl.C) {
          state.mlHistory = pushHistory(state.mlHistory, nextMl);
        }
        // РџСЂРѕСЃР°С‡РёРІР°РЅРёРµ: surfaced вЂ” РЅР° Р»РёСЃС‚, РѕСЃС‚Р°Р»СЊРЅРѕРµ вЂ” РєР°РїСЃСѓР»Р° (Р°РєРєРѕСЂРґРµРѕРЅ UI вЂ” РїРѕР·Р¶Рµ)
                const openCountBefore = open.length;
            const { surfaced, capsule } = partitionNotes(open, {
          S_struct: state.S_struct ?? 0.5,
          thetaSurface: getConfigValue(state.mlConfig, 'salience.thetaSurface'),
          salienceFn: (note, o) => computeSalience(note, { now: o.now }),
        });
    open.length = 0;
        open.push(...surfaced);
        state.capsuleCount = capsule ? capsule.count : 0;
                const hadCapsuleBefore = state.capsuleUi.appearedBranchKey !== null;
                        if (openCountBefore > 0) {
                          state.salienceStats = appendSalienceSample(state.salienceStats, { openCount: openCountBefore, surfacedCount: surfaced.length, t: now });
                        }
                        state.capsuleUi = trackCapsuleAppearance(state.capsuleUi, !!capsule, activeKey, now);

                        if (!capsule) {
                          clearTimeout(state.capsuleIgnoreTimer);
                          state.capsuleIgnoreTimer = null;
                        } else if (!hadCapsuleBefore) {
                          showCapsuleToast(capsule.count, activeKey);
                        }
  open.sort((a,b) => {
    const sa = DueStateCalculator.sortKey(DueStateCalculator.of(a, now));
    const sb = DueStateCalculator.sortKey(DueStateCalculator.of(b, now));
    if (sa !== sb) return sa - sb;
    if (a.dueAt && b.dueAt) return a.dueAt - b.dueAt;
    if (a.dueAt) return -1;
    if (b.dueAt) return 1;
    return b.createdAt - a.createdAt;
  });
  closed.sort((a,b) => b.completedAt - a.completedAt);

  // В«РџСЂРѕСЃСЂРѕС‡РµРЅРѕВ»: РЅР° РіР»Р°РІРЅРѕРј РіР»РѕР±Р°Р»СЊРЅРѕРµ, РЅР° Р»РёСЃС‚Рµ РІРµС‚РєРё вЂ” С‚РѕР»СЊРєРѕ РµС‘
  let overdue, rest;
  if (activeKey === null) {
    const allOpen = allSheet.filter(n => n.completedAt === null);
    allOpen.sort((a,b) => {
      const sa = DueStateCalculator.sortKey(DueStateCalculator.of(a, now));
      const sb = DueStateCalculator.sortKey(DueStateCalculator.of(b, now));
      if (sa !== sb) return sa - sb;
      if (a.dueAt && b.dueAt) return a.dueAt - b.dueAt;
      if (a.dueAt) return -1;
      if (b.dueAt) return 1;
      return b.createdAt - a.createdAt;
    });
    overdue = allOpen.filter(n => isOverdue(DueStateCalculator.of(n, now)));
    const overdueIds = new Set(overdue.map(n => n.id));
    rest = open.filter(n => !overdueIds.has(n.id));
  } else {
    overdue = open.filter(n => isOverdue(DueStateCalculator.of(n, now)));
    rest = open.filter(n => !isOverdue(DueStateCalculator.of(n, now)));
  }

  let html = '';
  const sheetEmpty = sheet.length === 0 && overdue.length === 0;
  if (sheetEmpty) {
    if (activeKey === null && sheets.length > 1 && state.notes.some(n => !n.deletedAt && n.completedAt == null)) {
      html += `<div class="empty"><div class="greeting">РќР° РіР»Р°РІРЅРѕРј РїСѓСЃС‚Рѕ.</div>Р’СЃС‘ СЂР°Р·Р»РѕР¶РµРЅРѕ РїРѕ Р»РёСЃС‚Р°Рј вЂ” РїРѕР»РёСЃС‚Р°Р№ РІРЅРёР·Сѓ.</div>`;
    } else if (activeKey !== null) {
      html += `<div class="empty"><div class="greeting">РќР° СЌС‚РѕРј Р»РёСЃС‚Рµ РїСѓСЃС‚Рѕ.</div>Р—Р°РјРµС‚РєРё РІРµСЂРЅСѓС‚СЃСЏ, РєРѕРіРґР° РІРµС‚РєР° СЃРЅРѕРІР° СЂР°Р·СЂР°СЃС‚С‘С‚СЃСЏ.</div>`;
    } else {
      html += `<div class="empty"><div class="greeting">Р–РґСѓ Р·Р°РґР°С‡Рё.</div>Р›РёСЃС‚ РѕС‚РєСЂС‹С‚, РјРµСЃС‚Р° РјРЅРѕРіРѕ.</div>`;
    }
  } else {
    if (overdue.length > 0) {
          html += `<div class="overdue-block" id="overdueBlock"><div class="overdue-head" id="overdueHead"><span>РџСЂРѕСЃСЂРѕС‡РµРЅРѕ В· ${overdue.length}</span><span class="chev">вЂє</span></div><div id="overdueBody"></div></div>`;
        }
        if (capsule) {
              const isOpen = state.capsuleUi.open && state.capsuleUi.branchKey === activeKey;
              html += `<div class="capsule" id="capsuleBlock" data-branch="${activeKey ?? ''}">`;
              html += `<div class="capsule-head" data-action="toggle-capsule">`;
              html += `<span>РљР°РїСЃСѓР»Р° В· ${capsule.count}</span>`;
              html += `<span class="chev ${isOpen ? 'open' : ''}">вЂє</span>`;
              html += `</div>`;
              if (isOpen) {
                html += `<div class="capsule-body">`;
                for (const n of capsule.notes) {
                                  html += renderNoteRow(n, {
                                    variant: 'capsule',
                                    now,
                                    classes: { base: 'capsule-note', capsule: 'note--capsule' },
                                    showBranch: false,
                                    showDue: false,
                                    showPin: false,
                                  });
                                }
                html += `</div>`;
              }
              html += `</div>`;
            }
    // Р”Р°Р№РґР¶РµСЃС‚: С‚РѕР»СЊРєРѕ РЅР° РіР»Р°РІРЅРѕРј
    if (activeKey === null) {
      const alertNotes = overdue.length > 0 || rest.some(n => DueStateCalculator.of(n, now) === DueState.DUE_TODAY);
      if (alertNotes) {
        try {
          const allUrgent = overdue.concat(rest.filter(n => DueStateCalculator.of(n, now) === DueState.DUE_TODAY));
          const entityRecords = await DB.getAllNoteEntities();
          const coocs = await DB.getAllCooccurrence();
          const entitiesByNoteId = {};
          const entityFrequencies = {};
          for (const rec of entityRecords) {
            entitiesByNoteId[rec.noteId] = rec.entities || [];
            for (const ent of (rec.entities || [])) {
              entityFrequencies[ent] = (entityFrequencies[ent] || 0) + 1;
            }
          }
          const clusters = clusterNotes(allUrgent, entitiesByNoteId, coocs, entityFrequencies);
          if (clusters.size > 0) {
            const maxHint = TUNING.DIGEST_MAX_CLUSTER_HINT;
            html += `<div class="digest-block">`;
            html += `<div class="digest-head">рџ“Њ Р”Р°Р№РґР¶РµСЃС‚ В· ${clusters.size} С‚РµРјС‹</div>`;
            let groupIndex = 1;
            for (const [, noteIds] of clusters) {
              const showIds = noteIds.slice(0, maxHint);
              const extra = noteIds.length > maxHint ? `<span class="digest-extra"> +${noteIds.length - maxHint}</span>` : '';
              html += `<div class="digest-cluster">`;
              html += `<div class="digest-cluster-head">РіСЂСѓРїРїР° ${groupIndex}</div>`;
              for (const nid of showIds) {
                const n = allUrgent.find(x => x.id === nid);
                if (n) {
                  html += `<div class="digest-item" data-id="${escapeHtml(nid)}"><span>В· ${escapeHtml(n.text)}</span></div>`;
                }
              }
              if (extra) html += `<div class="digest-item">${extra}</div>`;
              html += `</div>`;
              groupIndex++;
            }
            html += `</div>`;
          }
        } catch (e) {
          console.error('digest error:', e);
        }
      }
    }
    rest.forEach(n => html += renderNote(n, now));
    if (closed.length > 0) {
      html += `<div class="section-head">РЎРґРµР»Р°РЅРѕ СЃРµРіРѕРґРЅСЏ В· ${closed.length}</div>`;
      closed.forEach(n => html += renderNote(n, now));
    }
  }
  const allDeleted = filterDeletedToday(state.notes, now);
  const deleted = filterBySheet(allDeleted, activeKey, overflow);
  if (deleted.length > 0) {
    html += `<div class="trash-block ${state.trashExpanded ? 'expanded' : ''}" id="trashBlock">
      <div class="trash-head" id="trashHead"><span>РљРѕСЂР·РёРЅР° В· ${deleted.length}</span><span class="chev">вЂє</span></div>
      <div class="trash-body" id="trashBody"${state.trashExpanded ? '' : ' hidden'}>${deleted.map(renderDeleted).join('')}</div>
    </div>`;
  }
  list.innerHTML = html;
  const capsuleHead = list.querySelector('.capsule-head[data-action="toggle-capsule"]');
  if (capsuleHead) {
    capsuleHead.onclick = (e) => {
      e.stopPropagation();
      const emitUndo = shouldEmitUndo(state.capsuleUi, Date.now());
      state.capsuleUi = toggleCapsule(state.capsuleUi, activeKey, Date.now());
      if (emitUndo && activeKey != null) {
        const ev = makeEvent({
                  type: 'UNDO_AUTO_COLLAPSE', source: 'ui', result: 'ok',
                  details: { sheet: activeKey },
                });
                applyMlEvent(ev);
      }
      render();
    };
  }
  list.querySelectorAll('[data-restore]').forEach(btn => {
    btn.addEventListener('click', e => {
      e.stopPropagation();
      restoreNote(btn.dataset.restore);
    });
  });
  const trashHead = document.getElementById('trashHead');
  if (trashHead) {
    trashHead.addEventListener('click', () => {
      state.trashExpanded = !state.trashExpanded;
      document.getElementById('trashBlock')?.classList.toggle('expanded', state.trashExpanded);
      const b = document.getElementById('trashBody');
      if (b) b.hidden = !state.trashExpanded;
    });
  }
  if (overdue.length > 0) {
    const body = document.getElementById('overdueBody');
    const block = document.getElementById('overdueBlock');
    const head = document.getElementById('overdueHead');
    let expanded = false;
    const renderBody = () => {
      const show = expanded ? overdue : overdue.slice(0, 2);
      body.innerHTML = show.map(n => `<div class="overdue-item" data-id="${escapeHtml(n.id)}"><span>В· ${escapeHtml(n.text)}</span><span class="due-label">${n.dueAt ? formatDue(n.dueAt) : ''}</span></div>`).join('') + (!expanded && overdue.length > 2 ? `<div class="overdue-more" id="overdueMore">РµС‰С‘ ${overdue.length - 2}</div>` : '');
      body.querySelectorAll('.overdue-item').forEach(el => el.addEventListener('click', () => toggleNote(el.dataset.id)));
      const more = document.getElementById('overdueMore');
      if (more) more.addEventListener('click', () => { expanded = true; renderBody(); });
    };
    renderBody();
    head.addEventListener('click', () => { expanded = !expanded; block.classList.toggle('expanded', expanded); renderBody(); });
  }
  // Р”Р°Р№РґР¶РµСЃС‚: РєР»РёРє РїРѕ Р·Р°РјРµС‚РєРµ в†’ toggle
  list.querySelectorAll('.digest-item[data-id]').forEach(el => {
    el.addEventListener('click', () => toggleNote(el.dataset.id));
  });
  renderSheetBar(sheets, activeKey);
  attachNoteHandlers();
}

function renderNote(n, now) {
  const closed = n.completedAt !== null;
  const dueState = DueStateCalculator.of(n, now);
  const dueLabel = n.dueAt ? formatDue(n.dueAt) : null;
  let dueHtml = '';
  if (dueLabel && !closed) dueHtml = `<div class="note-due ${isOverdue(dueState) ? 'overdue' : ''}">РґРѕ ${dueLabel}</div>`;
  
  // РРЎРџР РђР’Р›Р•РќРћ: РїРѕРґРїРёСЃСЊ СЃСЂРѕРєР° Р¶РёР·РЅРё РІ РґРёР°РіРЅРѕСЃС‚РёРєРµ
  let lifetimeHtml = '';
  if (state.diagMode) {
    const age = formatTimeAgo(n.createdAt);
    const until = n.dueAt ? formatTimeUntil(n.dueAt) : '';
    lifetimeHtml = `<div class="note-lifetime">СЃРѕР·РґР°РЅРѕ ${age}${until ? ` В· СЃСЂРѕРє ${until}` : ''}</div>`;
  }
  
  const diagHtml = `<div class="note-diag"><span class="tag">branch: ${n.branch || '?'}</span><span class="tag">conf: ${(n.branchConfidence || 0).toFixed(2)}</span><span class="tag">src: ${n.branchSource || '?'}</span>${n.matchedToken ? `<span class="tag">tok: ${escapeHtml(n.matchedToken)}</span>` : ''}${n.correctionCount ? `<span class="tag">corr: ${n.correctionCount}</span>` : ''}<span class="tag">state: ${dueState}</span></div>${lifetimeHtml}`;

    return renderNoteRow(n, {
      variant: 'sheet',
      now,
      classes: { completed: 'closed' },
      swipeBg: true,
      swipeBgText: (x) => (x.completedAt != null ? 'СЃРЅСЏС‚СЊ' : 'РІС‹РїРѕР»РЅРµРЅРѕ'),
      branch: true,
      branchStyleFn: branchStyle,
      bodyWrap: true,
      dueHtml: () => dueHtml,
      diagHtml: () => diagHtml,
    });
  }

function renderDeleted(n) {
  return `<div class="note deleted" data-deleted-id="${escapeHtml(n.id)}"><div class="note-branch" style="${branchStyle(n.branch)}"></div><div class="note-body"><div class="note-text">${escapeHtml(n.text)}</div><div class="note-trash-actions"><span class="note-trash-hint">РІ РєРѕСЂР·РёРЅРµ РґРѕ РїРѕР»СѓРЅРѕС‡Рё</span><button class="note-restore" data-restore="${escapeHtml(n.id)}">РІРµСЂРЅСѓС‚СЊ</button></div></div></div>`;
}

function attachNoteHandlers() {
  document.querySelectorAll('.note:not(.deleted)').forEach(el => {
    const id = el.dataset.id;

    // в”Ђв”Ђ РљР°СЃР°РЅРёРµ в”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђ
    let startX = 0, startY = 0, dxRaw = 0, dyRaw = 0;
    let tapStart = 0, longPressed = false, touchTimer = null;
    let multi = false, lastTouchTs = 0;
    const clearTouchTimer = () => { if (touchTimer) { clearTimeout(touchTimer); touchTimer = null; } };
    const resetTouch = () => { dxRaw = 0; dyRaw = 0; longPressed = false; };
    // РџРѕСЃР»Рµ touchend Р±СЂР°СѓР·РµСЂ С€Р»С‘С‚ compatibility mouse events (mousedown в†’ mouseup в†’ click)
    // Рё click. РћСЃРЅРѕРІРЅР°СЏ Р·Р°С‰РёС‚Р° вЂ” preventDefault РІ touchend; guard РЅРёР¶Рµ СЃС‚СЂР°С…СѓРµС‚,
    // РµСЃР»Рё compat-СЃРѕР±С‹С‚РёРµ РІСЃС‘ Р¶Рµ РїСЂРёС€Р»Рѕ (Safari/СЃС‚Р°СЂС‹Рµ Chrome).
    const isCompatMouse = e =>
      (e.sourceCapabilities && e.sourceCapabilities.firesTouchEvents) || Date.now() - lastTouchTs < 700;

    el.addEventListener('touchstart', e => {
      lastTouchTs = Date.now();
      // РљР°СЃР°РЅРёРµ Р·Р°РјРµС‚РєРё Р±РѕР»СЊС€Рµ РЅРµ РїРѕСЂРѕР¶РґР°РµС‚ click (touchend РіР°СЃРёС‚ compatibility
      // СЃРѕР±С‹С‚РёСЏ), РїРѕСЌС‚РѕРјСѓ РѕС‚РєСЂС‹С‚РѕРµ РјРµРЅСЋ Р·Р°РєСЂС‹РІР°РµРј Р·РґРµСЃСЊ вЂ” РґРѕ С„РёРєСЃР° СЌС‚Рѕ РґРµР»Р°Р»
      // document-click. РџРѕРІРµРґРµРЅРёРµ С‚Рѕ Р¶Рµ: С‚Р°Рї РјРёРјРѕ РјРµРЅСЋ РµРіРѕ Р·Р°РєСЂС‹РІР°РµС‚.
      const openMenu = document.getElementById('branchMenu');
      if (openMenu.classList.contains('visible')) openMenu.classList.remove('visible');
      if (e.touches.length !== 1) {          // РІС‚РѕСЂРѕР№ РїР°Р»РµС†: Р¶РµСЃС‚ РѕС‚РјРµРЅСЏРµРј, РјРµРЅСЋ РЅРµ РѕС‚РєСЂС‹РІР°РµРј
        clearTouchTimer();
        multi = true;
        return;
      }
      multi = false;
      startX = e.touches[0].clientX; startY = e.touches[0].clientY;
      const touchX = startX, touchY = startY;
      resetTouch();
      tapStart = Date.now();
      clearTouchTimer();
      touchTimer = setTimeout(() => { longPressed = true; openBranchMenu(id, touchX, touchY); }, TUNING.LONG_PRESS_MS);
    }, { passive: true });

    el.addEventListener('touchmove', e => {
      lastTouchTs = Date.now();
      // РњСѓР»СЊС‚РёС‚Р°С‡: РІС‚РѕСЂРѕР№ РїР°Р»РµС† РјРѕРі Р»РµС‡СЊ РІРЅРµ Р·Р°РјРµС‚РєРё, РїРѕСЌС‚РѕРјСѓ РїСЂРѕРІРµСЂСЏРµРј С‡РёСЃР»Рѕ
      // РєР°СЃР°РЅРёР№, Р° РЅРµ С‚Рѕ, РїРѕРїР°Р» Р»Рё РѕРЅ РІ СЌС‚РѕС‚ СЌР»РµРјРµРЅС‚. Р–РµСЃС‚ РѕС‚РјРµРЅСЏРµРј.
      if (e.touches.length !== 1) { clearTouchTimer(); multi = true; return; }
      dxRaw = e.touches[0].clientX - startX;
      dyRaw = e.touches[0].clientY - startY;
      const ax = Math.abs(dxRaw), ay = Math.abs(dyRaw);
      if (ax > GESTURE.MOVE_THRESHOLD || ay > GESTURE.MOVE_THRESHOLD) clearTouchTimer();
      // РЎРІР°Р№Рї РІР»РµРІРѕ вЂ” РїРѕРґСЃРєР°Р·РєР° В«РІС‹РїРѕР»РЅРµРЅРѕ/СЃРЅСЏС‚СЊВ»; РІРїСЂР°РІРѕ Рё РІРµСЂС‚РёРєР°Р»СЊ РЅРёС‡РµРіРѕ РЅРµ РґРµР»Р°СЋС‚.
      if (dxRaw < -GESTURE.MOVE_THRESHOLD && ax > ay) {
        el.classList.add('swiping');
        el.style.transform = `translateX(${Math.max(dxRaw, -GESTURE.SWIPE_MAX)}px)`;
      } else {
        el.classList.remove('swiping');
        el.style.transform = '';
      }
    }, { passive: true });

    el.addEventListener('touchend', e => {
      // preventDefault РЅР° touchend РѕС‚РјРµРЅСЏРµС‚ compatibility mouse events Рё click:
      // Р±РµР· РЅРµРіРѕ С‚Р°Рї РґР°С‘С‚ РґРІРѕР№РЅРѕР№ toggle, Р° long-press С‚СѓС‚ Р¶Рµ Р·Р°РєСЂС‹РІР°РµС‚ РјРµРЅСЋ.
      e.preventDefault();
      lastTouchTs = Date.now();
      clearTouchTimer();
      // РњСѓР»СЊС‚РёС‚Р°С‡: РІС‚РѕСЂРѕР№ РїР°Р»РµС† РІРЅРµ Р·Р°РјРµС‚РєРё С‚РѕР¶Рµ СЃС‡РёС‚Р°РµС‚СЃСЏ. РџРѕРєР° РЅР° СЌРєСЂР°РЅРµ
      // РѕСЃС‚Р°С‘С‚СЃСЏ РїР°Р»РµС† вЂ” Р¶РµСЃС‚ РЅРµ Р·Р°РІРµСЂС€Р°РµРј Рё РЅРµ РїРµСЂРµРєР»СЋС‡Р°РµРј Р·Р°РјРµС‚РєСѓ.
      if (multi || e.touches.length > 0) {
        el.classList.remove('swiping');
        el.style.transform = '';
        if (e.touches.length === 0) { multi = false; resetTouch(); }
        return;
      }
      const action = resolveTouchAction({ dx: dxRaw, dy: dyRaw, durationMs: Date.now() - tapStart, longPressed });
      el.classList.remove('swiping');
      el.style.transform = '';
      resetTouch();
      // РўРѕР»СЊРєРѕ РІС‹РїРѕР»РЅРµРЅРёРµ/СЃРЅСЏС‚РёРµ. РЈРґР°Р»РµРЅРёРµ РёР· РєР°СЃР°РЅРёР№ РЅРµРІРѕР·РјРѕР¶РЅРѕ.
      if (action === 'toggle') toggleNote(id);
    }, { passive: false });

    el.addEventListener('touchcancel', () => {
      lastTouchTs = Date.now();
      multi = false;
      clearTouchTimer();
      el.classList.remove('swiping');
      el.style.transform = '';
      resetTouch();
    });

    // в”Ђв”Ђ РњС‹С€СЊ в”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђ
    let mouseDown = false, mouseStartX = 0, mouseStartY = 0;
    let mouseMoved = false, mouseLong = false, mouseTimer = null, mouseTapStart = 0;
    const clearMouseTimer = () => { if (mouseTimer) { clearTimeout(mouseTimer); mouseTimer = null; } };

    el.addEventListener('mousedown', e => {
      if (isCompatMouse(e)) return;             // compatibility-СЃРѕР±С‹С‚РёРµ РїРѕСЃР»Рµ РєР°СЃР°РЅРёСЏ
      if (e.button !== 0) return;               // РџРљРњ Рё СЃСЂРµРґРЅСЏСЏ РєРЅРѕРїРєР° РІ Р¶РµСЃС‚Р°С… РЅРµ СѓС‡Р°СЃС‚РІСѓСЋС‚
      mouseDown = true;
      mouseStartX = e.clientX; mouseStartY = e.clientY;
      mouseMoved = false; mouseLong = false;
      mouseTapStart = Date.now();
      clearMouseTimer();
      const mx = e.clientX, my = e.clientY;
      mouseTimer = setTimeout(() => { mouseLong = true; openBranchMenu(id, mx, my); }, TUNING.LONG_PRESS_MS);
    });

    el.addEventListener('mousemove', e => {
      if (isCompatMouse(e)) return;
      if (!mouseDown || !(e.buttons & 1)) return;
      if (Math.abs(e.clientX - mouseStartX) > GESTURE.MOVE_THRESHOLD || Math.abs(e.clientY - mouseStartY) > GESTURE.MOVE_THRESHOLD) {
        mouseMoved = true;
        clearMouseTimer();
      }
    });

    el.addEventListener('mouseup', e => {
      if (isCompatMouse(e)) return;
      clearMouseTimer();
      if (e.button !== 0) { mouseDown = false; return; }
      if (!mouseDown) return;
      mouseDown = false;
      const wasLong = mouseLong;
      const action = resolveMouseAction({ button: 0, moved: mouseMoved, durationMs: Date.now() - mouseTapStart, longPressed: wasLong });
      // РћС‚РїСѓСЃРєР°РЅРёРµ РїРѕСЃР»Рµ long-press: click СЃ target = Р·Р°РјРµС‚РєР° РЅРµ РґРѕР»Р¶РµРЅ Р·Р°РєСЂС‹С‚СЊ
      // РјРµРЅСЋ, СЃРєРѕР»СЊРєРѕ Р±С‹ РЅРё РґР»РёР»РѕСЃСЊ СѓРґРµСЂР¶Р°РЅРёРµ (M-1).
      if (wasLong) suppressMenuClickUntil = Date.now() + 150;
      mouseMoved = false; mouseLong = false;
      // РџРµСЂРµС‚Р°СЃРєРёРІР°РЅРёРµ РјС‹С€СЊСЋ Рё РџРљРњ РґРѕ СЃСЋРґР° РЅРµ РґРѕС…РѕРґСЏС‚; СѓРґР°Р»РµРЅРёСЏ Р·РґРµСЃСЊ РЅРµС‚.
      if (action === 'toggle') toggleNote(id);
    });

    el.addEventListener('mouseleave', () => {
      clearMouseTimer();
      mouseDown = false; mouseMoved = false; mouseLong = false;
    });

    el.addEventListener('contextmenu', e => {
      e.preventDefault();                       // РЅР°С‚РёРІРЅРѕРµ РјРµРЅСЋ РЅРµ РЅСѓР¶РЅРѕ РЅРё РЅР° РјС‹С€Рё, РЅРё РЅР° С‚Р°С‡Рµ
      if (isCompatMouse(e)) return;             // РјРµРЅСЋ СѓР¶Рµ РѕС‚РєСЂС‹С‚Рѕ touch-РІРµС‚РєРѕР№
      clearMouseTimer();
      mouseLong = true;
      openBranchMenu(id, e.clientX, e.clientY);
    });
  });
}

// РџРѕРґР°РІР»РµРЅРёРµ В«РєР»РёРєР°-С…РІРѕСЃС‚Р°В» РѕС‚РєСЂС‹РІР°СЋС‰РµРіРѕ Р¶РµСЃС‚Р° (СЃРёРЅС‚РµС‚РёС‡РµСЃРєРёР№ click РїРѕСЃР»Рµ
// long-press/contextmenu). РџСЂРёРІСЏР·Р°РЅРѕ Рє Р¶РµСЃС‚Сѓ, Р° РЅРµ Рє СЃРєРѕР»СЊР·СЏС‰РµРјСѓ РѕРєРЅСѓ:
// РїРѕСЃР»Рµ РѕС‚РєСЂС‹С‚РёСЏ РјРµРЅСЋ РіР°СЃРёС‚СЃСЏ С‚РѕР»СЊРєРѕ Р±Р»РёР¶Р°Р№С€РёР№ click, Р° РѕСЃРѕР·РЅР°РЅРЅС‹Р№ С‚Р°Рї
// РїРѕ РїСѓРЅРєС‚Сѓ С‡РµСЂРµР· 150+ РјСЃ РїСЂРѕС…РѕРґРёС‚.
let suppressMenuClickUntil = 0;

function openBranchMenu(noteId, x, y) {
  const note = state.notes.find(n => n.id === noteId);
  if (!note) return;
  Audit.log({ type: 'UI', source: 'ui', result: 'ok', noteId: note.id, details: { action: 'openBranchMenu' } });
  const menu = document.getElementById('branchMenu');
  const statuses = branchStatuses(state.notes, BRANCH_KEYS, Date.now())
    .sort((a, b) => Number(a.sleeping) - Number(b.sleeping) || (b.lastUsedAt || 0) - (a.lastUsedAt || 0));
  menu.innerHTML = `<div class="branch-menu-item edit" data-action="edit"><span class="branch-menu-swatch" style="background: var(--muted); display:flex; align-items:center; justify-content:center; font-size:10px; color: var(--bg)">вњЋ</span><span>РР·РјРµРЅРёС‚СЊ С‚РµРєСЃС‚</span></div>
    <div class="branch-menu-item" data-action="share"><span class="branch-menu-swatch" style="background: var(--accent); display:flex; align-items:center; justify-content:center; font-size:10px; color: var(--bg)">в†—</span><span>РџРѕРґРµР»РёС‚СЊСЃСЏ</span></div>`
    + statuses.map(({ key: k, sleeping }) => {
    const isCurrent = note.branch === k;
    const tail = isCurrent
      ? '<span style="margin-left:auto">вњ“</span>'
      : (sleeping ? '<span class="branch-sleep">СЃРїРёС‚</span>' : '');
    return `<div class="branch-menu-item ${isCurrent?'current':''} ${sleeping?'sleeping':''}" data-branch="${k}"><div class="branch-menu-swatch" style="${branchStyle(k)}"></div><span>${BRANCHES[k].name}</span>${tail}</div>`;
  }).join('') + `<div class="branch-menu-item clear" data-branch="">Г— РЈР±СЂР°С‚СЊ РІРµС‚РєСѓ</div>`
    + `<div class="branch-menu-item clear danger" data-action="delete"><span class="branch-menu-swatch" style="background: var(--overdue); display:flex;align-items:center;justify-content:center;font-size:10px;color:var(--bg)">рџ—‘</span><span>РЈРґР°Р»РёС‚СЊ</span></div>`;
  menu.classList.add('visible');
  suppressMenuClickUntil = Date.now() + 150;
  const rect = menu.getBoundingClientRect();
  const { left, top } = placeMenu({
    x, y, vw: window.innerWidth, vh: window.innerHeight,
    menuW: rect.width, menuH: rect.height
  });
  menu.style.left = left + 'px';
  menu.style.top = top + 'px';
  menu.querySelectorAll('.branch-menu-item').forEach(item => {
    item.onclick = (e) => {
      e.stopPropagation();
      if (item.dataset.action === 'edit') {
        menu.classList.remove('visible');
        startEdit(note.id);
        return;
      }
      if (item.dataset.action === 'share') {
              menu.classList.remove('visible');
              (async () => { await shareText(note.text); })();
              return;
            }
      if (item.dataset.action === 'delete') {
        menu.classList.remove('visible');
        Audit.log({ type: 'UI', source: 'ui', result: 'ok', noteId: note.id, details: { action: 'menuDelete' } });
        state.pendingDelete = note.id;
        showGirl();
        deleteNote(note.id);
        return;
      }
      const br = item.dataset.branch;
            const originalSeedConf = (br === '') ? 0 : (note.branchConfidence >= TUNING.SEED_HIGH_CONFIDENCE && note.branchSource === 'SEED' ? note.branchConfidence : 0);
            const fromBranch = note.branch;
            Corrections.correct(note, br, Date.now(), originalSeedConf);
            Audit.log({ ts: Date.now(), type: 'REASSIGN_BRANCH', source: 'ui', result: 'ok', noteId: note.id, details: { from: fromBranch, to: br } });
            const ev = makeEvent({ type: 'REASSIGN_BRANCH', source: 'ui', result: 'ok', noteId: note.id, details: { from: fromBranch, to: br } });
                        applyMlEvent(ev);
                        menu.classList.remove('visible');
    };
  });
}

function startEdit(id) {
  const note = state.notes.find(n => n.id === id);
  if (!note) return;
  const el = document.querySelector(`.note[data-id="${CSS.escape(id)}"] .note-text`);
  if (!el) return;
  Audit.log({ type: 'UI', source: 'ui', result: 'ok', noteId: note.id, details: { action: 'startEdit' } });
  if (!el) return;
  const ta = document.createElement('textarea');
  ta.className = 'note-edit';
  ta.value = note.text;
  ta.rows = 1;
  el.replaceWith(ta);
  const autosize = () => { ta.style.height = 'auto'; ta.style.height = ta.scrollHeight + 'px'; };
  autosize();
  ta.focus();
  ta.setSelectionRange(ta.value.length, ta.value.length);
  ta.addEventListener('input', autosize);
  ['mousedown', 'mouseup', 'click', 'touchstart', 'touchend', 'contextmenu'].forEach(evt =>
    ta.addEventListener(evt, e => e.stopPropagation())
  );
  let done = false;
  const finish = async (save) => {
    if (done) return;
    done = true;
    if (save) {
      const updated = applyTextEdit(note, ta.value, Date.now());
      if (updated) {
        await DB.putNote(updated);
        Audit.log({ ts: Date.now(), type: 'EDIT', source: 'ui', result: 'ok', noteId: note.id, text: truncateText(updated.text) });
        await loadNotes();
        toast('С‚РµРєСЃС‚ РёР·РјРµРЅС‘РЅ');
      }
    }
    await render();
  };
  ta.addEventListener('keydown', e => {
    if ((e.key === 'Enter' || e.key === '\n') && !e.shiftKey) { e.preventDefault(); finish(true); }
    else if (e.key === 'Escape') { e.preventDefault(); finish(false); }
  });
  ta.addEventListener('blur', () => finish(true));
}

typeof document !== 'undefined' && document.addEventListener('click', e => {
  const menu = document.getElementById('branchMenu');
  if (!menu.classList.contains('visible')) return;
  // Р“Р°СЃРёРј С‚РѕР»СЊРєРѕ click-С…РІРѕСЃС‚ РѕС‚РєСЂС‹РІР°СЋС‰РµРіРѕ Р¶РµСЃС‚Р° (СЃРёРЅС‚РµС‚РёС‡РµСЃРєРёР№ click РїРѕСЃР»Рµ
  // long-press/РџРљРњ). РџРѕРґР°РІР»РµРЅРёРµ РєРѕСЂРѕС‚РєРѕРµ Рё РїСЂРёРІСЏР·Р°РЅРѕ Рє Р¶РµСЃС‚Сѓ, РїРѕСЌС‚РѕРјСѓ С‚Р°Рї
  // РїРѕ РїСѓРЅРєС‚Сѓ РјРµРЅСЋ С‡РµСЂРµР· 150+ РјСЃ СЃСЂР°Р±Р°С‚С‹РІР°РµС‚ (M-2), Р° РєР»РёРє РІРЅРµ РјРµРЅСЋ вЂ”
  // Р·Р°РєСЂС‹РІР°РµС‚ РµС‘ (M-1).
  if (Date.now() < suppressMenuClickUntil) { e.stopPropagation(); e.preventDefault(); return; }
  if (!menu.contains(e.target)) menu.classList.remove('visible');
}, true);

const PHRASES = ['РћРЅРѕ СЃРµР№С‡Р°СЃ РїСЂРѕРїР°РґС‘С‚вЂ¦', 'РўРѕС‡РЅРѕ? Р•С‰С‘ С‚СЂРё СЃРµРєСѓРЅРґС‹вЂ¦', 'РЈР№РґС‘С‚. РЈРІРµСЂРµРЅ?', 'РџРѕРґРѕР¶РґРё, РјРѕР¶РЅРѕ РІРµСЂРЅСѓС‚СЊвЂ¦', 'РЈРЅРѕСЃСѓ? РќСѓ Р»Р°РґРЅРѕвЂ¦'];
function showGirl() {
  const girl = document.getElementById('girl');
  document.getElementById('girlPhrase').textContent = PHRASES[Math.floor(Math.random() * PHRASES.length)];
  girl.classList.add('visible');
  const bar = document.getElementById('girlBar');
  bar.style.transition = 'none'; bar.style.width = '100%';
  requestAnimationFrame(() => requestAnimationFrame(() => { bar.style.transition = 'width 3.5s linear'; bar.style.width = '0%'; }));
  clearTimeout(state.girlTimer);
  state.girlTimer = setTimeout(hideGirl, 3700);
}
function hideGirl() {
  document.getElementById('girl').classList.remove('visible');
  state.pendingDelete = null;
  clearTimeout(state.girlTimer);
}

let inputDebounce = null;
const draft = typeof document !== 'undefined' ? document.getElementById('draft') : null;
const hint = typeof document !== 'undefined' ? document.getElementById('inputHint') : null;
typeof draft !== 'undefined' && draft !== null && draft.addEventListener('input', () => {
  draft.style.height = 'auto';
  draft.style.height = draft.scrollHeight + 'px';
  clearTimeout(inputDebounce);
  const text = draft.value.trim();
  if (!text) { hint.innerHTML = ''; return; }
  inputDebounce = setTimeout(async () => {
    try {
      const due = DueParser.parse(text);
      const cls = await classify(text, collectContext());
      let chips = [];
      if (due) chips.push(`<span class="hint-chip due">СЃСЂРѕРє: ${formatDue(due.dueAt)}</span>`);
      if (cls.branch) chips.push(`<span class="hint-chip">РІРµС‚РєР°: ${BRANCHES[cls.branch]?.name || cls.branch} В· ${Math.round(cls.confidence*100)}%</span>`);
      chips.push(`<span class="hint-chip">src: ${cls.source}</span>`);
      hint.innerHTML = chips.join('');
    } catch (e) { console.error('input hint error:', e); Audit.error('note', e, { action: 'inputHint' }); }
  }, 200);
});
typeof draft !== 'undefined' && draft !== null && draft.addEventListener('keydown', e => {
  if ((e.key === 'Enter' || e.key === '\n') && !e.shiftKey) {
    e.preventDefault();
    const text = draft.value.trim();
    if (text) {
      draft.value = '';
      draft.style.height = 'auto';
      hint.innerHTML = '';
      addQueue.enqueue(async () => {
        try {
          await addNote(text);
        } catch (err) {
          console.error('addNote error:', err);
          Audit.error('note', err, { action: 'addNote' });
          toast('РћС€РёР±РєР°: ' + (err && (err.message || err.name)) || String(err));
          if (!draft.value.trim()) {
            draft.value = text;
            draft.style.height = 'auto';
          }
        }
      });
    }
  }
});

typeof document !== 'undefined' && document.getElementById('settingsBtn').addEventListener('click', () => {
  state.diagTapCount++;
  if (state.diagTapCount >= TUNING.DIAGNOSTIC_TAPS_REQUIRED) {
    state.diagMode = !state.diagMode;
    document.body.classList.toggle('diag-on', state.diagMode);
    state.diagTapCount = 0;
    toast(`Р”РёР°РіРЅРѕСЃС‚РёРєР° ${state.diagMode ? 'РІРєР»СЋС‡РµРЅР°' : 'РІС‹РєР»СЋС‡РµРЅР°'}`);
    document.getElementById('footer').textContent = `Р–РёРІРѕР№ Р±Р»РѕРєРЅРѕС‚ В· v0.4 В· РґРёР°РіРЅРѕСЃС‚РёРєР°: ${state.diagMode ? 'РІРєР»' : 'РІС‹РєР»'}`;
    render();
  } else {
    document.getElementById('footer').textContent = `Р–РёРІРѕР№ Р±Р»РѕРєРЅРѕС‚ В· v0.4 В· ${state.diagTapCount}/${TUNING.DIAGNOSTIC_TAPS_REQUIRED} С‚Р°РїРѕРІ`;
  }
});

typeof document !== 'undefined' && document.getElementById('girlUndo').addEventListener('click', undoDelete);
typeof document !== 'undefined' && document.getElementById('girl').addEventListener('click', e => { if (e.target.id !== 'girlUndo') undoDelete(); });

let toastTimer = null;
let overrideUndo = null;

function showOverrideToast(stems, branch, noteId) {
  if (stems.length === 0) return;
  const label = stems.length === 1 ? stems[0] : `${stems[0]} +${stems.length - 1}`;
  overrideUndo = { stems, branch, noteId };
  toast(`Р—Р°РїРѕРјРЅРёР»: ${label} в†’ ${BRANCHES[branch]?.name || branch}`, {
    actionLabel: 'РћС‚РјРµРЅРёС‚СЊ',
    onAction: undoOverride,
    duration: 8000
  });
}

async function undoOverride() {
  if (!overrideUndo) return;
  const { stems, noteId } = overrideUndo;
  overrideUndo = null;
  try {
    for (const stem of stems) {
      const ev = await DB.getAllEvidence();
      const meta = await DB.getAllMeta();
      const existingEv = ev.filter(e => e.stem === stem);
      for (const e of existingEv) {
        await DB.deleteEvidence([e.stem, e.branch]);
      }
      const existingMeta = meta.find(m => m.stem === stem);
      if (existingMeta) {
        if (existingMeta.userCurated) {
          await DB.deleteMeta(stem);
        }
      }
    }
    await loadNotes();
    await render();
    toast('РћС‚РјРµРЅРµРЅРѕ: РѕР±СѓС‡РµРЅРёРµ РІРѕР·РІСЂР°С‰РµРЅРѕ Рє seed');
  } catch (e) {
    console.error('undo override error:', e);
    Audit.error('db', e, { action: 'undoOverride' });
    toast('РћС€РёР±РєР° РѕС‚РјРµРЅС‹');
  }
}

function toast(msg, opts = {}) {
  const t = document.getElementById('toast');
  clearTimeout(toastTimer);
  t.textContent = '';
  t.classList.remove('show', 'actionable');
  const text = document.createTextNode(msg);
  t.appendChild(text);
  const { actionLabel, onAction, duration = 2500 } = opts || {};
  if (actionLabel && typeof onAction === 'function') {
    const btn = document.createElement('button');
    btn.className = 'toast-action';
    btn.type = 'button';
    btn.textContent = actionLabel;
    btn.addEventListener('click', e => { e.stopPropagation(); hideToast(); onAction(); }, { once: true });
    t.appendChild(btn);
    t.classList.add('actionable');
  }
  t.classList.add('show');
  toastTimer = setTimeout(hideToast, duration);
}
function hideToast() {
  const t = document.getElementById('toast');
  t.classList.remove('show');
  clearTimeout(toastTimer);
}

const Monitor = (() => {
  let currentTab = 'overview';
  let logFilter = 'ALL';
  let logSearch = '';

  function open() {
    document.getElementById('monitorBackdrop').classList.add('visible');
    currentTab = 'overview';
    updateTabs();
    renderTab();
    Audit.log({ type: 'UI', source: 'ui', result: 'ok', details: { action: 'monitorOpen' } });
  }

  function close() {
    document.getElementById('monitorBackdrop').classList.remove('visible');
  }

  function updateTabs() {
    document.querySelectorAll('.monitor-tab').forEach(t => {
      t.classList.toggle('active', t.dataset.tab === currentTab);
    });
  }

  function setTab(tab) {
    currentTab = tab;
    updateTabs();
    renderTab();
    Audit.log({ type: 'UI', source: 'ui', result: 'ok', details: { action: 'monitorTab', tab } });
  }

  function renderLearningTab() {
      const data = buildMonitorData(state, {
        history: state.mlHistory,
        features: state.lastMood?.features ?? null,
        mood: state.lastMood ?? null,
        capsuleCount: state.capsuleCount,
        mlConfig: state.mlConfig,
      });

      const spark = buildSparklinePath(
        data.history.map((p) => p.S),
        240, 40, { min: 0, max: 1 }
      );

      const fmt = (v, d = 3) => (v == null ? 'вЂ”' : Number(v).toFixed(d));

          const cal = computeCalibration(state, { config: state.mlConfig });
          const calCount = cal.changes.length;
                const train = summarizeTraining(readTrainingLog(window.localStorage));
                const banditCtx = Object.keys(state.bandit?.contexts ?? {}).length;

                return `
        <div class="ml-panel">
          <div class="ml-row"><span>S_struct</span><b>${fmt(data.S_struct)}</b></div>
          <div class="ml-row"><span>C_tension</span><b>${fmt(data.C_tension)}</b></div>
          <div class="ml-row"><span>moodBias</span><b>${fmt(data.moodBias, 1)}</b></div>
          <div class="ml-row"><span>О”H РІРµС‚РєРё</span><b>${fmt(data.deltaH, 1)}В°</b></div>
          <div class="ml-row"><span>РљР°РїСЃСѓР»Р°</span><b>${data.capsuleCount}</b></div>
          <div class="ml-row"><span>РЎРѕР±С‹С‚РёСЏ</span><b>${data.eventsCount}</b></div>
          <div class="ml-row"><span>РџРѕСЃР»РµРґРЅСЏСЏ РЅР°РіСЂР°РґР°</span><b>${fmt(data.lastReward, 2)}</b></div>
          <div class="ml-row"><span>Оё surface</span><b>${fmt(data.config.thetaSurface, 2)}</b></div>
          <div class="ml-row"><span>О±</span><b>${fmt(data.config.alpha, 2)}</b></div>
        <div class="ml-row"><span>РљР°Р»РёР±СЂРѕРІРєР°</span><b>${calCount === 0 ? 'Р±РµР· РёР·РјРµРЅРµРЅРёР№' : `${calCount} РїСЂР°РІРє.`}</b></div>
          <div class="ml-row"><span>РћР±СѓС‡РµРЅРёРµ В· Р·Р°РїРёСЃРµР№</span><b>${train.total}</b></div>
          <div class="ml-row"><span>РЎСЂРµРґРЅСЏСЏ РЅР°РіСЂР°РґР°</span><b>${train.avgReward.toFixed(3)}</b></div>
          <div class="ml-row"><span>РЎСЂРµРґРЅСЏСЏ О±</span><b>${train.avgAlpha.toFixed(3)}</b></div>
          <div class="ml-row"><span>РљРѕРЅС‚РµРєСЃС‚РѕРІ Р±Р°РЅРґРёС‚Р°</span><b>${banditCtx}</b></div>
          <div class="ml-row"><span>Р‘Р°РЅРґРёС‚ РІРєР»СЋС‡С‘РЅ</span><b>${data.banditEngaged ? 'да' : 'нет'}</b></div>
          <div class="ml-row"><span>РЎРѕР±С‹С‚РёР№ РґРѕ РІРєР»СЋС‡РµРЅРёСЏ</span><b>${data.banditEventsRemaining}</b></div>
          <div class="ml-spark">
            <svg viewBox="0 0 240 40" width="100%" height="40" preserveAspectRatio="none">
              <path d="${spark}" fill="none" stroke="currentColor" stroke-width="1.5"/>
            </svg>
          </div>
        </div>
      `;
    }

  async function renderTab() {
    const body = document.getElementById('monitorBody');
    const footer = document.getElementById('monitorFooter');
    body.innerHTML = '<div class="mon-empty">Р—Р°РіСЂСѓР·РєР°...</div>';
    footer.innerHTML = '';

    try {
      if (currentTab === 'overview') await renderOverview(body, footer);
      else if (currentTab === 'notes') await renderNotes(body, footer);
      else if (currentTab === 'learning') { await renderLearning(body, footer); body.insertAdjacentHTML('beforeend', renderLearningTab()); }
      else if (currentTab === 'logs') await renderLogs(body, footer);
      else if (currentTab === 'backups') await renderBackups(body, footer);
      else if (currentTab === 'settings') await renderSettings(body, footer);
    } catch (e) {
      console.error('Monitor render error:', e);
      Audit.error('render', e, { action: 'monitorRenderTab', tab: currentTab });
      body.innerHTML = `<div class="mon-empty" style="color:var(--overdue)">РћС€РёР±РєР°: ${escapeHtml(e.message)}</div>`;
    }
  }

  async function renderOverview(body, footer) {
    const notes = await DB.getAllNotes();
    const evidence = await DB.getAllEvidence();
    const meta = await DB.getAllMeta();
    const logs = await DB.getAllLogs();
    const now = Date.now();
    const active = notes.filter(n => !n.deletedAt);
    const open = active.filter(n => n.completedAt === null);
    const closed = active.filter(n => n.completedAt !== null);
    const overdue = open.filter(n => isOverdue(DueStateCalculator.of(n, now)));
    const dueToday = open.filter(n => n.dueAt && DueStateCalculator.of(n, now) === DueState.DUE_TODAY);

    const byBranch = {};
    for (const n of open) {
      const b = n.branch || 'none';
      byBranch[b] = (byBranch[b] || 0) + 1;
    }

    body.innerHTML = `
      <div class="mon-stat-grid">
        <div class="mon-stat"><div class="mon-stat-v">${active.length}</div><div class="mon-stat-l">РІСЃРµРіРѕ</div></div>
        <div class="mon-stat"><div class="mon-stat-v">${open.length}</div><div class="mon-stat-l">РѕС‚РєСЂС‹С‚Рѕ</div></div>
        <div class="mon-stat"><div class="mon-stat-v">${closed.length}</div><div class="mon-stat-l">СЃРµРіРѕРґРЅСЏ</div></div>
        <div class="mon-stat"><div class="mon-stat-v" style="color:var(--overdue)">${overdue.length}</div><div class="mon-stat-l">РїСЂРѕСЃСЂРѕС‡РµРЅРѕ</div></div>
        <div class="mon-stat"><div class="mon-stat-v" style="color:var(--due)">${dueToday.length}</div><div class="mon-stat-l">СЃРµРіРѕРґРЅСЏ СЃСЂРѕРє</div></div>
        <div class="mon-stat"><div class="mon-stat-v">${logs.length}</div><div class="mon-stat-l">Р»РѕРіРѕРІ</div></div>
      </div>
      <div class="mon-section-title">Р’РµС‚РєРё (РѕС‚РєСЂС‹С‚С‹Рµ Р·Р°РґР°С‡Рё)</div>
      ${BRANCH_KEYS.map(k => {
        const count = byBranch[k] || 0;
        const b = BRANCHES[k];
        return `<div class="mon-item" style="border-left-color:${b.color}">
          <span class="k">${b.name}:</span> <span class="v">${count}</span>
        </div>`;
      }).join('')}
      ${(byBranch[''] || 0) > 0 ? `<div class="mon-item" style="border-left-color:var(--branch-none)"><span class="k">Р±РµР· РІРµС‚РєРё:</span> <span class="v">${byBranch['']}</span></div>` : ''}
      <div class="mon-section-title">РћР±СѓС‡РµРЅРёРµ</div>
      <div class="mon-item">
        <span class="k">РЎР»РѕРІ РІ СЃР»РѕРІР°СЂРµ:</span> <span class="v">${meta.length}</span><br>
        <span class="k">CONFIRMED:</span> <span class="v">${meta.filter(m => m.state === 'CONFIRMED' && !m.userCurated).length}</span> В· 
        <span class="k">PROVISIONAL:</span> <span class="v">${meta.filter(m => m.state === 'PROVISIONAL' && !m.userCurated).length}</span> В· 
        <span class="k">CANDIDATE:</span> <span class="v">${meta.filter(m => m.state === 'CANDIDATE' && !m.userCurated).length}</span> В· 
        <span class="k">OVERRIDE:</span> <span class="v" style="color:#6d28d9">${meta.filter(m => m.userCurated).length}</span><br>
        <span class="k">Evidence Р·Р°РїРёСЃРµР№:</span> <span class="v">${evidence.length}</span>
      </div>
      <div class="mon-section-title">РЎРёСЃС‚РµРјР°</div>
      <div class="mon-item">
        <span class="k">Р’РµСЂСЃРёСЏ:</span> <span class="v">${APP_VERSION}</span><br>
        <span class="k">Р‘Р”:</span> <span class="v">${DB.isReady() ? 'вњ“ IndexedDB' : 'вњ— РЅРµ РёРЅРёС†РёР°Р»РёР·РёСЂРѕРІР°РЅР°'}</span><br>
        <span class="k">Р”РёР°РіРЅРѕСЃС‚РёРєР°:</span> <span class="v">${state.diagMode ? 'РІРєР»' : 'РІС‹РєР»'}</span><br>
        <span class="k">Р’СЂРµРјСЏ:</span> <span class="v">${new Date().toLocaleString('ru-RU')}</span><br>
        <span class="k">Uptime:</span> <span class="v">${Math.floor(performance.now()/1000)}СЃ</span>
      </div>
    `;
    footer.innerHTML = `
      <button class="monitor-btn primary" id="monExportAll">в¬‡ Р­РєСЃРїРѕСЂС‚ РІСЃРµРіРѕ</button>
      <button class="monitor-btn" id="monImportAll">в¬† РРјРїРѕСЂС‚</button>
      <button class="monitor-btn danger" id="monReset">рџ”„ РЎР±СЂРѕСЃ</button>
      <button class="monitor-btn" id="monRefresh">рџ”„ РћР±РЅРѕРІРёС‚СЊ</button>
    `;
    document.getElementById('monExportAll').onclick = () => exportAll();
    document.getElementById('monImportAll').onclick = () => importAll();
    document.getElementById('monReset').onclick = () => resetToDefault();
    document.getElementById('monRefresh').onclick = () => renderTab();
  }

  async function renderNotes(body, footer) {
    const notes = await DB.getAllNotes();
    const now = Date.now();
    const active = notes.filter(n => !n.deletedAt).sort((a,b) => b.createdAt - a.createdAt);

    body.innerHTML = `
      <div class="mon-section-title">Р’СЃРµ Р·Р°РјРµС‚РєРё (${active.length})</div>
      ${active.length === 0 ? '<div class="mon-empty">РџСѓСЃС‚Рѕ</div>' : active.map(n => {
        const state = DueStateCalculator.of(n, now);
        const stateColor = isOverdue(state) ? 'var(--overdue)' : state === 'DUE_TODAY' ? 'var(--due)' : 'var(--muted)';
        const b = BRANCHES[n.branch] || { name: '?', color: 'var(--branch-none)' };
        return `<div class="mon-item" style="border-left-color:${b.color}">
          <div style="margin-bottom:4px"><strong>${escapeHtml(n.text)}</strong></div>
          <span class="k">id:</span> <span class="v">${escapeHtml(String(n.id).slice(0,8))}вЂ¦</span> В· 
          <span class="k">РІРµС‚РєР°:</span> <span class="v">${b.name}</span> В· 
          <span class="k">src:</span> <span class="v">${n.branchSource || '?'}</span> В· 
          <span class="k">conf:</span> <span class="v">${(n.branchConfidence || 0).toFixed(2)}</span><br>
          ${n.dueAt ? `<span class="k">СЃСЂРѕРє:</span> <span class="v" style="color:${stateColor}">${formatDue(n.dueAt)} [${state}]</span> В· ` : ''}
          <span class="k">СЃРѕР·Рґ:</span> <span class="v">${new Date(n.createdAt).toLocaleString('ru-RU')}</span>
          ${n.completedAt ? ` В· <span class="v" style="color:#047857">вњ“ ${new Date(n.completedAt).toLocaleTimeString('ru-RU')}</span>` : ''}
          ${n.correctionCount ? ` В· <span class="k">corr:</span> <span class="v">${n.correctionCount}</span>` : ''}
        </div>`;
      }).join('')}
    `;
    footer.innerHTML = `
      <button class="monitor-btn primary" id="monExportNotes">в¬‡ Р­РєСЃРїРѕСЂС‚ Р·Р°РјРµС‚РѕРє</button>
      <button class="monitor-btn" id="monRefresh">рџ”„ РћР±РЅРѕРІРёС‚СЊ</button>
    `;
    document.getElementById('monExportNotes').onclick = () => exportNotes();
    document.getElementById('monRefresh').onclick = () => renderTab();
  }

  async function renderLearning(body, footer) {
    const meta = await DB.getAllMeta();
    const evidence = await DB.getAllEvidence();

    const confirmed = meta.filter(m => m.state === 'CONFIRMED' && !m.userCurated).sort((a,b) => b.distinctNotes - a.distinctNotes);
    const overrides = meta.filter(m => m.userCurated).sort((a,b) => (b.updatedAt || 0) - (a.updatedAt || 0));
    const provisional = meta.filter(m => m.state === 'PROVISIONAL' && !m.userCurated).sort((a,b) => b.distinctNotes - a.distinctNotes);
    const candidate = meta.filter(m => m.state === 'CANDIDATE' && !m.userCurated).sort((a,b) => b.distinctNotes - a.distinctNotes);

    const filterStates = ['ALL', 'CONFIRMED', 'PROVISIONAL', 'CANDIDATE'];
    let currentFilter = Monitor.__learningFilter || 'ALL';
    const setFilter = (f) => { Monitor.__learningFilter = f; renderTab(); };

    const filteredMeta = currentFilter === 'ALL' ? meta
      : meta.filter(m => m.state === currentFilter);
    const sortedFiltered = [...filteredMeta].sort((a,b) => {
      const order = { CONFIRMED: 0, PROVISIONAL: 1, CANDIDATE: 2 };
      return (order[a.state] || 3) - (order[b.state] || 3) || b.distinctNotes - a.distinctNotes;
    });

    const renderGroup = (title, items, tagClass) => {
      if (items.length === 0) return '';
      const isOverride = tagClass === 'user';
      return `
        <div class="mon-section-title">${title} (${items.length})</div>
        ${items.map(m => {
          const evForStem = evidence.filter(e => e.stem === m.stem);
          const details = evForStem.map(e => `${e.branch}:${e.evidence}`).join(', ');
          return `<div class="mon-item">
            <span class="tag ${tagClass}">${m.state}</span>
            <strong>${escapeHtml(m.stem)}</strong>
            ${m.userCurated ? '<span class="tag" style="background:rgba(139,92,246,0.15);color:#6d28d9">user</span>' : ''}
            ${isOverride ? `<button class="mon-forget-btn" data-forget-stem="${escapeHtml(m.stem)}" title="Р—Р°Р±С‹С‚СЊ">вњ•</button>` : ''}
            <br>
            <span class="k">Р·Р°РјРµС‚РѕРє:</span> <span class="v">${m.distinctNotes}</span> В· 
            <span class="k">evidence:</span> <span class="v">{${details}}</span>
          </div>`;
        }).join('')}
      `;
    };

    body.innerHTML = `
      <div class="mon-stat-grid">
        <div class="mon-stat"><div class="mon-stat-v">${meta.length}</div><div class="mon-stat-l">СЃР»РѕРІ</div></div>
        <div class="mon-stat"><div class="mon-stat-v">${evidence.length}</div><div class="mon-stat-l">evidence</div></div>
        <div class="mon-stat"><div class="mon-stat-v" style="color:#059669">${confirmed.length}</div><div class="mon-stat-l">CONFIRMED</div></div>
        <div class="mon-stat"><div class="mon-stat-v" style="color:#b45309">${provisional.length}</div><div class="mon-stat-l">PROVISIONAL</div></div>
        <div class="mon-stat"><div class="mon-stat-v" style="color:var(--muted)">${candidate.length}</div><div class="mon-stat-l">CANDIDATE</div></div>
        <div class="mon-stat"><div class="mon-stat-v" style="color:var(--accent)">${confirmed.length + provisional.length}</div><div class="mon-stat-l">РС‚РѕРіРѕ РѕР±СѓС‡РµРЅРѕ</div></div>
      </div>
      <div class="mon-filter">
        ${filterStates.map(f => `<button class="mon-filter-btn ${currentFilter === f ? 'active' : ''}" data-learning-filter="${f}">${f}${f !== 'ALL' ? ` (${meta.filter(m => m.state === f).length})` : ''}</button>`).join('')}
      </div>
      ${currentFilter === 'ALL'
        ? `${renderGroup('РЇРІРЅС‹Рµ РїСЂР°РІРєРё (override)', overrides, 'user')}${renderGroup('CONFIRMED', confirmed, 'confirmed')}${renderGroup('PROVISIONAL', provisional, 'provisional')}${renderGroup('CANDIDATE', candidate, 'candidate')}`
        : sortedFiltered.length === 0 ? '<div class="mon-empty">РќРµС‚ Р·Р°РїРёСЃРµР№ СЌС‚РѕРіРѕ СЃС‚Р°С‚СѓСЃР°</div>'
          : sortedFiltered.map(m => {
            const evForStem = evidence.filter(e => e.stem === m.stem);
            const details = evForStem.map(e => `${e.branch}:${e.evidence}`).join(', ');
            const tagClass = m.state === 'CONFIRMED' ? 'confirmed' : m.state === 'PROVISIONAL' ? 'provisional' : 'candidate';
            return `<div class="mon-item">
              <span class="tag ${tagClass}">${m.state}</span>
              <strong>${escapeHtml(m.stem)}</strong>
              ${m.userCurated ? '<span class="tag" style="background:rgba(139,92,246,0.15);color:#6d28d9">user</span>' : ''}
              <br>
              <span class="k">Р·Р°РјРµС‚РѕРє:</span> <span class="v">${m.distinctNotes}</span> В· 
              <span class="k">evidence:</span> <span class="v">{${details}}</span>
            </div>`;
          }).join('')}
      ${meta.length === 0 ? '<div class="mon-empty">РЎР»РѕРІР°СЂСЊ РїСѓСЃС‚. РЎР»РѕРІР° РїРѕСЏРІР»СЏСЋС‚СЃСЏ РїРѕСЃР»Рµ РєРѕСЂСЂРµРєС†РёР№ РІРµС‚РѕРє (long-press в†’ СЃРјРµРЅРёС‚СЊ РІРµС‚РєСѓ).</div>' : ''}
    `;
    footer.innerHTML = `
      <button class="monitor-btn primary" id="monExportLearning">в¬‡ Р­РєСЃРїРѕСЂС‚ РѕР±СѓС‡РµРЅРёСЏ</button>
      <button class="monitor-btn" id="monExportLearningJSONL">в¬‡ Р­РєСЃРїРѕСЂС‚ JSONL</button>
      <button class="monitor-btn danger" id="monClearLearning">рџ—‘ РћС‡РёСЃС‚РёС‚СЊ РѕР±СѓС‡РµРЅРёРµ</button>
      <button class="monitor-btn" id="monRefresh">рџ”„ РћР±РЅРѕРІРёС‚СЊ</button>
    `;

    document.querySelectorAll('[data-learning-filter]').forEach(btn => {
      btn.onclick = () => setFilter(btn.dataset.learningFilter);
    });
    // M3-LEARN: РєРЅРѕРїРєР° В«Р—Р°Р±С‹С‚СЊВ» РґР»СЏ override
    document.querySelectorAll('[data-forget-stem]').forEach(btn => {
      btn.onclick = async () => {
        const stem = btn.dataset.forgetStem;
        try {
          const evidence = await DB.getAllEvidence();
          for (const e of evidence.filter(x => x.stem === stem)) {
            await DB.deleteEvidence([e.stem, e.branch]);
          }
          await DB.deleteMeta(stem);
          toast(`Override Р·Р°Р±С‹С‚: ${stem}`);
          renderTab();
        } catch (err) {
          Audit.error('db', err, { action: 'forgetOverride' });
          toast('РћС€РёР±РєР°: ' + err.message);
        }
      };
    });
    document.getElementById('monExportLearning').onclick = () => exportLearning();
    document.getElementById('monExportLearningJSONL').onclick = () => exportLearningJSONL();
    document.getElementById('monClearLearning').onclick = async () => {
      if (!confirm('РЈРґР°Р»РёС‚СЊ РІСЃРµ РґР°РЅРЅС‹Рµ РѕР±СѓС‡РµРЅРёСЏ (evidence + meta)? Р—Р°РјРµС‚РєРё РѕСЃС‚Р°РЅСѓС‚СЃСЏ.')) return;
      try {
        for (const e of evidence) await DB.deleteEvidence([e.stem, e.branch]);
        for (const m of meta) await DB.deleteMeta(m.stem);
        toast('РћР±СѓС‡РµРЅРёРµ РѕС‡РёС‰РµРЅРѕ');
        renderTab();
      } catch (err) { Audit.error('db', err, { action: 'clearLearning' }); toast('РћС€РёР±РєР°: ' + err.message); }
    };
    document.getElementById('monRefresh').onclick = () => renderTab();
  }

  async function renderLogs(body, footer) {
    const logs = await DB.getAllLogs();
    const sorted = [...logs].sort((a,b) => b.ts - a.ts);

    const types = typeFilterTypes();
    let filtered = logFilter === 'ALL' ? sorted : sorted.filter(l => l.type === logFilter);
    if (logSearch) {
      const q = logSearch.toLowerCase();
      filtered = filtered.filter(l => 
        (l.text && l.text.toLowerCase().includes(q)) ||
        (l.branch && l.branch.toLowerCase().includes(q)) ||
        (l.from && l.from.toLowerCase().includes(q)) ||
        (l.to && l.to.toLowerCase().includes(q)) ||
        String(l.noteId).toLowerCase().includes(q)
      );
    }

    body.innerHTML = `
      <input type="text" class="mon-search" id="logSearch" placeholder="РџРѕРёСЃРє РїРѕ С‚РµРєСЃС‚Сѓ, РІРµС‚РєРµ, id..." value="${escapeHtml(logSearch)}">
      <div class="mon-filter">
        ${types.map(t => `<button class="mon-filter-btn ${logFilter === t ? 'active' : ''}" data-type="${t}">${t}${t !== 'ALL' ? ` (${sorted.filter(l => l.type === t).length})` : ''}</button>`).join('')}
      </div>
      <div class="mon-section-title">РЎРѕР±С‹С‚РёСЏ (${filtered.length}${filtered.length !== sorted.length ? ` РёР· ${sorted.length}` : ''})</div>
      ${filtered.length === 0 ? '<div class="mon-empty">РќРµС‚ Р·Р°РїРёСЃРµР№</div>' : filtered.slice(0, 200).map(l => {
        const tagClass = typeTagClass(l.type);
        const time = new Date(l.ts).toLocaleString('ru-RU');
        let details = '';
        if (l.type === 'CREATE') details = `<span class="k">С‚РµРєСЃС‚:</span> <span class="v">${escapeHtml(l.text || '?')}</span> В· <span class="k">РІРµС‚РєР°:</span> <span class="v">${l.branch || '?'}</span>`;
        else if (l.type === 'CORRECT') details = `<span class="k">${l.from} в†’ ${l.to}</span>`;
        else details = `<span class="k">noteId:</span> <span class="v">${escapeHtml(String(l.noteId || '').slice(0,8))}</span>`;
        return `<div class="mon-item">
          <span class="tag ${tagClass}">${l.type}</span>
          <span class="k">${time}</span><br>
          ${details}
        </div>`;
      }).join('')}
      ${filtered.length > 200 ? `<div class="mon-empty">РџРѕРєР°Р·Р°РЅС‹ РїРµСЂРІС‹Рµ 200 РёР· ${filtered.length}</div>` : ''}
    `;
    footer.innerHTML = `
      <button class="monitor-btn primary" id="monExportLogs">в¬‡ Р­РєСЃРїРѕСЂС‚ Р»РѕРіРѕРІ</button>
      <button class="monitor-btn primary" id="monDownloadAudit">в¬‡ РЎРєР°С‡Р°С‚СЊ Р°СѓРґРёС‚</button>
      <button class="monitor-btn" id="monCopyAudit">рџ“‹ РљРѕРїРёСЂРѕРІР°С‚СЊ</button>
      <button class="monitor-btn danger" id="monClearLogs">рџ—‘ РћС‡РёСЃС‚РёС‚СЊ Р»РѕРіРё</button>
      <button class="monitor-btn" id="monRefresh">рџ”„ РћР±РЅРѕРІРёС‚СЊ</button>
    `;

    document.getElementById('logSearch').oninput = (e) => {
      logSearch = e.target.value;
      renderTab();
    };
    document.querySelectorAll('.mon-filter-btn').forEach(btn => {
      btn.onclick = () => {
        logFilter = btn.dataset.type;
        renderTab();
      };
    });
    document.getElementById('monExportLogs').onclick = () => exportLogs();
    document.getElementById('monDownloadAudit').onclick = async () => {
      try {
        const data = await Audit.buildExport();
        downloadJSON(data, 'livenotepad-audit');
        Audit.log({
          type: 'EXPORT_AUDIT', source: 'export', result: 'ok',
          counts: data.counts,
          details: { pending: data.pending, lost: data.lost }
        });
        toast(`РђСѓРґРёС‚: ${data.counts.events} СЃРѕР±С‹С‚РёР№${data.pending ? ` (+${data.pending} РІ РѕС‡РµСЂРµРґРё)` : ''}`);
      } catch (e) {
        Audit.error('export', e, { action: 'exportAudit' });
        Audit.log({ type: 'EXPORT_AUDIT', source: 'export', result: 'error', details: { message: (e && (e.message || e.name)) || String(e) } });
        toast('РћС€РёР±РєР° РІС‹РіСЂСѓР·РєРё Р°СѓРґРёС‚Р°');
      }
    };
    document.getElementById('monCopyAudit').onclick = async () => {
      let json = '';
      try { json = await Audit.copy(); }
      catch (e) {
        Audit.error('export', e, { action: 'copyAudit' });
        toast('РћС€РёР±РєР° Р°СѓРґРёС‚Р°');
        return;
      }
      if (navigator.clipboard && typeof navigator.clipboard.writeText === 'function') {
        try {
          await navigator.clipboard.writeText(json);
          Audit.log({ type: 'EXPORT_AUDIT', source: 'export', result: 'ok', details: { method: 'clipboard' } });
          toast('РђСѓРґРёС‚ СЃРєРѕРїРёСЂРѕРІР°РЅ');
          return;
        } catch (e) {
          console.error('[audit] clipboard failed:', e);
          Audit.error('export', e, { action: 'copyAuditClipboard' });
        }
      }
      if (typeof navigator.share === 'function') {
        try {
          await navigator.share({ title: 'Р–РёРІРѕР№ Р±Р»РѕРєРЅРѕС‚ вЂ” Р°СѓРґРёС‚', text: json });
          Audit.log({ type: 'EXPORT_AUDIT', source: 'export', result: 'ok', details: { method: 'share' } });
          return;
        } catch (e) {
          console.error('[audit] share failed:', e);
          Audit.error('export', e, { action: 'copyAuditShare' });
        }
      }
      showAuditTextarea(json);
      Audit.log({ type: 'EXPORT_AUDIT', source: 'export', result: 'ok', details: { method: 'textarea' } });
    };
    document.getElementById('monClearLogs').onclick = async () => {
      if (!confirm('РЈРґР°Р»РёС‚СЊ РІСЃРµ Р»РѕРіРё? Р­С‚Рѕ РґРµР№СЃС‚РІРёРµ РЅРµРѕР±СЂР°С‚РёРјРѕ.')) return;
      try {
        await DB.clearLogs();
        toast('Р›РѕРіРё РѕС‡РёС‰РµРЅС‹');
        renderTab();
      } catch (err) { Audit.error('db', err, { action: 'clearLogs' }); toast('РћС€РёР±РєР°: ' + err.message); }
    };
    document.getElementById('monRefresh').onclick = () => renderTab();
  }

  const renderBackups = async (body, footer) => {
    const backups = await DB.listBackups();

    body.innerHTML = `
      <div class="mon-section-title">Р РµР·РµСЂРІРЅС‹Рµ РєРѕРїРёРё (${backups.length})</div>
      ${backups.length === 0 ? '<div class="mon-empty">РќРµС‚ СЂРµР·РµСЂРІРЅС‹С… РєРѕРїРёР№</div>' : backups.map(b => {
        const date = new Date(b.exportedAt).toLocaleString('ru-RU');
        const noteCount = (b.notes || []).length;
        return `<div class="mon-backup-item">
          <div class="mon-backup-meta">
            <span class="k">Р”Р°С‚Р°:</span> <span class="v">${escapeHtml(date)}</span> В·
            <span class="k">РџСЂРёС‡РёРЅР°:</span> <span class="v">${escapeHtml(b.reason || 'manual')}</span> В·
            <span class="k">Р—Р°РјРµС‚РѕРє:</span> <span class="v">${noteCount}</span>
          </div>
          <div class="mon-backup-actions">
            <button class="monitor-btn primary" data-restore-id="${escapeHtml(String(b.id))}">Р’РѕСЃСЃС‚Р°РЅРѕРІРёС‚СЊ</button>
            <button class="monitor-btn danger" data-delete-id="${escapeHtml(String(b.id))}">РЈРґР°Р»РёС‚СЊ</button>
          </div>
        </div>`;
      }).join('')}
    `;

    footer.innerHTML = `
      <button class="monitor-btn primary" id="monCreateBackup">рџ“¦ РЎРѕР·РґР°С‚СЊ РєРѕРїРёСЋ</button>
      <button class="monitor-btn danger" id="monReplaceAll">вљ  Р—Р°РјРµРЅРёС‚СЊ РІСЃС‘</button>
      <button class="monitor-btn danger" id="monResetAll">рџ”„ РЎР±СЂРѕСЃРёС‚СЊ РІСЃС‘</button>
      <button class="monitor-btn" id="monRefresh">рџ”„ РћР±РЅРѕРІРёС‚СЊ</button>
    `;

    document.getElementById('monCreateBackup').onclick = async () => {
      try {
        const backupId = await DB.createBackup('manual');
        Audit.log({ type: 'BACKUP', source: 'ui', result: 'ok', backupId, reason: 'manual' });
        toast('Р РµР·РµСЂРІРЅР°СЏ РєРѕРїРёСЏ СЃРѕР·РґР°РЅР°');
        renderTab();
      } catch (err) { Audit.error('db', err, { action: 'createBackup' }); toast('РћС€РёР±РєР°: ' + err.message); }
    };

    document.getElementById('monReplaceAll').onclick = async () => {
      if (!confirm('Р’С‹ СѓРІРµСЂРµРЅС‹? Р’СЃРµ С‚РµРєСѓС‰РёРµ РґР°РЅРЅС‹Рµ Р±СѓРґСѓС‚ Р·Р°РјРµРЅРµРЅС‹. Р РµР·РµСЂРІРЅР°СЏ РєРѕРїРёСЏ Р±СѓРґРµС‚ СЃРѕР·РґР°РЅР° Р°РІС‚РѕРјР°С‚РёС‡РµСЃРєРё.')) return;
      if (!confirm('Р­С‚Рѕ РґРµР№СЃС‚РІРёРµ РЅРµРѕР±СЂР°С‚РёРјРѕ. РџСЂРѕРґРѕР»Р¶РёС‚СЊ?')) return;
      try {
        const backupId = await DB.createBackup('replace-all');
        const input = document.createElement('input');
        input.type = 'file';
        input.accept = '.json';
        input.onchange = async (e) => {
          const file = e.target.files[0];
          if (!file) return;
          let data, fileBytes;
          try {
            fileBytes = new Uint8Array(await file.arrayBuffer());
            const text = new TextDecoder().decode(fileBytes);
            data = JSON.parse(text);
          } catch (err) {
            Audit.error('import', err, { action: 'replaceAllParse' });
            toast('РћС€РёР±РєР° СЂР°Р·Р±РѕСЂР° С„Р°Р№Р»Р°: ' + (err.message || String(err)));
            return;
          }
          // Р’Р°Р»РёРґР°С†РёСЏ СЃ РїРѕРјРѕС‰СЊСЋ import-РјРѕРґСѓР»СЏ
          const { validateImport, validateExport } = await import('./import.js');
          let importContent, importCounts;
          const manifestValidation = validateExport(data);
          if (manifestValidation.errors.length > 0) {
            const val = validateImport(data);
            if (val.errors.length > 0) {
              toast('РРјРїРѕСЂС‚ РѕС‚РєР»РѕРЅС‘РЅ: ' + val.errors[0]);
              return;
            }
            importContent = val.content;
            importCounts = val.counts;
          } else {
            importContent = manifestValidation.content;
            importCounts = manifestValidation.counts;
          }
          if (!importContent) {
            toast('РќРµС‚ РґР°РЅРЅС‹С… РґР»СЏ РёРјРїРѕСЂС‚Р°');
            return;
          }
          const plan = {
            notes: importContent.notes || [],
            word_evidence: importContent.word_evidence || [],
            word_meta: importContent.word_meta || [],
            training_log: importContent.training_log || []
          };
          try {
            await DB.replaceAll(plan);
            Audit.log({ ts: Date.now(), type: 'IMPORT', mode: 'replace', source: 'ui', result: 'ok', backupId, details: { message: 'replace-all import' } });
            await loadNotes();
            await render();
            renderTab();
            toast('Р”Р°РЅРЅС‹Рµ Р·Р°РјРµРЅРµРЅС‹');
          } catch (err) {
            Audit.error('db', err, { action: 'replaceAllApply' });
            toast('РћС€РёР±РєР° Р·Р°РјРµРЅС‹: ' + err.message);
          }
        };
        input.click();
      } catch (err) { Audit.error('db', err, { action: 'replaceAllBackup' }); toast('РћС€РёР±РєР°: ' + err.message); }
    };

    document.getElementById('monResetAll').onclick = async () => {
      if (!confirm('РЎР±СЂРѕСЃРёС‚СЊ РІСЃРµ РґР°РЅРЅС‹Рµ Рє РЅР°С‡Р°Р»СЊРЅРѕРјСѓ СЃРѕСЃС‚РѕСЏРЅРёСЋ? Р’СЃРµ Р·Р°РјРµС‚РєРё, РѕР±СѓС‡РµРЅРёРµ Рё Р»РѕРіРё Р±СѓРґСѓС‚ СѓРґР°Р»РµРЅС‹.')) return;
      const confirmWord = prompt('Р’РІРµРґРёС‚Рµ СЃР»РѕРІРѕ "РЎР‘Р РћРЎ" РґР»СЏ РїРѕРґС‚РІРµСЂР¶РґРµРЅРёСЏ:');
      if (confirmWord !== 'РЎР‘Р РћРЎ') {
        toast('РЎР±СЂРѕСЃ РѕС‚РјРµРЅС‘РЅ');
        return;
      }
      try {
        const backupId = await DB.createBackup('reset');
        await DB.clearAll();
        state.notes = [];
        const seeds = ['РїРѕР·РІРѕРЅРёС‚СЊ РјР°РјРµ РґРѕ 20', 'РєСѓРїРёС‚СЊ РјРѕР»РѕРєРѕ', 'РґРѕС‡РёС‚Р°С‚СЊ РѕС‚С‡С‘С‚ Р·Р°РІС‚СЂР° РІ 11', 'Р·Р°РїРёСЃР°С‚СЊСЃСЏ Рє Р·СѓР±Сѓ РІ РїСЏС‚РЅРёС†Сѓ', 'РїРѕРґРєР°С‡Р°Р№ С€РёРЅС‹'];
        for (const text of seeds) {
          try { await addNote(text); }
          catch (e) { console.error('seed note error:', e); Audit.error('note', e, { action: 'resetSeed' }); }
        }
        Audit.log({ ts: Date.now(), type: 'RESET', source: 'ui', result: 'ok', backupId });
        toast('РЎР±СЂРѕСЃ РІС‹РїРѕР»РЅРµРЅ');
        renderTab();
      } catch (err) {
        Audit.error('db', err, { action: 'resetToDefault' });
        toast('РћС€РёР±РєР° СЃР±СЂРѕСЃР°: ' + err.message);
      }
    };

    // Р’РѕСЃСЃС‚Р°РЅРѕРІР»РµРЅРёРµ Р±СЌРєР°РїР°
    body.querySelectorAll('[data-restore-id]').forEach(btn => {
      btn.onclick = async () => {
        const id = Number(btn.dataset.restoreId);
        if (!confirm('Р’РѕСЃСЃС‚Р°РЅРѕРІРёС‚СЊ РґР°РЅРЅС‹Рµ РёР· СЌС‚РѕР№ СЂРµР·РµСЂРІРЅРѕР№ РєРѕРїРёРё? РўРµРєСѓС‰РёРµ РґР°РЅРЅС‹Рµ Р±СѓРґСѓС‚ Р·Р°РјРµРЅРµРЅС‹.')) return;
        if (!confirm('Р­С‚Рѕ РґРµР№СЃС‚РІРёРµ РЅРµРѕР±СЂР°С‚РёРјРѕ. РџСЂРѕРґРѕР»Р¶РёС‚СЊ?')) return;
        try {
          await DB.restoreBackup(id);
          Audit.log({ ts: Date.now(), type: 'RESTORE_BACKUP', source: 'ui', result: 'ok', backupId: id });
          await loadNotes();
          await render();
          toast('Р‘СЌРєР°Рї РІРѕСЃСЃС‚Р°РЅРѕРІР»РµРЅ');
          renderTab();
        } catch (err) { Audit.error('db', err, { action: 'restoreBackup' }); toast('РћС€РёР±РєР°: ' + err.message); }
      };
    });

    // РЈРґР°Р»РµРЅРёРµ Р±СЌРєР°РїР°
    body.querySelectorAll('[data-delete-id]').forEach(btn => {
      btn.onclick = async () => {
        const id = Number(btn.dataset.deleteId);
        if (!confirm('РЈРґР°Р»РёС‚СЊ СЌС‚Сѓ СЂРµР·РµСЂРІРЅСѓСЋ РєРѕРїРёСЋ?')) return;
        try {
          await DB.deleteBackup(id);
          Audit.log({ ts: Date.now(), type: 'DELETE_BACKUP', source: 'ui', result: 'ok', backupId: id });
          toast('Р‘СЌРєР°Рї СѓРґР°Р»С‘РЅ');
          renderTab();
        } catch (err) { Audit.error('db', err, { action: 'deleteBackup' }); toast('РћС€РёР±РєР°: ' + err.message); }
      };
    });
  }
  const downloadJSON = (data, filename) => {
    const json = JSON.stringify(data, null, 2);
    const blob = new Blob([json], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    const stamp = new Date().toISOString().replace(/[:.]/g, '-').slice(0, 19);
    a.href = url;
    a.download = `${filename}-${stamp}.json`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    setTimeout(() => { try { URL.revokeObjectURL(url); } catch (e) { /* ignore */ } }, 1000);
  }

  const showAuditTextarea = (json) => {
    let wrap = document.getElementById('auditJsonBox');
    if (!wrap) {
      wrap = document.createElement('div');
      wrap.id = 'auditJsonBox';
      wrap.innerHTML = '<div class="mon-section-title">РђСѓРґРёС‚ JSON вЂ” РІС‹РґРµР»РёС‚Рµ Рё СЃРєРѕРїРёСЂСѓР№С‚Рµ</div><textarea class="audit-json" id="auditJsonText" readonly></textarea>';
      const body = document.getElementById('monitorBody');
      if (body) body.appendChild(wrap);
    }
    const ta = document.getElementById('auditJsonText');
    if (ta) {
      ta.value = json;
      ta.focus();
      try { ta.select(); } catch (e) { /* ignore */ }
    }
  }

  const exportAll = async () => {
    try {
      const snapshot = await DB.getSnapshot();
      const data = buildExport({
        mode: 'full',
        dbSnapshot: snapshot,
        appVersion: APP_VERSION,
        deviceId: getOrCreateDeviceId(auditStorage()),
        sessionId: Audit.meta.sessionId
      });
      downloadJSON(data, 'livenotepad-full');
      Audit.log({ type: 'EXPORT', source: 'export', result: 'ok', counts: { notes: data.counts.notes, evidence: data.counts.evidence, meta: data.counts.meta, logs: data.counts.logs }, mode: 'all' });
      toast('РџРѕР»РЅС‹Р№ СЌРєСЃРїРѕСЂС‚ СЃРѕС…СЂР°РЅС‘РЅ');
    } catch (e) { Audit.error('export', e, { action: 'exportAll' }); toast('РћС€РёР±РєР°: ' + e.message); }
  }

  const importAll = async () => {
    const input = document.createElement('input');
    input.type = 'file';
    input.accept = '.json';
    input.onchange = async (e) => {
      const file = e.target.files[0];
      if (!file) return;
      const safeError = err => (err && (err.message || err.name)) || String(err);

      let data;
      let fileBytes;
      try {
        fileBytes = new Uint8Array(await file.arrayBuffer());
        const text = new TextDecoder().decode(fileBytes);
        data = JSON.parse(text);
      } catch (err) {
        Audit.error('import', err, { action: 'importParse' });
        toast('РћС€РёР±РєР° РёРјРїРѕСЂС‚Р°: ' + safeError(err));
        return;
      }

      // Р’Р°Р»РёРґР°С†РёСЏ РјР°РЅРёС„РµСЃС‚Р° (С„РѕСЂРјР°С‚ 4)
      let importContent;
      let importCounts;
      const manifestValidation = validateExport(data);
      if (manifestValidation.errors.length > 0) {
        // Р•СЃР»Рё РјР°РЅРёС„РµСЃС‚ РЅРµ РїСЂРѕС€С‘Р» вЂ” РїСЂРѕР±СѓРµРј СЃС‚Р°СЂС‹Р№ validateImport
        const val = validateImport(data);
        if (val.errors.length > 0) {
          Audit.log({ type: 'IMPORT', source: 'ui', result: 'error', mode: 'merge', details: { message: val.errors[0], errors: val.errors.slice(0, 10) } });
          toast('РРјРїРѕСЂС‚ РѕС‚РєР»РѕРЅС‘РЅ: ' + val.errors[0]);
          return;
        }
        importContent = val.content;
        importCounts = val.counts;
        // checksum РґР»СЏ Р»РµРіР°СЃРё-С„Р°Р№Р»РѕРІ РЅРµ РїСЂРѕРІРµСЂСЏРµРј
      } else {
        importContent = manifestValidation.content;
        importCounts = manifestValidation.counts;

        // РџСЂРѕРІРµСЂРєР° checksum
        const exportId = data.exportId;
        if (data.checksum !== undefined && manifestValidation.warnings.some(w => w.includes('checksum') && w.includes('РЅРµ СЃРѕРІРїР°РґР°РµС‚'))) {
          if (!confirm('РџСЂРµРґСѓРїСЂРµР¶РґРµРЅРёРµ: checksum С„Р°Р№Р»Р° РЅРµ СЃРѕРІРїР°РґР°РµС‚. Р”Р°РЅРЅС‹Рµ РјРѕРіР»Рё Р±С‹С‚СЊ РїРѕРІСЂРµР¶РґРµРЅС‹.\n\nРРјРїРѕСЂС‚РёСЂРѕРІР°С‚СЊ Р±РµР· РїСЂРѕРІРµСЂРєРё (С‚РѕР»СЊРєРѕ РѕР±СЉРµРґРёРЅРёС‚СЊ)?')) return;
        }
        if (data.checksum === undefined && manifestValidation.warnings.some(w => w.includes('checksum') && w.includes('РѕС‚СЃСѓС‚СЃС‚РІСѓРµС‚'))) {
          if (!confirm('Р¤Р°Р№Р» РЅРµ СЃРѕРґРµСЂР¶РёС‚ checksum (С†РµР»РѕСЃС‚РЅРѕСЃС‚СЊ РЅРµ РїРѕРґС‚РІРµСЂР¶РґРµРЅР°).\n\nРџСЂРѕРґРѕР»Р¶РёС‚СЊ РёРјРїРѕСЂС‚?')) return;
        }
      }

      // РћР±СЉРµРґРёРЅСЏРµРј warnings РёР· РѕР±РѕРёС… РІР°Р»РёРґР°С‚РѕСЂРѕРІ
      let allWarnings = manifestValidation.errors.length === 0 ? manifestValidation.warnings : [];
      if (manifestValidation.errors.length > 0) {
        const val = validateImport(data);
        allWarnings = val.warnings;
      }
      if (allWarnings.length > 0) {
        if (!confirm('РџСЂРµРґСѓРїСЂРµР¶РґРµРЅРёСЏ РёРјРїРѕСЂС‚Р°:\n' + allWarnings.join('\n') + '\n\nРџСЂРѕРґРѕР»Р¶РёС‚СЊ?')) return;
      }

      // Р’С‹С‡РёСЃР»СЏРµРј fileHash РґР»СЏ IMPORT СЃРѕР±С‹С‚РёСЏ
      let fileHash = null;
      try {
        fileHash = computeFileHash(fileBytes, data.exportId || 'unknown');
      } catch (_) {}

      const logImportError = err => {
        Audit.error('import', err, { action: 'importMerge' });
        Audit.log({
          ts: Date.now(),
          type: 'IMPORT',
          mode: 'merge',
          source: 'ui',
          result: 'error',
          details: { message: safeError(err), fileHash }
        });
      };

      let plan;
      try {
        const snapshot = await DB.getSnapshot();
        plan = planImport(
          {
            notes: snapshot.notes,
            evidence: snapshot.evidence,
            meta: snapshot.meta,
            logs: snapshot.logs
          },
          {
            notes: importContent.notes,
            evidence: importContent.word_evidence,
            meta: importContent.word_meta,
            logs: importContent.training_log
          }
        );
        const summary = `РЎР»РёСЏРЅРёРµ Р±РµР· СѓРґР°Р»РµРЅРёСЏ:\n`
          + `Р·Р°РјРµС‚РєРё: +${plan.stats.notesAdded}, РѕР±РЅРѕРІРёС‚СЃСЏ ${plan.stats.notesUpdated}\n`
          + `evidence: +${plan.stats.evidenceAdded}, РѕР±РЅРѕРІРёС‚СЃСЏ ${plan.stats.evidenceUpdated}\n`
          + `meta РїРµСЂРµСЃС‡РёС‚Р°РЅРѕ: ${plan.stats.metaRecomputed}\n`
          + `Р»РѕРіРѕРІ: +${plan.stats.logsAdded}\n\nРџСЂРѕРґРѕР»Р¶РёС‚СЊ?`;
        if (!confirm(summary)) return;
      } catch (err) {
        toast('РћС€РёР±РєР° РёРјРїРѕСЂС‚Р°: ' + safeError(err));
        logImportError(err);
        return;
      }

      plan.logs.push(Audit.event({ ts: Date.now(), type: 'IMPORT', mode: 'merge', source: 'ui', result: 'ok', counts: plan.stats, fileHash, exportId: data.exportId || undefined }));
      try {
        await DB.mergeAll(plan);
      } catch (err) {
        toast('РћС€РёР±РєР° РёРјРїРѕСЂС‚Р°: ' + safeError(err));
        logImportError(err);
        return;
      }

      try {
        await loadNotes();
        await render();
        if (typeof renderTab === 'function') renderTab();
      } catch (err) {
        console.error('import post-processing error:', err);
        Audit.error('render', err, { action: 'importPostRender' });
        toast('РРјРїРѕСЂС‚ РїСЂРёРјРµРЅС‘РЅ, РЅРѕ СЌРєСЂР°РЅ РЅРµ РѕР±РЅРѕРІРёР»СЃСЏ');
        return;
      }
      toast('РРјРїРѕСЂС‚ Р·Р°РІРµСЂС€С‘РЅ');
    };
    input.click();
  }

  const resetToDefault = async () => {
    if (!confirm('РЎР±СЂРѕСЃРёС‚СЊ РІСЃРµ РґР°РЅРЅС‹Рµ Рє РЅР°С‡Р°Р»СЊРЅРѕРјСѓ СЃРѕСЃС‚РѕСЏРЅРёСЋ? Р’СЃРµ Р·Р°РјРµС‚РєРё, РѕР±СѓС‡РµРЅРёРµ Рё Р»РѕРіРё Р±СѓРґСѓС‚ СѓРґР°Р»РµРЅС‹.')) return;
    const confirmWord = prompt('Р’РІРµРґРёС‚Рµ СЃР»РѕРІРѕ "РЎР‘Р РћРЎ" РґР»СЏ РїРѕРґС‚РІРµСЂР¶РґРµРЅРёСЏ:');
    if (confirmWord !== 'РЎР‘Р РћРЎ') {
      toast('РЎР±СЂРѕСЃ РѕС‚РјРµРЅС‘РЅ');
      return;
    }
    try {
      const backupId = await DB.createBackup('reset');
      await DB.clearAll();
      state.notes = [];
      
      // Р—Р°РіСЂСѓР¶Р°РµРј seed-Р·Р°РјРµС‚РєРё
      const seeds = ['РїРѕР·РІРѕРЅРёС‚СЊ РјР°РјРµ РґРѕ 20', 'РєСѓРїРёС‚СЊ РјРѕР»РѕРєРѕ', 'РґРѕС‡РёС‚Р°С‚СЊ РѕС‚С‡С‘С‚ Р·Р°РІС‚СЂР° РІ 11', 'Р·Р°РїРёСЃР°С‚СЊСЃСЏ Рє Р·СѓР±Сѓ РІ РїСЏС‚РЅРёС†Сѓ', 'РїРѕРґРєР°С‡Р°Р№ С€РёРЅС‹'];
      for (const text of seeds) {
        try { await addNote(text); }
        catch (e) { console.error('seed note error:', e); Audit.error('note', e, { action: 'resetSeed' }); }
      }
      
      Audit.log({ ts: Date.now(), type: 'RESET', source: 'ui', result: 'ok', backupId });
      toast('РЎР±СЂРѕСЃ РІС‹РїРѕР»РЅРµРЅ');
      renderTab();
    } catch (err) {
      Audit.error('db', err, { action: 'resetToDefault' });
      toast('РћС€РёР±РєР° СЃР±СЂРѕСЃР°: ' + err.message);
    }
  }

  const exportNotes = async () => {
    try {
      const snapshot = await DB.getSnapshot();
      const data = buildExport({
        mode: 'notes',
        dbSnapshot: snapshot,
        appVersion: APP_VERSION,
        deviceId: getOrCreateDeviceId(auditStorage()),
        sessionId: Audit.meta.sessionId
      });
      downloadJSON(data, 'livenotepad-notes');
      Audit.log({ type: 'EXPORT', source: 'export', result: 'ok', counts: { notes: data.counts.notes }, mode: 'notes' });
      toast(`Р­РєСЃРїРѕСЂС‚РёСЂРѕРІР°РЅРѕ ${data.counts.notes} Р·Р°РјРµС‚РѕРє`);
    } catch (e) { Audit.error('export', e, { action: 'exportNotes' }); toast('РћС€РёР±РєР°: ' + e.message); }
  }

  const exportLearning = async () => {
    try {
      const snapshot = await DB.getSnapshot();
      const data = buildExport({
        mode: 'learning',
        dbSnapshot: snapshot,
        appVersion: APP_VERSION,
        deviceId: getOrCreateDeviceId(auditStorage()),
        sessionId: Audit.meta.sessionId
      });
      downloadJSON(data, 'livenotepad-learning');
      Audit.log({ type: 'EXPORT', source: 'export', result: 'ok', counts: { evidence: data.counts.evidence, meta: data.counts.meta }, mode: 'learning' });
      toast('РћР±СѓС‡РµРЅРёРµ СЌРєСЃРїРѕСЂС‚РёСЂРѕРІР°РЅРѕ');
    } catch (e) { Audit.error('export', e, { action: 'exportLearning' }); toast('РћС€РёР±РєР°: ' + e.message); }
  }

  const exportLearningJSONL = async () => {
    try {
      const [evidence, meta] = await Promise.all([DB.getAllEvidence(), DB.getAllMeta()]);
      const metaByStem = {};
      for (const m of meta) { metaByStem[m.stem] = m; }
      const lines = evidence.map(e => {
        const m = metaByStem[e.stem];
        return JSON.stringify({
          ts: e.lastSeenAt || Date.now(),
          type: 'CORRECT',
          stem: e.stem,
          branch: e.branch,
          evidence: e.evidence,
          distinctNotes: e.distinctNotes || 0,
          noteIds: e.noteIds || [],
          lastSeenAt: e.lastSeenAt || 0,
          state: m ? m.state : 'CANDIDATE',
          userCurated: m ? (m.userCurated || false) : false
        });
      }).join('\n');
      const blob = new Blob([lines], { type: 'application/jsonl' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      const stamp = new Date().toISOString().replace(/[:.]/g, '-').slice(0, 19);
      a.href = url;
      a.download = `livenotepad-learning-jsonl-${stamp}.jsonl`;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      setTimeout(() => { try { URL.revokeObjectURL(url); } catch (e) { /* ignore */ } }, 1000);
      Audit.log({ type: 'EXPORT', source: 'export', result: 'ok', counts: { evidence: evidence.length, meta: meta.length }, mode: 'jsonl' });
      toast(`JSONL СЌРєСЃРїРѕСЂС‚РёСЂРѕРІР°РЅ: ${evidence.length} СЃС‚СЂРѕРє`);
    } catch (e) { Audit.error('export', e, { action: 'exportLearningJSONL' }); toast('РћС€РёР±РєР°: ' + e.message); }
  }

  const exportLogs = async () => {
    try {
      const snapshot = await DB.getSnapshot();
      const data = buildExport({
        mode: 'logs',
        dbSnapshot: snapshot,
        appVersion: APP_VERSION,
        deviceId: getOrCreateDeviceId(auditStorage()),
        sessionId: Audit.meta.sessionId
      });
      downloadJSON(data, 'livenotepad-logs');
      Audit.log({ type: 'EXPORT', source: 'export', result: 'ok', counts: { logs: data.counts.logs }, mode: 'logs' });
      toast(`Р­РєСЃРїРѕСЂС‚РёСЂРѕРІР°РЅРѕ ${data.counts.logs} Р·Р°РїРёСЃРµР№`);
    } catch (e) { Audit.error('export', e, { action: 'exportLogs' }); toast('РћС€РёР±РєР°: ' + e.message); }
  }

  async function renderSettings(body, footer) {
    Audit.log({ type: 'UI', details: { action: 'settingsOpen' } });

    body.innerHTML = `
      <div class="mon-section-title">РќР°СЃС‚СЂРѕР№РєРё</div>
            <div class="mon-item">
              <span class="k">Р’РµСЂСЃРёСЏ РїСЂРёР»РѕР¶РµРЅРёСЏ:</span> <span class="v" id="appVersion" style="cursor:pointer" onclick="window.handleVersionTap()">${APP_VERSION}</span>
            </div>
            <div class="setting-row">
              <label for="moodBiasSlider" class="setting-label">РҐР°СЂР°РєС‚РµСЂ Р»РёСЃС‚Р°</label>
              <input
                id="moodBiasSlider"
                type="range"
                min="-1" max="1" step="0.1"
                value="0"
                aria-label="РҐР°СЂР°РєС‚РµСЂ Р»РёСЃС‚Р°"
              >
              <span id="moodBiasLabel" class="setting-value">РђРІС‚Рѕ</span>
            </div>
          `;

    const diagLabel = state.diagMode ? 'РІС‹РєР»СЋС‡РёС‚СЊ' : 'РІРєР»СЋС‡РёС‚СЊ';
    footer.innerHTML = `
      <button class="monitor-btn ${state.diagMode ? 'danger' : 'primary'}" id="monToggleDiagnostics">рџ©є Р”РёР°РіРЅРѕСЃС‚РёРєР° В· ${diagLabel}</button>
      <button class="monitor-btn" id="monToggleDarkTheme">рџЊ™ РўС‘РјРЅР°СЏ С‚РµРјР°</button>
      <button class="monitor-btn" id="monRefresh">рџ”„ РћР±РЅРѕРІРёС‚СЊ</button>
    `;

    document.getElementById('monToggleDiagnostics').onclick = () => {
      state.diagMode = !state.diagMode;
      document.body.classList.toggle('diag-on', state.diagMode);
      state.diagTapCount = 0;
      toast(`Р”РёР°РіРЅРѕСЃС‚РёРєР° ${state.diagMode ? 'РІРєР»СЋС‡РµРЅР°' : 'РІС‹РєР»СЋС‡РµРЅР°'}`);
      if (state.diagMode) {
        document.getElementById('footer').textContent = `Р–РёРІРѕР№ Р±Р»РѕРєРЅРѕС‚ В· v0.4 В· РґРёР°РіРЅРѕСЃС‚РёРєР°: РІРєР»`;
      } else {
        document.getElementById('footer').textContent = `Р–РёРІРѕР№ Р±Р»РѕРєРЅРѕС‚ В· v0.4`;
      }
      render();
      renderTab();
    };

    document.getElementById('monToggleDarkTheme').onclick = () => {
      const isDarkNow = document.documentElement.getAttribute('data-force-dark') === 'true';
      if (isDarkNow) {
        document.documentElement.removeAttribute('data-force-dark');
        toast('РўС‘РјРЅР°СЏ С‚РµРјР°: РїРѕ СЃРёСЃС‚РµРјРµ');
      } else {
        document.documentElement.setAttribute('data-force-dark', 'true');
        toast('РўС‘РјРЅР°СЏ С‚РµРјР°: РІРєР»СЋС‡РµРЅР°');
      }
      renderTab();
    };

    document.getElementById('monRefresh').onclick = () => renderTab();

        const moodSliderEl = document.getElementById('moodBiasSlider');
        const moodLabelEl = document.getElementById('moodBiasLabel');
        if (moodSliderEl && moodLabelEl) {
          const initialBias = state.moodBias ?? 0;
                moodSliderEl.value = String(initialBias);
                moodLabelEl.textContent = biasToLabel(initialBias, getConfigValue(state.mlConfig, 'moodBias.labelThreshold'));
                moodSliderEl.setAttribute('aria-valuetext', biasToAriaValueText(initialBias));

          moodSliderEl.oninput = () => {
                  const v = saveBias(window.localStorage, parseFloat(moodSliderEl.value));
                  state.moodBias = v;
                  const threshold = getConfigValue(state.mlConfig, 'moodBias.labelThreshold');
                  moodLabelEl.textContent = biasToLabel(v, threshold);
                  moodSliderEl.setAttribute('aria-valuetext', biasToAriaValueText(v, threshold));
                  render();
                };
        }
      }

      return { open, close, setTab, renderTab };
})();

typeof document !== 'undefined' && document.getElementById('monitorBtn').addEventListener('click', () => Monitor.open());
typeof document !== 'undefined' && document.getElementById('monitorClose').addEventListener('click', () => Monitor.close());
typeof document !== 'undefined' && document.getElementById('monitorBackdrop').addEventListener('click', (e) => {
  if (e.target.id === 'monitorBackdrop') Monitor.close();
});
typeof document !== 'undefined' && document.querySelectorAll('.monitor-tab').forEach(tab => {
  tab.addEventListener('click', () => {
    Monitor.setTab(tab.dataset.tab);
  });
});

// в”Ђв”Ђ РЎРјРµРЅР° РґРЅСЏ: РїРѕР»РЅРѕС‡СЊ Рё РІРѕР·РІСЂР°С‚ РІ РїСЂРёР»РѕР¶РµРЅРёРµ в”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђ
let lastDay = startOfDay(Date.now());
let midnightTimer = null;

async function onDayRollover(showToast = false) {
  const today = startOfDay(Date.now());
  if (today === lastDay) return false;
  lastDay = today;
  await render();
  if (showToast) toast('РќРѕРІС‹Р№ Р»РёСЃС‚');
  return true;
}

function scheduleMidnight() {
  clearTimeout(midnightTimer);
  const delay = Math.max(1000, nextMidnight(Date.now()) - Date.now());
  midnightTimer = setTimeout(async () => {
    try {
      const rolled = await onDayRollover(true);
      if (rolled) Audit.log({ type: 'MIDNIGHT', source: 'system', result: 'ok', details: { day: startOfDay(Date.now()) } });
    }
    catch (e) { console.error('midnight rollover:', e); Audit.error('render', e, { action: 'midnightRollover' }); }
    finally { scheduleMidnight(); }
  }, delay);
}
typeof window !== 'undefined' && scheduleMidnight();

const intervalId = typeof window !== 'undefined' ? setInterval(async () => {
  try {
    const rolled = await onDayRollover(false);
    if (!rolled) await render();
  } catch (e) { console.error('render tick:', e); Audit.error('render', e, { action: 'renderTick' }); }
}, 60000) : null;

async function onResume() {
  try {
    await onDayRollover(false);
    await render();
    scheduleMidnight();
  } catch (e) { console.error('resume:', e); Audit.error('window', e, { action: 'resume' }); }
}

typeof document !== 'undefined' && document.addEventListener('visibilitychange', () => {
  if (document.hidden) {
    Audit.log({ type: 'APP_HIDDEN', source: 'system', result: 'ok' });
  } else {
    Audit.log({ type: 'APP_RESUME', source: 'system', result: 'ok', details: { via: 'visibilitychange' } });
    onResume();
  }
});
typeof window !== 'undefined' && window.addEventListener('pageshow', e => {
  Audit.log({ type: 'APP_RESUME', source: 'system', result: 'ok', details: { via: 'pageshow', persisted: !!(e && e.persisted) } });
  if (e.persisted) onResume();
});
typeof window !== 'undefined' && window.addEventListener('focus', onResume);

// РљР»Р°РІРёР°С‚СѓСЂР°: РїРµСЂРµРєР»СЋС‡РµРЅРёРµ Р»РёСЃС‚РѕРІ
typeof document !== 'undefined' && document.addEventListener('keydown', e => {
  if (e.key !== 'ArrowLeft' && e.key !== 'ArrowRight') return;
  if (e.altKey || e.ctrlKey || e.metaKey || e.shiftKey) return;
  const t = e.target;
  if (t && (t.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName))) return;
  if (document.getElementById('monitorBackdrop').classList.contains('visible')) return;
  if (document.getElementById('branchMenu').classList.contains('visible')) return;
  const sheets = computeSheets(state.notes);
  if (sheets.length <= 1) return;
  e.preventDefault();
  switchSheetBy(e.key === 'ArrowRight' ? 1 : -1);
});

// РџРѕР»РѕСЃРєР° Р»РёСЃС‚РѕРІ: Р¶РµСЃС‚С‹ Рё РєР»РёРєРё
if (typeof document !== 'undefined') {
  const bar = document.getElementById('sheetBar');
  let barStart = null, barMoved = false;
  let suppressSheetClick = 0;

  bar.addEventListener('pointerdown', e => {
    if (e.button !== 0 && e.pointerType === 'mouse') return;
    barStart = { x: e.clientX, y: e.clientY, id: e.pointerId };
    barMoved = false;
    e.target.setPointerCapture?.(e.pointerId);
  });
  bar.addEventListener('pointermove', e => {
    if (!barStart || e.pointerId !== barStart.id) return;
    if (Math.abs(e.clientX - barStart.x) > GESTURE.MOVE_THRESHOLD || Math.abs(e.clientY - barStart.y) > GESTURE.MOVE_THRESHOLD) {
      barMoved = true;
    }
  });
  bar.addEventListener('pointerup', e => {
    if (!barStart || e.pointerId !== barStart.id) return;
    const dx = e.clientX - barStart.x, dy = e.clientY - barStart.y;
    barStart = null;
    const action = resolveSheetSwipe({ dx, dy });
    if (action !== 'none') {
      suppressSheetClick = Date.now() + 150;
      switchSheetBy(action === 'next' ? 1 : -1);
    } else if (barMoved) {
      suppressSheetClick = Date.now() + 150;
    }
  });
  bar.addEventListener('pointercancel', () => { barStart = null; });

  // РўРѕС‡РєРё вЂ” РґРµР»РµРіРёСЂРѕРІР°РЅРёРµ
  document.getElementById('sheetDots').addEventListener('click', e => {
    const btn = e.target.closest('[data-sheet]');
    if (!btn) return;
    if (Date.now() < suppressSheetClick) return;
    switchSheetTo(btn.dataset.sheet === 'main' ? null : btn.dataset.sheet);
  });

  // РЎС‚СЂРµР»РєРё
  document.getElementById('sheetPrev').addEventListener('click', () => switchSheetBy(-1));
  document.getElementById('sheetNext').addEventListener('click', () => switchSheetBy(1));
}

// Р“Р»РѕР±Р°Р»СЊРЅС‹Р№ РїРµСЂРµС…РІР°С‚: runtime-РѕС€РёР±РєРё Рё РЅРµРѕР±СЂР°Р±РѕС‚Р°РЅРЅС‹Рµ РїСЂРѕРјРёСЃС‹.
typeof window !== 'undefined' && window.addEventListener('error', e => {
  const err = e && (e.error || e.message);
  Audit.error('window', err, { action: 'windowError', file: e && e.filename, line: e && e.lineno, column: e && e.colno });
});
typeof window !== 'undefined' && window.addEventListener('unhandledrejection', e => {
  Audit.error('promise', e && e.reason, { action: 'unhandledrejection' });
});

typeof window !== 'undefined' && window.addEventListener('beforeunload', () => {
  clearInterval(intervalId);
  clearTimeout(midnightTimer);
});

if (typeof window !== 'undefined') {
(async () => {
  try {
    console.log('[INIT] Starting initialization...');
    await DB.init();
        console.log('[INIT] DB initialized');
        applyPlatformClass();
                const insets = safeAreaInsets();
                document.documentElement.style.setProperty('--safe-area-top', insets.top + 'px');

                // DL-007: РµРґРёРЅСЃС‚РІРµРЅРЅР°СЏ С‚РѕС‡РєР° РїР»Р°С‚С„РѕСЂРјРµРЅРЅС‹С… listeners (РЅРёРєР°РєРёС… if(isAPK) РІРЅРµ control.js).
                const control = installControlSystem(
                  {
                    capacitor: window.Capacitor,
                    host: window.__DOM_HOST__ ?? undefined, // EXT-С…РѕСЃС‚ РІС‹СЃС‚Р°РІР»СЏРµС‚ С„Р»Р°Рі РґРѕ РёРјРїРѕСЂС‚Р°
                    window,
                    document,
                    safeAreaTop: insets.top,
                    safeAreaBottom: insets.bottom,
                  },
                  {
                    onBack: () => {
                      // APK: hardware back в†’ Р·Р°РєСЂС‹С‚СЊ РјРѕРЅРёС‚РѕСЂ / РєР°РїСЃСѓР»Сѓ / РІС‹Р№С‚Рё
                      if (state.diagMode) { state.diagMode = false; render(); return; }
                      if (state.capsuleUi.open) {
                        state.capsuleUi = toggleCapsule(state.capsuleUi, state.activeSheet, Date.now());
                        render(); return;
                      }
                      // РґР°Р»СЊС€Рµ вЂ” СЃС‚Р°РЅРґР°СЂС‚РЅРѕРµ РїРѕРІРµРґРµРЅРёРµ (history.back РёР»Рё Capacitor exit)
                    },
                    onPause: () => {
                      // APK: СЃРѕС…СЂР°РЅРёС‚СЊ С‚Рѕ, С‡С‚Рѕ РґРѕСЂРѕРіРѕ РїРµСЂРµСЃС‡РёС‚Р°С‚СЊ (РєР°РїСЃСѓР»Р°, config). Р—Р°РјРµС‚РєРё СѓР¶Рµ РІ IDB.
                      if (state.capsuleUi.open) {
                        saveConfig(window.localStorage, state.mlConfig);
                      }
                    },
                    onResume: () => {
                      render(); // РїРµСЂРµСЃС‡РёС‚Р°С‚СЊ mood/РєР°РїСЃСѓР»С‹ РїРѕСЃР»Рµ РІРѕР·РІСЂР°С‚Р°
                    },
                  }
                );
                      state.controlProfile = control.profile;

                      // DL-008: РєР»Р°РІРёР°С‚СѓСЂРЅС‹Р№ СЃР»РѕР№ вЂ” РјРѕРґСѓР»СЊ installShortcuts (Р·Р°РјРµРЅСЏРµС‚ РёРЅР»Р°Р№РЅ В§5.4 DL-007; РґСѓР±Р»СЏ Esc-РѕР±СЂР°Р±РѕС‚С‡РёРєРѕРІ РЅРµС‚).
                      function focusNoteByDelta(delta) {
                        const els = Array.from(document.querySelectorAll('.note[data-id]'));
                        if (els.length === 0) return;
                        let idx = els.findIndex(el => el.classList.contains('focused'));
                        idx = idx < 0 ? 0 : Math.min(els.length - 1, Math.max(0, idx + delta));
                        els.forEach(el => el.classList.remove('focused'));
                        els[idx].classList.add('focused');
                        els[idx].scrollIntoView({ block: 'nearest' });
                      }

                      const shortcuts = installShortcuts(
                        {
                          matchMedia: window.matchMedia.bind(window),
                          window,
                          document,
                          host: window.__DOM_HOST__ ?? undefined,
                        },
                        {
                          [SHORTCUT_ACTIONS.ESCAPE]: () => {
                            const menu = document.getElementById('branchMenu');
                            if (menu?.classList.contains('visible')) {
                              menu.classList.remove('visible');
                              return;
                            }
                            if (state.diagMode) { state.diagMode = false; render(); return; }
                            if (state.capsuleUi.open) {
                              state.capsuleUi = toggleCapsule(state.capsuleUi, state.activeSheet, Date.now());
                              render();
                            }
                          },
                          [SHORTCUT_ACTIONS.UNDO]: () => {
                            // РўРѕС‡РєР° СЂР°СЃС€РёСЂРµРЅРёСЏ: РїСЂРёР»РѕР¶РµРЅРёРµ РјРѕР¶РµС‚ РІС‹СЃС‚Р°РІРёС‚СЊ window.__undo
                            if (typeof window.__undo === 'function') window.__undo();
                          },
                          [SHORTCUT_ACTIONS.PREV_NOTE]: () => focusNoteByDelta(-1),
                          [SHORTCUT_ACTIONS.NEXT_NOTE]: () => focusNoteByDelta(1),
                          [SHORTCUT_ACTIONS.NEW_NOTE]: () => {
                            const el = document.getElementById('input')
                              || document.querySelector('textarea, input[type="text"]');
                            el?.focus();
                          },
                          [SHORTCUT_ACTIONS.TOGGLE_MONITOR]: () => {
                            state.diagMode = !state.diagMode;
                            render();
                          },
                          [SHORTCUT_ACTIONS.HELP]: () => {
                            toast('Esc вЂ” Р·Р°РєСЂС‹С‚СЊ В· в†‘/в†“ вЂ” РЅР°РІРёРіР°С†РёСЏ В· N вЂ” РЅРѕРІР°СЏ В· Ctrl/Cmd+Z вЂ” РѕС‚РјРµРЅР° В· Ctrl/Cmd+M вЂ” РјРѕРЅРёС‚РѕСЂ');
                          },
                        },
                        () => ({
                          editing: !!document.activeElement && (
                            document.activeElement.tagName === 'TEXTAREA'
                            || document.activeElement.tagName === 'INPUT'
                            || document.activeElement.isContentEditable
                          ),
                        })
                      );
                      state.shortcutsActive = shortcuts.active;
        document.documentElement.style.setProperty('--safe-area-bottom', insets.bottom + 'px');
        await loadNotes();
    console.log('[INIT] Notes loaded:', state.notes.length);
    let startCounts = { notes: state.notes.length, evidence: 0, meta: 0, logs: 0 };
    try {
      const [evidence, meta, logs] = await Promise.all([DB.getAllEvidence(), DB.getAllMeta(), DB.getAllLogs()]);
      startCounts = { notes: state.notes.length, evidence: evidence.length, meta: meta.length, logs: logs.length };
    } catch (err) {
      console.error('[INIT] counts error:', err);
      Audit.error('db', err, { action: 'appStartCounts' });
    }
    Audit.log({
      type: 'APP_START',
      source: 'system',
      result: 'ok',
      details: {
        counts: startCounts,
        appVersion: APP_VERSION,
        userAgent: navigator.userAgent,
        platform: (navigator.userAgentData && navigator.userAgentData.platform) || navigator.platform || ''
      }
    });
    await Audit.flush();
    await render();
    console.log('[INIT] Render complete');
    if (document.readyState === 'complete' || document.readyState === 'interactive') {
      setTimeout(() => draft.focus(), 100);
    }
    if (state.notes.length === 0) {
      console.log('[INIT] No notes found, adding seeds...');
      const seeds = ['РїРѕР·РІРѕРЅРёС‚СЊ РјР°РјРµ РґРѕ 20', 'РєСѓРїРёС‚СЊ РјРѕР»РѕРєРѕ', 'РґРѕС‡РёС‚Р°С‚СЊ РѕС‚С‡С‘С‚ Р·Р°РІС‚СЂР° РІ 11', 'Р·Р°РїРёСЃР°С‚СЊСЃСЏ Рє Р·СѓР±Сѓ РІ РїСЏС‚РЅРёС†Сѓ', 'РїРѕРґРєР°С‡Р°Р№ С€РёРЅС‹'];
      for (const text of seeds) {
        try { 
          await addNote(text); 
          console.log('[INIT] Seed added:', text);
        }
        catch (e) { 
          console.error('[INIT] Seed note error:', text, e); 
          Audit.error('note', e, { action: 'initSeed' });
        }
      }
    }
    console.log('[INIT] Initialization complete');
    // Capacitor native init (РЅРµ Р±Р»РѕРєРёСЂСѓРµС‚, С‚РёС…Рѕ РїР°РґР°РµС‚ РµСЃР»Рё РЅРµ РЅР°С‚РёРІРЅРѕРµ РѕРєРЅРѕ)
    try {
      const { initCapacitor, shareNote, isNative, hapticLight, hapticSuccess, scheduleOverdueCheck } = await import('./capacitor.js');
      window.__shareNote = shareNote;
      window.__hapticLight = hapticLight;
      window.__hapticSuccess = hapticSuccess;
      window.__isNative = isNative;
      window.__scheduleOverdueCheck = scheduleOverdueCheck;
      await initCapacitor();
      scheduleOverdueCheck(state.notes);
    } catch (_) { /* ignore вЂ” РЅРµ Capacitor */ }
  } catch (e) {
    console.error('[INIT] Initialization error:', e);
    Audit.error('db', e, { action: 'appInit' });
    const list = document.getElementById('list');
    if (list) {
      list.innerHTML = `<div class="empty" style="color:var(--overdue)">
        <div class="greeting">РћС€РёР±РєР° РёРЅРёС†РёР°Р»РёР·Р°С†РёРё</div>
        ${escapeHtml(e.message)}<br><br>
        <strong>Р РµС€РµРЅРёРµ:</strong> РѕС‚РєСЂРѕР№С‚Рµ С„Р°Р№Р» С‡РµСЂРµР· Р»РѕРєР°Р»СЊРЅС‹Р№ СЃРµСЂРІРµСЂ:<br>
        <code style="font-size:11px; background:rgba(0,0,0,0.05); padding:4px 8px; border-radius:4px; display:inline-block; margin-top:8px;">
          python -m http.server 8080
        </code><br>
        Р·Р°С‚РµРј <code style="font-size:11px;">http://localhost:8080</code>
      </div>`;
    }
  }
})();
}

// DL-006: СЌРєСЃРїРѕСЂС‚/РѕС‡РёСЃС‚РєР° Р¶СѓСЂРЅР°Р»Р° РѕР±СѓС‡РµРЅРёСЏ (РєРѕРЅСЃРѕР»СЊ Р±СЂР°СѓР·РµСЂР°).
if (typeof window !== 'undefined') {
window.__exportTraining = () => exportTrainingLog(window.localStorage);
window.__clearTraining = () => { clearTrainingLog(window.localStorage); };
}

// Р РµРіРёСЃС‚СЂР°С†РёСЏ service worker: app shell РІ РєСЌС€Рµ, РѕС„Р»Р°Р№РЅ-РїРµСЂРµР·Р°РїСѓСЃРє.
// РџРѕСЃР»Рµ РѕРїСЂРµРґРµР»РµРЅРёСЏ Audit, С‡С‚РѕР±С‹ РЅРµ Р±С‹Р»Рѕ TDZ.
if (typeof navigator !== 'undefined' && 'serviceWorker' in navigator) {
  const register = () => navigator.serviceWorker.register('./sw.js', { updateViaCache: 'none' })
    .catch(err => { try { Audit.error('pwa', err, { action: 'registerSW' }); } catch (_) {} });
  if (document.readyState === 'complete') register();
  else window.addEventListener('load', register, { once: true });
}
