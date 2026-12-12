
import { TUNING, BRANCHES, BRANCH_KEYS } from './js/constants.js';
import { Tokenizer } from './js/stemmer.js';
import { SeedsClassifier, fallbackGuard } from './js/classifier.js';
import { DueParser } from './js/due-parser.js';
import { DueState, DueStateCalculator, isOverdue } from './js/due-state.js';
import { filterLiveSheet, filterDeletedToday } from './js/live-sheet.js';
import { branchStatuses } from './js/branches.js';
import { nextMidnight, startOfDay } from './js/time.js';
import { applyTextEdit } from './js/note-edit.js';
import { GESTURE, resolveTouchAction, resolveMouseAction, placeMenu } from './js/gestures.js';
import { isDuplicateAdd } from './js/dedup.js';
import { createSerialQueue } from './js/add-queue.js';
import { validateImport, planImport } from './js/import.js';
import { buildExport, validateExport, computeFileHash } from './js/export-format.js';
import { promTx, applyMergePlan, readSnapshot, applyDecay } from './js/idb.js';
import { extractEntities, computeCooccurrence, clusterNotes } from './js/entities.js';
import { computeSheets, overflowKeys, filterBySheet, resolveActiveSheet, shiftSheet, sheetTitle } from './js/sheets.js';
import { computeCollapseThreshold, partitionNotes } from './js/sheet-policy.js';
import { computeSalience } from './js/adaptive-state.js';
import { applyAuditEventTo } from './js/audit.js';
import { computeMood, cssVarsForMood } from './js/context-mood.js';
import { applyPlatformClass, hapticLight, shareText, safeAreaInsets } from './js/platform.js';
import { loadBias, saveBias, biasToLabel, biasToAriaValueText } from './js/mood-bias.js';
import { loadConfig, saveConfig, getConfigValue } from './js/ml-config.js';
import { appendSalienceSample, shouldRecalibrate, computeCalibration } from './js/ml-calibration.js';
import { renderNoteRow } from './js/render-note-row.js';
import { pushHistory, buildMonitorData, buildSparklinePath } from './js/service-monitor.js';
import { installControlSystem, getViewportMetrics } from './js/control.js';
import { SHORTCUT_ACTIONS, installShortcuts } from './js/shortcuts.js';
import { contextKey, chooseArm, updateArm, loadBandit, saveBandit } from './js/bandit-policy.js';
import { appendTrainingRecord, summarizeTraining, readTrainingLog, exportTrainingLog, clearTrainingLog } from './js/training-audit.js';
import {
  initialCapsuleState, toggleCapsule, closeCapsuleOnSheetChange,
  trackCapsuleAppearance, shouldEmitUndo,
  shouldEmitIgnore, markIgnoreEmitted,
} from './js/capsule-ui.js';
import {
  makeEvent, errorEvent, createSessionId, getOrCreateDeviceId,
  truncateText, buildAuditExport, createFallbackQueue, flushAuditQueue, readAuditLogs, DEFAULT_FALLBACK_KEY
} from './js/audit.js';
import { makeEvent as makeActionEvent, typeFilterTypes, typeTagClass } from './js/action-log.js';
import { UserOverrideService } from './js/learning-service.js';

const APP_VERSION = 'v0.50';

let diagTapCount = 0;
let diagTapTimer = null;

window.handleVersionTap = function handleVersionTap() {
  diagTapCount++;
  clearTimeout(diagTapTimer);
  diagTapTimer = setTimeout(() => { diagTapCount = 0; }, 1500);
  if (diagTapCount >= 7) {
    diagTapCount = 0;
    state.diagMode = !state.diagMode;
    toast(state.diagMode ? '�?�?Ѕи�?�?т �?�?�?т�?�?' : '�?�?Ѕи�?�?т у�?т�?�?');
    if (!state.diagMode) document.body.classList.remove('diag-on');
    render();
  }
};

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
      if (!backup) throw new Error('�?ь�?а�? Ѕе Ѕа�?�?еЅ');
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

// �?��?� �?�?�?и�? �?е�?у�?Іи�? и �?�?иб�?�? �?��?��?��?��?��?��?��?��?��?��?��?��?��?��?��?��?��?��?��?��?��?��?��?��?��?��?��?��?��?��?��?��?��?��?��?��?��?��?��?��?��?��?��?��?��?��?��?�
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

  // �?�?у�?аЅ�?І�?а І fallback у �?�?�?�?�?�? тез�?лъ�?а�?а push (R-7): уб�?�? Іи�?еЅ І �?�?Ѕу�?ли
  // т�?ІЅ�? �?�?иЅ таз, �?�?�?ети у�?и�?ае�? уа�?а �?�?ете�?ъ (fallback.lost()).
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

  // �?е бл�?�?ит�?е�? UI: �?ти уб�?е �?�? у�?б�?�?ие �?�?�?�?и�? І fallback-�?�?ете�?ъ.
  function log(payload) {
    let ev;
    try { ev = event(payload); } catch (e) { console.error('[audit] event build failed:', e); return null; }
    // �?�? иЅи�?иализа�?ии �?�? ь�?�? Ѕе �?�?иб�?а: �?�?�?и�? І fallback и за�?и�?е�? Ѕа APP_START.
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

  // �?етеЅ�?у Ѕа�?�?�?леЅЅ�?�? �?�?ете�?и І �?�? (APP_START).
  // ЎЅа�?ала addLog, �?�?алеЅие �? �?�?лъ�?�? �?�?уле �?у�?е�?а; уб�?�?Ѕ�?е І�?зІта�?аы�?уя І �?�?ете�?ъ.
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
      // Ўб�?�? �?�?еЅия Ѕе �?ау�?ит�?е�? �?�?у�?�?�? у�?иу�?�?�? (R-1): Ѕат�?ж�? �? �?�?иб�?а.
      console.error('[audit] buildExport DB:', err);
      throw err;
    }
    // Pending из fallback �?�?�?�?е�?иІаы�?уя у �?е�?�?�?ли�?а�?ие�? �?�? eventId (R-11).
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
  
  // batch-�?�?еЅие evidence + meta �?�?Ѕи�? І�?з�?І�?�?
  const [allEvidence, allMeta] = await Promise.all([DB.getAllEvidence(), DB.getAllMeta()]);
  
  // 1. USER_OVERRIDE �? �?а�?уи�?алъЅ�?�? �?ти�?ти�?е�?
  for (const s of stems) {
    const override = UserOverrideService.findOverride(s, allMeta, allEvidence);
    if (override) return override;
  }
  // �?ббтеІиа�?�?т�? и�?�?�?уя �?�? a: �?те�?и�?у�?
  const tokens = Tokenizer.tokens(text);
  for (const tok of tokens) {
    const override = UserOverrideService.findOverride(tok.stem, allMeta, allEvidence);
    if (override) return override;
  }
  
  // 2. SEED (би�?та�?�?�? + ул�?Іа + fuzzy)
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
            // M3-LEARN: override �?етез UserOverrideService (без guard)
            const now = Date.now();
            const createdStems = await UserOverrideService.override(c.noteText, c.lastBranch, note.id, now, DB);
            // Ў�?ат�?е �?б�?�?еЅие �?�?же таб�?�?ае�? (�?ля learned, Ѕ�? guard �?у�?а�?�?уя)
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
              // toast у �?�?�?�?�?�? лиу�?�?І + undo
              const cur = state.notes.find(x => x.id === note.id);
              if (cur) {
                const tgt = noteTargetSheet(cur, computeSheets(state.notes));
                if (tgt !== state.activeSheet) {
                  toast(`�?а�?�?�?Ѕил: �?? ${BRANCHES[c.lastBranch]?.name || '�?�?у�?�?'} · Ѕа лиу�?е`, { actionLabel: '�?�?�?т�?�?ъ', onAction: () => switchSheetTo(tgt), duration: 4000 });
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
    el.textContent = `�?�?тте�?�?ия: ${n} · ${Math.ceil(TUNING.CORRECTION_DEBOUNCE_MS/1000)}у`;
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

const state = { notes: [], diagMode: false, pendingDelete: null, girlTimer: null, diagTapCount: 0, lastAdd: null, adding: false, trashExpanded: false, activeSheet: null, S_struct: 0.5, eventsCount: 0, lastReward: 0, capsuleUi: initialCapsuleState(), capsuleCount: 0, moodBias: loadBias(window.localStorage), mlConfig: loadConfig(window.localStorage), mlHistory: [], salienceStats: [], lastCalibrationAtEvents: 0, lastMood: null, capsuleIgnoreTimer: null, bandit: loadBandit(window.localStorage), controlProfile: null, shortcutsActive: false };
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

  toast(`ЎІетЅ�?л І �?а�?у�?л�? · ${count}`, {
    actionLabel: 'РазІетЅ�?�?ъ',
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
    // M5-001: изІле�?еЅие у�?�?Ѕ�?у�?е�? и �?�?�?�?ттеЅ�?ии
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
  // �?�?уу�?аЅ�?ІлеЅие из �?�?тзиЅ�? и «ІетЅ�?�?ъ» �?иу�?и�?а �? �?�?Ѕ�? и �?�? же �?е�?у�?Іие �?ля �?�?лъз�?Іа�?еля:
  // �?ауи�? �?�?�?у�?аз�?�?, �?�?�?б�? �?�?І�?�?тЅ�?е «ІетЅ�?�?ъ» Ѕе �?ал�? л�?жЅ�?�? UNDO_DELETE.
  hideGirl();
  state.pendingDelete = null;
  await render();
}

async function undoDelete() {
  if (!state.pendingDelete) return;
  const id = state.pendingDelete;
  const n = state.notes.find(x => x.id === id);
  // �?а�?е�?�?а �?же Ѕе �?�?алеЅа (е�? ІетЅ�?ли из �?�?тзиЅ�?) или иу�?езла �? Ѕе �?и�?е�? л�?жЅ�?�? UNDO_DELETE.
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
  // �?ти�?еЅи�?ъ decay у retire �?�? Іуе�? evidence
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
      // Retire: �?�?али�?ъ еули evidence=0 и иу�?�?�? RETIRE_AFTER_DAYS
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
  const months = ['яЅІ','�?еІ','�?ат','а�?т','�?ая','иыЅ','иыл','аІ�?','уеЅ','�?�?�?','Ѕ�?я','�?е�?'];
  let dayLabel;
  if (dayDiff === 0) dayLabel = 'уе�?�?�?Ѕя';
  else if (dayDiff === 1) dayLabel = 'заІ�?та';
  else if (dayDiff === 2) dayLabel = '�?�?улезаІ�?та';
  else if (dayDiff === -1) dayLabel = 'І�?ета';
  else dayLabel = `${d.getDate()} ${months[d.getMonth()]}`;
  const timeLabel = `${hh}:${mm}`;
  if (timeLabel === '23:59') return dayLabel;
  return `${dayLabel} ${timeLabel}`;
}

function formatTimeAgo(ts) {
  const diff = Date.now() - ts;
  const mins = Math.floor(diff / 60000);
  if (mins < 1) return '�?�?лъ�?�? �?�?�?';
  if (mins < 60) return `${mins} �?иЅ Ѕаза�?`;
  const hours = Math.floor(mins / 60);
  if (hours < 24) return `${hours} �? Ѕаза�?`;
  const days = Math.floor(hours / 24);
  return `${days} �?Ѕ Ѕаза�?`;
}

function formatTimeUntil(ts) {
  const diff = ts - Date.now();
  if (diff < 0) return '�?т�?ут�?�?еЅ�?';
  const mins = Math.floor(diff / 60000);
  if (mins < 60) return `�?етез ${mins} �?иЅ`;
  const hours = Math.floor(mins / 60);
  if (hours < 24) return `�?етез ${hours} �?`;
  const days = Math.floor(hours / 24);
  return `�?етез ${days} �?Ѕ`;
}

function formatDate(ts) {
  const d = new Date(ts);
  const days = ['І�?у�?теуеЅъе','�?�?Ѕе�?елъЅи�?','І�?�?тЅи�?','уте�?а','�?е�?Іет�?','�?я�?Ѕи�?а','у�?бб�?�?а'];
  const months = ['яЅІатя','�?еІталя','�?ат�?а','а�?теля','�?ая','иыЅя','иыля','аІ�?�?у�?а','уеЅ�?ябтя','�?�?�?ябтя','Ѕ�?ябтя','�?е�?абтя'];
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
  // �?а�?�?л�?І�?�?
  const active = sheets.find(s => s.key === activeKey) || sheets[0];
  document.getElementById('sheetTitle').textContent = `${active.title} · ${active.count}`;
  // �?�?�?�?и
  const dots = document.getElementById('sheetDots');
  dots.innerHTML = sheets.map(s => {
    const isActive = s.key === activeKey;
    const color = s.key === null ? 'var(--accent)' : `var(--branch-${s.key})`;
    return `<button class="sheet-dot${isActive ? ' active' : ''}" type="button" data-sheet="${s.key === null ? 'main' : s.key}" style="--dot-color: ${color}" aria-label="${s.title}, за�?е�?�?�?: ${s.count}" ${isActive ? 'aria-current="page"' : ''}></button>`;
  }).join('');
  // Ў�?тел�?и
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
  const title = target === null ? '�?лаІЅ�?�?' : `«${sheetTitle(target)}»`;
  toast(`�?а�?е�?�?а Ѕа ${title}`, { actionLabel: '�?�?�?т�?�?ъ', onAction: () => switchSheetTo(target), duration: 4000 });
}

function checkSheetDisappear(prevActive) {
  if (prevActive === null) return;
  const sheets = computeSheets(state.notes);
  if (!resolveActiveSheet(sheets, prevActive)) {
    toast(`�?иу�? «${sheetTitle(prevActive)}» уІетЅ�?луя �? за�?е�?�?и уЅ�?Іа Ѕа �?лаІЅ�?�?`);
  }
}

async function render() {
  document.getElementById('dateTitle').textContent = 'Ўе�?�?�?Ѕя';
  document.getElementById('dateSub').textContent = formatDate(Date.now());
  const list = document.getElementById('list');
  const now = Date.now();

  // �?иу�?�?
  const sheets = computeSheets(state.notes);
  state.activeSheet = resolveActiveSheet(sheets, state.activeSheet);
  const activeKey = state.activeSheet;
  const overflow = new Set(overflowKeys(sheets));

  // �?иІ�?�? лиу�?, �?�?�?илъ�?т�?ІаЅЅ�?�? �?�? а�?�?иІЅ�?�?�? лиу�?�?
    const allSheet = liveSheet();
    const sheet = filterBySheet(allSheet, activeKey, overflow);
    const open = sheet.filter(n => n.completedAt === null);
    const closed = sheet.filter(n => n.completedAt !== null);
    // �?ау�?т�?еЅие лиу�?а: �?иу�?ая �?�?Ѕ�?�?ия, render() �?�?лъ�?�? �?ти�?еЅяе�? тез�?лъ�?а�?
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
        // �?т�?уа�?иІаЅие: surfaced �? Ѕа лиу�?, �?у�?алъЅ�?е �? �?а�?у�?ла (а�?�?�?т�?е�?Ѕ UI �? �?�?зже)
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

  // «�?т�?ут�?�?еЅ�?»: Ѕа �?лаІЅ�?�? �?л�?балъЅ�?е, Ѕа лиу�?е Іе�?�?и �? �?�?лъ�?�? е�?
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
      html += `<div class="empty"><div class="greeting">�?а �?лаІЅ�?�? �?�?у�?�?.</div>�?у�? тазл�?жеЅ�? �?�? лиу�?а�? �? �?�?лиу�?а�? ІЅиз�?.</div>`;
    } else if (activeKey !== null) {
      html += `<div class="empty"><div class="greeting">�?а ь�?�?�? лиу�?е �?�?у�?�?.</div>�?а�?е�?�?и ІетЅ�?�?уя, �?�?�?�?а Іе�?�?а уЅ�?Іа тазтау�?�?�?уя.</div>`;
    } else {
      html += `<div class="empty"><div class="greeting">�?�?�? за�?а�?и.</div>�?иу�? �?�?�?т�?�?, �?еу�?а �?Ѕ�?�?�?.</div>`;
    }
  } else {
    if (overdue.length > 0) {
          html += `<div class="overdue-block" id="overdueBlock"><div class="overdue-head" id="overdueHead"><span>�?т�?ут�?�?еЅ�? · ${overdue.length}</span><span class="chev">�?</span></div><div id="overdueBody"></div></div>`;
        }
        if (capsule) {
              const isOpen = state.capsuleUi.open && state.capsuleUi.branchKey === activeKey;
              html += `<div class="capsule" id="capsuleBlock" data-branch="${activeKey ?? ''}">`;
              html += `<div class="capsule-head" data-action="toggle-capsule">`;
              html += `<span>�?а�?у�?ла · ${capsule.count}</span>`;
              html += `<span class="chev ${isOpen ? 'open' : ''}">�?</span>`;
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
    // �?а�?�?жеу�?: �?�?лъ�?�? Ѕа �?лаІЅ�?�?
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
            html += `<div class="digest-head">�??� �?а�?�?жеу�? · ${clusters.size} �?е�?�?</div>`;
            let groupIndex = 1;
            for (const [, noteIds] of clusters) {
              const showIds = noteIds.slice(0, maxHint);
              const extra = noteIds.length > maxHint ? `<span class="digest-extra"> +${noteIds.length - maxHint}</span>` : '';
              html += `<div class="digest-cluster">`;
              html += `<div class="digest-cluster-head">�?т�?�?�?а ${groupIndex}</div>`;
              for (const nid of showIds) {
                const n = allUrgent.find(x => x.id === nid);
                if (n) {
                  html += `<div class="digest-item" data-id="${escapeHtml(nid)}"><span>· ${escapeHtml(n.text)}</span></div>`;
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
      html += `<div class="section-head">Ў�?елаЅ�? уе�?�?�?Ѕя · ${closed.length}</div>`;
      closed.forEach(n => html += renderNote(n, now));
    }
  }
  const allDeleted = filterDeletedToday(state.notes, now);
  const deleted = filterBySheet(allDeleted, activeKey, overflow);
  if (deleted.length > 0) {
    html += `<div class="trash-block ${state.trashExpanded ? 'expanded' : ''}" id="trashBlock">
      <div class="trash-head" id="trashHead"><span>�?�?тзиЅа · ${deleted.length}</span><span class="chev">�?</span></div>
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
      body.innerHTML = show.map(n => `<div class="overdue-item" data-id="${escapeHtml(n.id)}"><span>· ${escapeHtml(n.text)}</span><span class="due-label">${n.dueAt ? formatDue(n.dueAt) : ''}</span></div>`).join('') + (!expanded && overdue.length > 2 ? `<div class="overdue-more" id="overdueMore">е�?�? ${overdue.length - 2}</div>` : '');
      body.querySelectorAll('.overdue-item').forEach(el => el.addEventListener('click', () => toggleNote(el.dataset.id)));
      const more = document.getElementById('overdueMore');
      if (more) more.addEventListener('click', () => { expanded = true; renderBody(); });
    };
    renderBody();
    head.addEventListener('click', () => { expanded = !expanded; block.classList.toggle('expanded', expanded); renderBody(); });
  }
  // �?а�?�?жеу�?: �?ли�? �?�? за�?е�?�?е �?? toggle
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
  if (dueLabel && !closed) dueHtml = `<div class="note-due ${isOverdue(dueState) ? 'overdue' : ''}">�?�? ${dueLabel}</div>`;
  
  // ИЎ�?Р�?�?�?�?�?�?: �?�?�?�?иуъ ут�?�?а жизЅи І �?иа�?Ѕ�?у�?и�?е
  let lifetimeHtml = '';
  if (state.diagMode) {
    const age = formatTimeAgo(n.createdAt);
    const until = n.dueAt ? formatTimeUntil(n.dueAt) : '';
    lifetimeHtml = `<div class="note-lifetime">у�?з�?аЅ�? ${age}${until ? ` · ут�?�? ${until}` : ''}</div>`;
  }
  
  const diagHtml = `<div class="note-diag"><span class="tag">branch: ${n.branch || '?'}</span><span class="tag">conf: ${(n.branchConfidence || 0).toFixed(2)}</span><span class="tag">src: ${n.branchSource || '?'}</span>${n.matchedToken ? `<span class="tag">tok: ${escapeHtml(n.matchedToken)}</span>` : ''}${n.correctionCount ? `<span class="tag">corr: ${n.correctionCount}</span>` : ''}<span class="tag">state: ${dueState}</span></div>${lifetimeHtml}`;

    return renderNoteRow(n, {
      variant: 'sheet',
      now,
      classes: { completed: 'closed' },
      swipeBg: true,
      swipeBgText: (x) => (x.completedAt != null ? 'уЅя�?ъ' : 'І�?�?�?лЅеЅ�?'),
      branch: true,
      branchStyleFn: branchStyle,
      bodyWrap: true,
      dueHtml: () => dueHtml,
      diagHtml: () => diagHtml,
    });
  }

function renderDeleted(n) {
  return `<div class="note deleted" data-deleted-id="${escapeHtml(n.id)}"><div class="note-branch" style="${branchStyle(n.branch)}"></div><div class="note-body"><div class="note-text">${escapeHtml(n.text)}</div><div class="note-trash-actions"><span class="note-trash-hint">І �?�?тзиЅе �?�? �?�?л�?Ѕ�?�?и</span><button class="note-restore" data-restore="${escapeHtml(n.id)}">ІетЅ�?�?ъ</button></div></div></div>`;
}

function attachNoteHandlers() {
  document.querySelectorAll('.note:not(.deleted)').forEach(el => {
    const id = el.dataset.id;

    // �?��?� �?ауаЅие �?��?��?��?��?��?��?��?��?��?��?��?��?��?��?��?��?��?��?��?��?��?��?��?��?��?��?��?��?��?��?��?��?��?��?��?��?��?��?��?��?��?��?��?��?��?��?��?��?��?��?��?��?��?��?��?��?��?�
    let startX = 0, startY = 0, dxRaw = 0, dyRaw = 0;
    let tapStart = 0, longPressed = false, touchTimer = null;
    let multi = false, lastTouchTs = 0;
    const clearTouchTimer = () => { if (touchTimer) { clearTimeout(touchTimer); touchTimer = null; } };
    const resetTouch = () => { dxRaw = 0; dyRaw = 0; longPressed = false; };
    // �?�?уле touchend бта�?зет �?л�?�? compatibility mouse events (mousedown �?? mouseup �?? click)
    // и click. �?уЅ�?ІЅая за�?и�?а �? preventDefault І touchend; guard Ѕиже у�?та�?�?е�?,
    // еули compat-у�?б�?�?ие Іу�? же �?ти�?л�? (Safari/у�?ат�?е Chrome).
    const isCompatMouse = e =>
      (e.sourceCapabilities && e.sourceCapabilities.firesTouchEvents) || Date.now() - lastTouchTs < 700;

    el.addEventListener('touchstart', e => {
      lastTouchTs = Date.now();
      // �?ауаЅие за�?е�?�?и б�?лъ�?е Ѕе �?�?т�?ж�?ае�? click (touchend �?ауи�? compatibility
      // у�?б�?�?ия), �?�?ь�?�?�?�? �?�?�?т�?�?�?е �?еЅы за�?т�?Іае�? з�?еуъ �? �?�? �?и�?уа ь�?�? �?елал
      // document-click. �?�?Іе�?еЅие �?�? же: �?а�? �?и�?�? �?еЅы е�?�? за�?т�?Іае�?.
      const openMenu = document.getElementById('branchMenu');
      if (openMenu.classList.contains('visible')) openMenu.classList.remove('visible');
      if (e.touches.length !== 1) {          // І�?�?т�?�? �?але�?: жеу�? �?�?�?еЅяе�?, �?еЅы Ѕе �?�?�?т�?Іае�?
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
      // �?�?лъ�?и�?а�?: І�?�?т�?�? �?але�? �?�?�? ле�?ъ ІЅе за�?е�?�?и, �?�?ь�?�?�?�? �?т�?Іетяе�? �?иул�?
      // �?ауаЅи�?, а Ѕе �?�?, �?�?�?ал ли �?Ѕ І ь�?�?�? ьле�?еЅ�?. �?еу�? �?�?�?еЅяе�?.
      if (e.touches.length !== 1) { clearTouchTimer(); multi = true; return; }
      dxRaw = e.touches[0].clientX - startX;
      dyRaw = e.touches[0].clientY - startY;
      const ax = Math.abs(dxRaw), ay = Math.abs(dyRaw);
      if (ax > GESTURE.MOVE_THRESHOLD || ay > GESTURE.MOVE_THRESHOLD) clearTouchTimer();
      // ЎІа�?�? ІлеІ�? �? �?�?�?у�?аз�?а «І�?�?�?лЅеЅ�?/уЅя�?ъ»; І�?таІ�? и Іет�?и�?алъ Ѕи�?е�?�? Ѕе �?елаы�?.
      if (dxRaw < -GESTURE.MOVE_THRESHOLD && ax > ay) {
        el.classList.add('swiping');
        el.style.transform = `translateX(${Math.max(dxRaw, -GESTURE.SWIPE_MAX)}px)`;
      } else {
        el.classList.remove('swiping');
        el.style.transform = '';
      }
    }, { passive: true });

    el.addEventListener('touchend', e => {
      // preventDefault Ѕа touchend �?�?�?еЅяе�? compatibility mouse events и click:
      // без Ѕе�?�? �?а�? �?а�?�? �?І�?�?Ѕ�?�? toggle, а long-press �?�?�? же за�?т�?Іае�? �?еЅы.
      e.preventDefault();
      lastTouchTs = Date.now();
      clearTouchTimer();
      // �?�?лъ�?и�?а�?: І�?�?т�?�? �?але�? ІЅе за�?е�?�?и �?�?же у�?и�?ае�?уя. �?�?�?а Ѕа ь�?таЅе
      // �?у�?а�?�?уя �?але�? �? жеу�? Ѕе заІет�?ае�? и Ѕе �?ете�?лы�?ае�? за�?е�?�?�?.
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
      // �?�?лъ�?�? І�?�?�?лЅеЅие/уЅя�?ие. Ј�?алеЅие из �?ауаЅи�? ЅеІ�?з�?�?жЅ�?.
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

    // �?��?� �?�?�?ъ �?��?��?��?��?��?��?��?��?��?��?��?��?��?��?��?��?��?��?��?��?��?��?��?��?��?��?��?��?��?��?��?��?��?��?��?��?��?��?��?��?��?��?��?��?��?��?��?��?��?��?��?��?��?��?��?��?��?��?��?��?�
    let mouseDown = false, mouseStartX = 0, mouseStartY = 0;
    let mouseMoved = false, mouseLong = false, mouseTimer = null, mouseTapStart = 0;
    const clearMouseTimer = () => { if (mouseTimer) { clearTimeout(mouseTimer); mouseTimer = null; } };

    el.addEventListener('mousedown', e => {
      if (isCompatMouse(e)) return;             // compatibility-у�?б�?�?ие �?�?уле �?ауаЅия
      if (e.button !== 0) return;               // �?�?�? и уте�?Ѕяя �?Ѕ�?�?�?а І жеу�?а�? Ѕе �?�?ау�?І�?ы�?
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
      // �?�?�?�?у�?аЅие �?�?уле long-press: click у target = за�?е�?�?а Ѕе �?�?лжеЅ за�?т�?�?ъ
      // �?еЅы, у�?�?лъ�?�? б�? Ѕи �?лил�?уъ �?�?етжаЅие (M-1).
      if (wasLong) suppressMenuClickUntil = Date.now() + 150;
      mouseMoved = false; mouseLong = false;
      // �?ете�?ау�?иІаЅие �?�?�?ъы и �?�?�? �?�? уы�?а Ѕе �?�?�?�?�?я�?; �?�?алеЅия з�?еуъ Ѕе�?.
      if (action === 'toggle') toggleNote(id);
    });

    el.addEventListener('mouseleave', () => {
      clearMouseTimer();
      mouseDown = false; mouseMoved = false; mouseLong = false;
    });

    el.addEventListener('contextmenu', e => {
      e.preventDefault();                       // Ѕа�?иІЅ�?е �?еЅы Ѕе Ѕ�?жЅ�? Ѕи Ѕа �?�?�?и, Ѕи Ѕа �?а�?е
      if (isCompatMouse(e)) return;             // �?еЅы �?же �?�?�?т�?�?�? touch-Іе�?�?�?�?
      clearMouseTimer();
      mouseLong = true;
      openBranchMenu(id, e.clientX, e.clientY);
    });
  });
}

// �?�?�?аІлеЅие «�?ли�?а-�?І�?у�?а» �?�?�?т�?Іаы�?е�?�? жеу�?а (уиЅ�?е�?и�?еу�?и�? click �?�?уле
// long-press/contextmenu). �?тиІязаЅ�? �? жеу�?�?, а Ѕе �? у�?�?лъзя�?е�?�? �?�?Ѕ�?:
// �?�?уле �?�?�?т�?�?ия �?еЅы �?ауи�?уя �?�?лъ�?�? ближа�?�?и�? click, а �?у�?зЅаЅЅ�?�? �?а�?
// �?�? �?�?Ѕ�?�?�? �?етез 150+ �?у �?т�?�?�?�?и�?.
let suppressMenuClickUntil = 0;

function openBranchMenu(noteId, x, y) {
  const note = state.notes.find(n => n.id === noteId);
  if (!note) return;
  Audit.log({ type: 'UI', source: 'ui', result: 'ok', noteId: note.id, details: { action: 'openBranchMenu' } });
  const menu = document.getElementById('branchMenu');
  const statuses = branchStatuses(state.notes, BRANCH_KEYS, Date.now())
    .sort((a, b) => Number(a.sleeping) - Number(b.sleeping) || (b.lastUsedAt || 0) - (a.lastUsedAt || 0));
  menu.innerHTML = `<div class="branch-menu-item edit" data-action="edit"><span class="branch-menu-swatch" style="background: var(--muted); display:flex; align-items:center; justify-content:center; font-size:10px; color: var(--bg)">�?�</span><span>Из�?еЅи�?ъ �?е�?у�?</span></div>
    <div class="branch-menu-item" data-action="share"><span class="branch-menu-swatch" style="background: var(--accent); display:flex; align-items:center; justify-content:center; font-size:10px; color: var(--bg)">�??</span><span>�?�?�?ели�?ъуя</span></div>`
    + statuses.map(({ key: k, sleeping }) => {
    const isCurrent = note.branch === k;
    const tail = isCurrent
      ? '<span style="margin-left:auto">�??</span>'
      : (sleeping ? '<span class="branch-sleep">у�?и�?</span>' : '');
    return `<div class="branch-menu-item ${isCurrent?'current':''} ${sleeping?'sleeping':''}" data-branch="${k}"><div class="branch-menu-swatch" style="${branchStyle(k)}"></div><span>${BRANCHES[k].name}</span>${tail}</div>`;
  }).join('') + `<div class="branch-menu-item clear" data-branch="">�? Јбта�?ъ Іе�?�?�?</div>`
    + `<div class="branch-menu-item clear danger" data-action="delete"><span class="branch-menu-swatch" style="background: var(--overdue); display:flex;align-items:center;justify-content:center;font-size:10px;color:var(--bg)">�???</span><span>Ј�?али�?ъ</span></div>`;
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
        toast('�?е�?у�? из�?еЅ�?Ѕ');
      }
    }
    await render();
  };
  ta.addEventListener('keydown', e => {
    if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); finish(true); }
    else if (e.key === 'Escape') { e.preventDefault(); finish(false); }
  });
  ta.addEventListener('blur', () => finish(true));
}

document.addEventListener('click', e => {
  const menu = document.getElementById('branchMenu');
  if (!menu.classList.contains('visible')) return;
  // �?ауи�? �?�?лъ�?�? click-�?І�?у�? �?�?�?т�?Іаы�?е�?�? жеу�?а (уиЅ�?е�?и�?еу�?и�? click �?�?уле
  // long-press/�?�?�?). �?�?�?аІлеЅие �?�?т�?�?�?�?е и �?тиІязаЅ�? �? жеу�?�?, �?�?ь�?�?�?�? �?а�?
  // �?�? �?�?Ѕ�?�?�? �?еЅы �?етез 150+ �?у утаба�?�?Іае�? (M-2), а �?ли�? ІЅе �?еЅы �?
  // за�?т�?Іае�? е�? (M-1).
  if (Date.now() < suppressMenuClickUntil) { e.stopPropagation(); e.preventDefault(); return; }
  if (!menu.contains(e.target)) menu.classList.remove('visible');
}, true);

const PHRASES = ['�?Ѕ�? уе�?�?ау �?т�?�?а�?�?�?₦', '�?�?�?Ѕ�?? �?�?�? �?ти уе�?�?Ѕ�?�?₦', 'Ј�?�?�?�?. ЈІетеЅ?', '�?�?�?�?ж�?и, �?�?жЅ�? ІетЅ�?�?ъ₦', 'ЈЅ�?у�?? �?�? ла�?Ѕ�?₦'];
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
const draft = document.getElementById('draft');
const hint = document.getElementById('inputHint');
draft.addEventListener('input', () => {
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
      if (due) chips.push(`<span class="hint-chip due">ут�?�?: ${formatDue(due.dueAt)}</span>`);
      if (cls.branch) chips.push(`<span class="hint-chip">Іе�?�?а: ${BRANCHES[cls.branch]?.name || cls.branch} · ${Math.round(cls.confidence*100)}%</span>`);
      chips.push(`<span class="hint-chip">src: ${cls.source}</span>`);
      hint.innerHTML = chips.join('');
    } catch (e) { console.error('input hint error:', e); Audit.error('note', e, { action: 'inputHint' }); }
  }, 200);
});
document.addEventListener('keydown', e => {
  if (e.target.id !== 'draft') return;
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
          toast('�?�?иб�?а: ' + (err && (err.message || err.name)) || String(err));
          if (!draft.value.trim()) {
            draft.value = text;
            draft.style.height = 'auto';
          }
        }
      });
    }
  }
});

document.getElementById('settingsBtn').addEventListener('click', () => {
  state.diagTapCount++;
  if (state.diagTapCount >= TUNING.DIAGNOSTIC_TAPS_REQUIRED) {
    state.diagMode = !state.diagMode;
    document.body.classList.toggle('diag-on', state.diagMode);
    state.diagTapCount = 0;
    toast(`�?иа�?Ѕ�?у�?и�?а ${state.diagMode ? 'І�?лы�?еЅа' : 'І�?�?лы�?еЅа'}`);
    document.getElementById('footer').textContent = `�?иІ�?�? бл�?�?Ѕ�?�? · v0.4 · �?иа�?Ѕ�?у�?и�?а: ${state.diagMode ? 'І�?л' : 'І�?�?л'}`;
    render();
  } else {
    document.getElementById('footer').textContent = `�?иІ�?�? бл�?�?Ѕ�?�? · v0.4 · ${state.diagTapCount}/${TUNING.DIAGNOSTIC_TAPS_REQUIRED} �?а�?�?І`;
  }
});

document.getElementById('girlUndo').addEventListener('click', undoDelete);
document.getElementById('girl').addEventListener('click', e => { if (e.target.id !== 'girlUndo') undoDelete(); });

let toastTimer = null;
let overrideUndo = null;

function showOverrideToast(stems, branch, noteId) {
  if (stems.length === 0) return;
  const label = stems.length === 1 ? stems[0] : `${stems[0]} +${stems.length - 1}`;
  overrideUndo = { stems, branch, noteId };
  toast(`�?а�?�?�?Ѕил: ${label} �?? ${BRANCHES[branch]?.name || branch}`, {
    actionLabel: '�?�?�?еЅи�?ъ',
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
    toast('�?�?�?еЅеЅ�?: �?б�?�?еЅие І�?зІта�?еЅ�? �? seed');
  } catch (e) {
    console.error('undo override error:', e);
    Audit.error('db', e, { action: 'undoOverride' });
    toast('�?�?иб�?а �?�?�?еЅ�?');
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

      const fmt = (v, d = 3) => (v == null ? '�?' : Number(v).toFixed(d));

          const cal = computeCalibration(state, { config: state.mlConfig });
          const calCount = cal.changes.length;
                const train = summarizeTraining(readTrainingLog(window.localStorage));
                const banditCtx = Object.keys(state.bandit?.contexts ?? {}).length;

                return `
        <div class="ml-panel">
          <div class="ml-row"><span>S_struct</span><b>${fmt(data.S_struct)}</b></div>
          <div class="ml-row"><span>C_tension</span><b>${fmt(data.C_tension)}</b></div>
          <div class="ml-row"><span>moodBias</span><b>${fmt(data.moodBias, 1)}</b></div>
          <div class="ml-row"><span>�?H Іе�?�?и</span><b>${fmt(data.deltaH, 1)}°</b></div>
          <div class="ml-row"><span>�?а�?у�?ла</span><b>${data.capsuleCount}</b></div>
          <div class="ml-row"><span>Ў�?б�?�?ия</span><b>${data.eventsCount}</b></div>
          <div class="ml-row"><span>�?�?уле�?Ѕяя Ѕа�?та�?а</span><b>${fmt(data.lastReward, 2)}</b></div>
          <div class="ml-row"><span>θ surface</span><b>${fmt(data.config.thetaSurface, 2)}</b></div>
          <div class="ml-row"><span>α</span><b>${fmt(data.config.alpha, 2)}</b></div>
        <div class="ml-row"><span>�?алибт�?І�?а</span><b>${calCount === 0 ? 'без из�?еЅеЅи�?' : `${calCount} �?таІ�?.`}</b></div>
          <div class="ml-row"><span>�?б�?�?еЅие · за�?иуе�?</span><b>${train.total}</b></div>
          <div class="ml-row"><span>Ўте�?Ѕяя Ѕа�?та�?а</span><b>${train.avgReward.toFixed(3)}</b></div>
          <div class="ml-row"><span>Ўте�?Ѕяя α</span><b>${train.avgAlpha.toFixed(3)}</b></div>
          <div class="ml-row"><span>�?�?Ѕ�?е�?у�?�?І баЅ�?и�?а</span><b>${banditCtx}</b></div>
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
    body.innerHTML = '<div class="mon-empty">�?а�?т�?з�?а...</div>';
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
      body.innerHTML = `<div class="mon-empty" style="color:var(--overdue)">�?�?иб�?а: ${escapeHtml(e.message)}</div>`;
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
        <div class="mon-stat"><div class="mon-stat-v">${active.length}</div><div class="mon-stat-l">Іуе�?�?</div></div>
        <div class="mon-stat"><div class="mon-stat-v">${open.length}</div><div class="mon-stat-l">�?�?�?т�?�?�?</div></div>
        <div class="mon-stat"><div class="mon-stat-v">${closed.length}</div><div class="mon-stat-l">уе�?�?�?Ѕя</div></div>
        <div class="mon-stat"><div class="mon-stat-v" style="color:var(--overdue)">${overdue.length}</div><div class="mon-stat-l">�?т�?ут�?�?еЅ�?</div></div>
        <div class="mon-stat"><div class="mon-stat-v" style="color:var(--due)">${dueToday.length}</div><div class="mon-stat-l">уе�?�?�?Ѕя ут�?�?</div></div>
        <div class="mon-stat"><div class="mon-stat-v">${logs.length}</div><div class="mon-stat-l">л�?�?�?І</div></div>
      </div>
      <div class="mon-section-title">�?е�?�?и (�?�?�?т�?�?�?е за�?а�?и)</div>
      ${BRANCH_KEYS.map(k => {
        const count = byBranch[k] || 0;
        const b = BRANCHES[k];
        return `<div class="mon-item" style="border-left-color:${b.color}">
          <span class="k">${b.name}:</span> <span class="v">${count}</span>
        </div>`;
      }).join('')}
      ${(byBranch[''] || 0) > 0 ? `<div class="mon-item" style="border-left-color:var(--branch-none)"><span class="k">без Іе�?�?и:</span> <span class="v">${byBranch['']}</span></div>` : ''}
      <div class="mon-section-title">�?б�?�?еЅие</div>
      <div class="mon-item">
        <span class="k">Ўл�?І І ул�?Іате:</span> <span class="v">${meta.length}</span><br>
        <span class="k">CONFIRMED:</span> <span class="v">${meta.filter(m => m.state === 'CONFIRMED' && !m.userCurated).length}</span> · 
        <span class="k">PROVISIONAL:</span> <span class="v">${meta.filter(m => m.state === 'PROVISIONAL' && !m.userCurated).length}</span> · 
        <span class="k">CANDIDATE:</span> <span class="v">${meta.filter(m => m.state === 'CANDIDATE' && !m.userCurated).length}</span> · 
        <span class="k">OVERRIDE:</span> <span class="v" style="color:#6d28d9">${meta.filter(m => m.userCurated).length}</span><br>
        <span class="k">Evidence за�?иуе�?:</span> <span class="v">${evidence.length}</span>
      </div>
      <div class="mon-section-title">Ўиу�?е�?а</div>
      <div class="mon-item">
        <span class="k">�?етуия:</span> <span class="v">${APP_VERSION}</span><br>
        <span class="k">�?�?:</span> <span class="v">${DB.isReady() ? '�?? IndexedDB' : '�?? Ѕе иЅи�?иализит�?ІаЅа'}</span><br>
        <span class="k">�?иа�?Ѕ�?у�?и�?а:</span> <span class="v">${state.diagMode ? 'І�?л' : 'І�?�?л'}</span><br>
        <span class="k">�?те�?я:</span> <span class="v">${new Date().toLocaleString('ru-RU')}</span><br>
        <span class="k">Uptime:</span> <span class="v">${Math.floor(performance.now()/1000)}у</span>
      </div>
    `;
    footer.innerHTML = `
      <button class="monitor-btn primary" id="monExportAll">�? Э�?у�?�?т�? Іуе�?�?</button>
      <button class="monitor-btn" id="monImportAll">�? И�?�?�?т�?</button>
      <button class="monitor-btn danger" id="monReset">�??? Ўбт�?у</button>
      <button class="monitor-btn" id="monRefresh">�??? �?бЅ�?Іи�?ъ</button>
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
      <div class="mon-section-title">�?уе за�?е�?�?и (${active.length})</div>
      ${active.length === 0 ? '<div class="mon-empty">�?�?у�?�?</div>' : active.map(n => {
        const state = DueStateCalculator.of(n, now);
        const stateColor = isOverdue(state) ? 'var(--overdue)' : state === 'DUE_TODAY' ? 'var(--due)' : 'var(--muted)';
        const b = BRANCHES[n.branch] || { name: '?', color: 'var(--branch-none)' };
        return `<div class="mon-item" style="border-left-color:${b.color}">
          <div style="margin-bottom:4px"><strong>${escapeHtml(n.text)}</strong></div>
          <span class="k">id:</span> <span class="v">${escapeHtml(String(n.id).slice(0,8))}₦</span> · 
          <span class="k">Іе�?�?а:</span> <span class="v">${b.name}</span> · 
          <span class="k">src:</span> <span class="v">${n.branchSource || '?'}</span> · 
          <span class="k">conf:</span> <span class="v">${(n.branchConfidence || 0).toFixed(2)}</span><br>
          ${n.dueAt ? `<span class="k">ут�?�?:</span> <span class="v" style="color:${stateColor}">${formatDue(n.dueAt)} [${state}]</span> · ` : ''}
          <span class="k">у�?з�?:</span> <span class="v">${new Date(n.createdAt).toLocaleString('ru-RU')}</span>
          ${n.completedAt ? ` · <span class="v" style="color:#047857">�?? ${new Date(n.completedAt).toLocaleTimeString('ru-RU')}</span>` : ''}
          ${n.correctionCount ? ` · <span class="k">corr:</span> <span class="v">${n.correctionCount}</span>` : ''}
        </div>`;
      }).join('')}
    `;
    footer.innerHTML = `
      <button class="monitor-btn primary" id="monExportNotes">�? Э�?у�?�?т�? за�?е�?�?�?</button>
      <button class="monitor-btn" id="monRefresh">�??? �?бЅ�?Іи�?ъ</button>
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
            ${isOverride ? `<button class="mon-forget-btn" data-forget-stem="${escapeHtml(m.stem)}" title="�?аб�?�?ъ">�??</button>` : ''}
            <br>
            <span class="k">за�?е�?�?�?:</span> <span class="v">${m.distinctNotes}</span> · 
            <span class="k">evidence:</span> <span class="v">{${details}}</span>
          </div>`;
        }).join('')}
      `;
    };

    body.innerHTML = `
      <div class="mon-stat-grid">
        <div class="mon-stat"><div class="mon-stat-v">${meta.length}</div><div class="mon-stat-l">ул�?І</div></div>
        <div class="mon-stat"><div class="mon-stat-v">${evidence.length}</div><div class="mon-stat-l">evidence</div></div>
        <div class="mon-stat"><div class="mon-stat-v" style="color:#059669">${confirmed.length}</div><div class="mon-stat-l">CONFIRMED</div></div>
        <div class="mon-stat"><div class="mon-stat-v" style="color:#b45309">${provisional.length}</div><div class="mon-stat-l">PROVISIONAL</div></div>
        <div class="mon-stat"><div class="mon-stat-v" style="color:var(--muted)">${candidate.length}</div><div class="mon-stat-l">CANDIDATE</div></div>
        <div class="mon-stat"><div class="mon-stat-v" style="color:var(--accent)">${confirmed.length + provisional.length}</div><div class="mon-stat-l">И�?�?�?�? �?б�?�?еЅ�?</div></div>
      </div>
      <div class="mon-filter">
        ${filterStates.map(f => `<button class="mon-filter-btn ${currentFilter === f ? 'active' : ''}" data-learning-filter="${f}">${f}${f !== 'ALL' ? ` (${meta.filter(m => m.state === f).length})` : ''}</button>`).join('')}
      </div>
      ${currentFilter === 'ALL'
        ? `${renderGroup('ЇІЅ�?е �?таІ�?и (override)', overrides, 'user')}${renderGroup('CONFIRMED', confirmed, 'confirmed')}${renderGroup('PROVISIONAL', provisional, 'provisional')}${renderGroup('CANDIDATE', candidate, 'candidate')}`
        : sortedFiltered.length === 0 ? '<div class="mon-empty">�?е�? за�?иуе�? ь�?�?�?�? у�?а�?�?уа</div>'
          : sortedFiltered.map(m => {
            const evForStem = evidence.filter(e => e.stem === m.stem);
            const details = evForStem.map(e => `${e.branch}:${e.evidence}`).join(', ');
            const tagClass = m.state === 'CONFIRMED' ? 'confirmed' : m.state === 'PROVISIONAL' ? 'provisional' : 'candidate';
            return `<div class="mon-item">
              <span class="tag ${tagClass}">${m.state}</span>
              <strong>${escapeHtml(m.stem)}</strong>
              ${m.userCurated ? '<span class="tag" style="background:rgba(139,92,246,0.15);color:#6d28d9">user</span>' : ''}
              <br>
              <span class="k">за�?е�?�?�?:</span> <span class="v">${m.distinctNotes}</span> · 
              <span class="k">evidence:</span> <span class="v">{${details}}</span>
            </div>`;
          }).join('')}
      ${meta.length === 0 ? '<div class="mon-empty">Ўл�?Іатъ �?�?у�?. Ўл�?Іа �?�?яІляы�?уя �?�?уле �?�?тте�?�?и�? Іе�?�?�? (long-press �?? у�?еЅи�?ъ Іе�?�?�?).</div>' : ''}
    `;
    footer.innerHTML = `
      <button class="monitor-btn primary" id="monExportLearning">�? Э�?у�?�?т�? �?б�?�?еЅия</button>
      <button class="monitor-btn" id="monExportLearningJSONL">�? Э�?у�?�?т�? JSONL</button>
      <button class="monitor-btn danger" id="monClearLearning">�??? �?�?иу�?и�?ъ �?б�?�?еЅие</button>
      <button class="monitor-btn" id="monRefresh">�??? �?бЅ�?Іи�?ъ</button>
    `;

    document.querySelectorAll('[data-learning-filter]').forEach(btn => {
      btn.onclick = () => setFilter(btn.dataset.learningFilter);
    });
    // M3-LEARN: �?Ѕ�?�?�?а «�?аб�?�?ъ» �?ля override
    document.querySelectorAll('[data-forget-stem]').forEach(btn => {
      btn.onclick = async () => {
        const stem = btn.dataset.forgetStem;
        try {
          const evidence = await DB.getAllEvidence();
          for (const e of evidence.filter(x => x.stem === stem)) {
            await DB.deleteEvidence([e.stem, e.branch]);
          }
          await DB.deleteMeta(stem);
          toast(`Override заб�?�?: ${stem}`);
          renderTab();
        } catch (err) {
          Audit.error('db', err, { action: 'forgetOverride' });
          toast('�?�?иб�?а: ' + err.message);
        }
      };
    });
    document.getElementById('monExportLearning').onclick = () => exportLearning();
    document.getElementById('monExportLearningJSONL').onclick = () => exportLearningJSONL();
    document.getElementById('monClearLearning').onclick = async () => {
      if (!confirm('Ј�?али�?ъ Іуе �?аЅЅ�?е �?б�?�?еЅия (evidence + meta)? �?а�?е�?�?и �?у�?аЅ�?�?уя.')) return;
      try {
        for (const e of evidence) await DB.deleteEvidence([e.stem, e.branch]);
        for (const m of meta) await DB.deleteMeta(m.stem);
        toast('�?б�?�?еЅие �?�?и�?еЅ�?');
        renderTab();
      } catch (err) { Audit.error('db', err, { action: 'clearLearning' }); toast('�?�?иб�?а: ' + err.message); }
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
      <input type="text" class="mon-search" id="logSearch" placeholder="�?�?иу�? �?�? �?е�?у�?�?, Іе�?�?е, id..." value="${escapeHtml(logSearch)}">
      <div class="mon-filter">
        ${types.map(t => `<button class="mon-filter-btn ${logFilter === t ? 'active' : ''}" data-type="${t}">${t}${t !== 'ALL' ? ` (${sorted.filter(l => l.type === t).length})` : ''}</button>`).join('')}
      </div>
      <div class="mon-section-title">Ў�?б�?�?ия (${filtered.length}${filtered.length !== sorted.length ? ` из ${sorted.length}` : ''})</div>
      ${filtered.length === 0 ? '<div class="mon-empty">�?е�? за�?иуе�?</div>' : filtered.slice(0, 200).map(l => {
        const tagClass = typeTagClass(l.type);
        const time = new Date(l.ts).toLocaleString('ru-RU');
        let details = '';
        if (l.type === 'CREATE') details = `<span class="k">�?е�?у�?:</span> <span class="v">${escapeHtml(l.text || '?')}</span> · <span class="k">Іе�?�?а:</span> <span class="v">${l.branch || '?'}</span>`;
        else if (l.type === 'CORRECT') details = `<span class="k">${l.from} �?? ${l.to}</span>`;
        else details = `<span class="k">noteId:</span> <span class="v">${escapeHtml(String(l.noteId || '').slice(0,8))}</span>`;
        return `<div class="mon-item">
          <span class="tag ${tagClass}">${l.type}</span>
          <span class="k">${time}</span><br>
          ${details}
        </div>`;
      }).join('')}
      ${filtered.length > 200 ? `<div class="mon-empty">�?�?�?азаЅ�? �?етІ�?е 200 из ${filtered.length}</div>` : ''}
    `;
    footer.innerHTML = `
      <button class="monitor-btn primary" id="monExportLogs">�? Э�?у�?�?т�? л�?�?�?І</button>
      <button class="monitor-btn primary" id="monDownloadAudit">�? Ў�?а�?а�?ъ а�?�?и�?</button>
      <button class="monitor-btn" id="monCopyAudit">�??? �?�?�?ит�?Іа�?ъ</button>
      <button class="monitor-btn danger" id="monClearLogs">�??? �?�?иу�?и�?ъ л�?�?и</button>
      <button class="monitor-btn" id="monRefresh">�??? �?бЅ�?Іи�?ъ</button>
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
        toast(`�?�?�?и�?: ${data.counts.events} у�?б�?�?и�?${data.pending ? ` (+${data.pending} І �?�?ете�?и)` : ''}`);
      } catch (e) {
        Audit.error('export', e, { action: 'exportAudit' });
        Audit.log({ type: 'EXPORT_AUDIT', source: 'export', result: 'error', details: { message: (e && (e.message || e.name)) || String(e) } });
        toast('�?�?иб�?а І�?�?т�?з�?и а�?�?и�?а');
      }
    };
    document.getElementById('monCopyAudit').onclick = async () => {
      let json = '';
      try { json = await Audit.copy(); }
      catch (e) {
        Audit.error('export', e, { action: 'copyAudit' });
        toast('�?�?иб�?а а�?�?и�?а');
        return;
      }
      if (navigator.clipboard && typeof navigator.clipboard.writeText === 'function') {
        try {
          await navigator.clipboard.writeText(json);
          Audit.log({ type: 'EXPORT_AUDIT', source: 'export', result: 'ok', details: { method: 'clipboard' } });
          toast('�?�?�?и�? у�?�?�?ит�?ІаЅ');
          return;
        } catch (e) {
          console.error('[audit] clipboard failed:', e);
          Audit.error('export', e, { action: 'copyAuditClipboard' });
        }
      }
      if (typeof navigator.share === 'function') {
        try {
          await navigator.share({ title: '�?иІ�?�? бл�?�?Ѕ�?�? �? а�?�?и�?', text: json });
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
      if (!confirm('Ј�?али�?ъ Іуе л�?�?и? Э�?�? �?е�?у�?Іие Ѕе�?бта�?и�?�?.')) return;
      try {
        await DB.clearLogs();
        toast('�?�?�?и �?�?и�?еЅ�?');
        renderTab();
      } catch (err) { Audit.error('db', err, { action: 'clearLogs' }); toast('�?�?иб�?а: ' + err.message); }
    };
    document.getElementById('monRefresh').onclick = () => renderTab();
  }

  const renderBackups = async (body, footer) => {
    const backups = await DB.listBackups();

    body.innerHTML = `
      <div class="mon-section-title">РезетІЅ�?е �?�?�?ии (${backups.length})</div>
      ${backups.length === 0 ? '<div class="mon-empty">�?е�? тезетІЅ�?�? �?�?�?и�?</div>' : backups.map(b => {
        const date = new Date(b.exportedAt).toLocaleString('ru-RU');
        const noteCount = (b.notes || []).length;
        return `<div class="mon-backup-item">
          <div class="mon-backup-meta">
            <span class="k">�?а�?а:</span> <span class="v">${escapeHtml(date)}</span> ·
            <span class="k">�?ти�?иЅа:</span> <span class="v">${escapeHtml(b.reason || 'manual')}</span> ·
            <span class="k">�?а�?е�?�?�?:</span> <span class="v">${noteCount}</span>
          </div>
          <div class="mon-backup-actions">
            <button class="monitor-btn primary" data-restore-id="${escapeHtml(String(b.id))}">�?�?уу�?аЅ�?Іи�?ъ</button>
            <button class="monitor-btn danger" data-delete-id="${escapeHtml(String(b.id))}">Ј�?али�?ъ</button>
          </div>
        </div>`;
      }).join('')}
    `;

    footer.innerHTML = `
      <button class="monitor-btn primary" id="monCreateBackup">�??� Ў�?з�?а�?ъ �?�?�?иы</button>
      <button class="monitor-btn danger" id="monReplaceAll">�?� �?а�?еЅи�?ъ Іу�?</button>
      <button class="monitor-btn danger" id="monResetAll">�??? Ўбт�?уи�?ъ Іу�?</button>
      <button class="monitor-btn" id="monRefresh">�??? �?бЅ�?Іи�?ъ</button>
    `;

    document.getElementById('monCreateBackup').onclick = async () => {
      try {
        const backupId = await DB.createBackup('manual');
        Audit.log({ type: 'BACKUP', source: 'ui', result: 'ok', backupId, reason: 'manual' });
        toast('РезетІЅая �?�?�?ия у�?з�?аЅа');
        renderTab();
      } catch (err) { Audit.error('db', err, { action: 'createBackup' }); toast('�?�?иб�?а: ' + err.message); }
    };

    document.getElementById('monReplaceAll').onclick = async () => {
      if (!confirm('�?�? �?ІетеЅ�?? �?уе �?е�?�?�?ие �?аЅЅ�?е б�?�?�?�? за�?еЅеЅ�?. РезетІЅая �?�?�?ия б�?�?е�? у�?з�?аЅа аІ�?�?�?а�?и�?еу�?и.')) return;
      if (!confirm('Э�?�? �?е�?у�?Іие Ѕе�?бта�?и�?�?. �?т�?�?�?лжи�?ъ?')) return;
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
            toast('�?�?иб�?а тазб�?та �?а�?ла: ' + (err.message || String(err)));
            return;
          }
          // �?али�?а�?ия у �?�?�?�?�?ъы import-�?�?�?�?ля
          const { validateImport, validateExport } = await import('./js/import.js');
          let importContent, importCounts;
          const manifestValidation = validateExport(data);
          if (manifestValidation.errors.length > 0) {
            const val = validateImport(data);
            if (val.errors.length > 0) {
              toast('И�?�?�?т�? �?�?�?л�?Ѕ�?Ѕ: ' + val.errors[0]);
              return;
            }
            importContent = val.content;
            importCounts = val.counts;
          } else {
            importContent = manifestValidation.content;
            importCounts = manifestValidation.counts;
          }
          if (!importContent) {
            toast('�?е�? �?аЅЅ�?�? �?ля и�?�?�?т�?а');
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
            toast('�?аЅЅ�?е за�?еЅеЅ�?');
          } catch (err) {
            Audit.error('db', err, { action: 'replaceAllApply' });
            toast('�?�?иб�?а за�?еЅ�?: ' + err.message);
          }
        };
        input.click();
      } catch (err) { Audit.error('db', err, { action: 'replaceAllBackup' }); toast('�?�?иб�?а: ' + err.message); }
    };

    document.getElementById('monResetAll').onclick = async () => {
      if (!confirm('Ўбт�?уи�?ъ Іуе �?аЅЅ�?е �? Ѕа�?алъЅ�?�?�? у�?у�?�?яЅиы? �?уе за�?е�?�?и, �?б�?�?еЅие и л�?�?и б�?�?�?�? �?�?алеЅ�?.')) return;
      const confirmWord = prompt('�?Іе�?и�?е ул�?І�? "Ў�?Р�?Ў" �?ля �?�?�?�?Іетж�?еЅия:');
      if (confirmWord !== 'Ў�?Р�?Ў') {
        toast('Ўбт�?у �?�?�?еЅ�?Ѕ');
        return;
      }
      try {
        const backupId = await DB.createBackup('reset');
        await DB.clearAll();
        state.notes = [];
        const seeds = ['�?�?зІ�?Ѕи�?ъ �?а�?е �?�? 20', '�?�?�?и�?ъ �?�?л�?�?�?', '�?�?�?и�?а�?ъ �?�?�?�?�? заІ�?та І 11', 'за�?иуа�?ъуя �? з�?б�? І �?я�?Ѕи�?�?', '�?�?�?�?а�?а�? �?иЅ�?'];
        for (const text of seeds) {
          try { await addNote(text); }
          catch (e) { console.error('seed note error:', e); Audit.error('note', e, { action: 'resetSeed' }); }
        }
        Audit.log({ ts: Date.now(), type: 'RESET', source: 'ui', result: 'ok', backupId });
        toast('Ўбт�?у І�?�?�?лЅеЅ');
        renderTab();
      } catch (err) {
        Audit.error('db', err, { action: 'resetToDefault' });
        toast('�?�?иб�?а убт�?уа: ' + err.message);
      }
    };

    // �?�?уу�?аЅ�?ІлеЅие бь�?а�?а
    body.querySelectorAll('[data-restore-id]').forEach(btn => {
      btn.onclick = async () => {
        const id = Number(btn.dataset.restoreId);
        if (!confirm('�?�?уу�?аЅ�?Іи�?ъ �?аЅЅ�?е из ь�?�?�? тезетІЅ�?�? �?�?�?ии? �?е�?�?�?ие �?аЅЅ�?е б�?�?�?�? за�?еЅеЅ�?.')) return;
        if (!confirm('Э�?�? �?е�?у�?Іие Ѕе�?бта�?и�?�?. �?т�?�?�?лжи�?ъ?')) return;
        try {
          await DB.restoreBackup(id);
          Audit.log({ ts: Date.now(), type: 'RESTORE_BACKUP', source: 'ui', result: 'ok', backupId: id });
          await loadNotes();
          await render();
          toast('�?ь�?а�? І�?уу�?аЅ�?ІлеЅ');
          renderTab();
        } catch (err) { Audit.error('db', err, { action: 'restoreBackup' }); toast('�?�?иб�?а: ' + err.message); }
      };
    });

    // Ј�?алеЅие бь�?а�?а
    body.querySelectorAll('[data-delete-id]').forEach(btn => {
      btn.onclick = async () => {
        const id = Number(btn.dataset.deleteId);
        if (!confirm('Ј�?али�?ъ ь�?�? тезетІЅ�?ы �?�?�?иы?')) return;
        try {
          await DB.deleteBackup(id);
          Audit.log({ ts: Date.now(), type: 'DELETE_BACKUP', source: 'ui', result: 'ok', backupId: id });
          toast('�?ь�?а�? �?�?ал�?Ѕ');
          renderTab();
        } catch (err) { Audit.error('db', err, { action: 'deleteBackup' }); toast('�?�?иб�?а: ' + err.message); }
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
      wrap.innerHTML = '<div class="mon-section-title">�?�?�?и�? JSON �? І�?�?ели�?е и у�?�?�?ит�?�?�?е</div><textarea class="audit-json" id="auditJsonText" readonly></textarea>';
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
      toast('�?�?лЅ�?�? ь�?у�?�?т�? у�?�?таЅ�?Ѕ');
    } catch (e) { Audit.error('export', e, { action: 'exportAll' }); toast('�?�?иб�?а: ' + e.message); }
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
        toast('�?�?иб�?а и�?�?�?т�?а: ' + safeError(err));
        return;
      }

      // �?али�?а�?ия �?аЅи�?еу�?а (�?�?т�?а�? 4)
      let importContent;
      let importCounts;
      const manifestValidation = validateExport(data);
      if (manifestValidation.errors.length > 0) {
        // �?ули �?аЅи�?еу�? Ѕе �?т�?�?�?л �? �?т�?б�?е�? у�?ат�?�? validateImport
        const val = validateImport(data);
        if (val.errors.length > 0) {
          Audit.log({ type: 'IMPORT', source: 'ui', result: 'error', mode: 'merge', details: { message: val.errors[0], errors: val.errors.slice(0, 10) } });
          toast('И�?�?�?т�? �?�?�?л�?Ѕ�?Ѕ: ' + val.errors[0]);
          return;
        }
        importContent = val.content;
        importCounts = val.counts;
        // checksum �?ля ле�?ауи-�?а�?л�?І Ѕе �?т�?Іетяе�?
      } else {
        importContent = manifestValidation.content;
        importCounts = manifestValidation.counts;

        // �?т�?Іет�?а checksum
        const exportId = data.exportId;
        if (data.checksum !== undefined && manifestValidation.warnings.some(w => w.includes('checksum') && w.includes('Ѕе у�?І�?а�?ае�?'))) {
          if (!confirm('�?те�?�?�?теж�?еЅие: checksum �?а�?ла Ѕе у�?І�?а�?ае�?. �?аЅЅ�?е �?�?�?ли б�?�?ъ �?�?Ітеж�?еЅ�?.\n\nИ�?�?�?т�?ит�?Іа�?ъ без �?т�?Іет�?и (�?�?лъ�?�? �?бще�?иЅи�?ъ)?')) return;
        }
        if (data.checksum === undefined && manifestValidation.warnings.some(w => w.includes('checksum') && w.includes('�?�?у�?�?у�?І�?е�?'))) {
          if (!confirm('Фа�?л Ѕе у�?�?етжи�? checksum (�?ел�?у�?Ѕ�?у�?ъ Ѕе �?�?�?�?Іетж�?еЅа).\n\n�?т�?�?�?лжи�?ъ и�?�?�?т�??')) return;
        }
      }

      // �?бще�?иЅяе�? warnings из �?б�?и�? Іали�?а�?�?т�?І
      let allWarnings = manifestValidation.errors.length === 0 ? manifestValidation.warnings : [];
      if (manifestValidation.errors.length > 0) {
        const val = validateImport(data);
        allWarnings = val.warnings;
      }
      if (allWarnings.length > 0) {
        if (!confirm('�?те�?�?�?теж�?еЅия и�?�?�?т�?а:\n' + allWarnings.join('\n') + '\n\n�?т�?�?�?лжи�?ъ?')) return;
      }

      // �?�?�?иуляе�? fileHash �?ля IMPORT у�?б�?�?ия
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
        const summary = `ЎлияЅие без �?�?алеЅия:\n`
          + `за�?е�?�?и: +${plan.stats.notesAdded}, �?бЅ�?Іи�?уя ${plan.stats.notesUpdated}\n`
          + `evidence: +${plan.stats.evidenceAdded}, �?бЅ�?Іи�?уя ${plan.stats.evidenceUpdated}\n`
          + `meta �?етеу�?и�?аЅ�?: ${plan.stats.metaRecomputed}\n`
          + `л�?�?�?І: +${plan.stats.logsAdded}\n\n�?т�?�?�?лжи�?ъ?`;
        if (!confirm(summary)) return;
      } catch (err) {
        toast('�?�?иб�?а и�?�?�?т�?а: ' + safeError(err));
        logImportError(err);
        return;
      }

      plan.logs.push(Audit.event({ ts: Date.now(), type: 'IMPORT', mode: 'merge', source: 'ui', result: 'ok', counts: plan.stats, fileHash, exportId: data.exportId || undefined }));
      try {
        await DB.mergeAll(plan);
      } catch (err) {
        toast('�?�?иб�?а и�?�?�?т�?а: ' + safeError(err));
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
        toast('И�?�?�?т�? �?ти�?еЅ�?Ѕ, Ѕ�? ь�?таЅ Ѕе �?бЅ�?Іилуя');
        return;
      }
      toast('И�?�?�?т�? заІет�?�?Ѕ');
    };
    input.click();
  }

  const resetToDefault = async () => {
    if (!confirm('Ўбт�?уи�?ъ Іуе �?аЅЅ�?е �? Ѕа�?алъЅ�?�?�? у�?у�?�?яЅиы? �?уе за�?е�?�?и, �?б�?�?еЅие и л�?�?и б�?�?�?�? �?�?алеЅ�?.')) return;
    const confirmWord = prompt('�?Іе�?и�?е ул�?І�? "Ў�?Р�?Ў" �?ля �?�?�?�?Іетж�?еЅия:');
    if (confirmWord !== 'Ў�?Р�?Ў') {
      toast('Ўбт�?у �?�?�?еЅ�?Ѕ');
      return;
    }
    try {
      const backupId = await DB.createBackup('reset');
      await DB.clearAll();
      state.notes = [];
      
      // �?а�?т�?жае�? seed-за�?е�?�?и
      const seeds = ['�?�?зІ�?Ѕи�?ъ �?а�?е �?�? 20', '�?�?�?и�?ъ �?�?л�?�?�?', '�?�?�?и�?а�?ъ �?�?�?�?�? заІ�?та І 11', 'за�?иуа�?ъуя �? з�?б�? І �?я�?Ѕи�?�?', '�?�?�?�?а�?а�? �?иЅ�?'];
      for (const text of seeds) {
        try { await addNote(text); }
        catch (e) { console.error('seed note error:', e); Audit.error('note', e, { action: 'resetSeed' }); }
      }
      
      Audit.log({ ts: Date.now(), type: 'RESET', source: 'ui', result: 'ok', backupId });
      toast('Ўбт�?у І�?�?�?лЅеЅ');
      renderTab();
    } catch (err) {
      Audit.error('db', err, { action: 'resetToDefault' });
      toast('�?�?иб�?а убт�?уа: ' + err.message);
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
      toast(`Э�?у�?�?т�?ит�?ІаЅ�? ${data.counts.notes} за�?е�?�?�?`);
    } catch (e) { Audit.error('export', e, { action: 'exportNotes' }); toast('�?�?иб�?а: ' + e.message); }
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
      toast('�?б�?�?еЅие ь�?у�?�?т�?ит�?ІаЅ�?');
    } catch (e) { Audit.error('export', e, { action: 'exportLearning' }); toast('�?�?иб�?а: ' + e.message); }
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
      toast(`JSONL ь�?у�?�?т�?ит�?ІаЅ: ${evidence.length} у�?т�?�?`);
    } catch (e) { Audit.error('export', e, { action: 'exportLearningJSONL' }); toast('�?�?иб�?а: ' + e.message); }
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
      toast(`Э�?у�?�?т�?ит�?ІаЅ�? ${data.counts.logs} за�?иуе�?`);
    } catch (e) { Audit.error('export', e, { action: 'exportLogs' }); toast('�?�?иб�?а: ' + e.message); }
  }

  async function renderSettings(body, footer) {
    Audit.log({ type: 'UI', details: { action: 'settingsOpen' } });

    body.innerHTML = `
      <div class="mon-section-title">�?ау�?т�?�?�?и</div>
            <div class="mon-item">
              <span class="k">�?етуия �?тил�?жеЅия:</span> <span class="v" id="appVersion" style="cursor:pointer" onclick="window.handleVersionTap()">${APP_VERSION}</span>
            </div>
            <div class="setting-row">
              <label for="moodBiasSlider" class="setting-label">�?ата�?�?ет лиу�?а</label>
              <input
                id="moodBiasSlider"
                type="range"
                min="-1" max="1" step="0.1"
                value="0"
                aria-label="�?ата�?�?ет лиу�?а"
              >
              <span id="moodBiasLabel" class="setting-value">�?І�?�?</span>
            </div>
          `;

    const diagLabel = state.diagMode ? 'І�?�?лы�?и�?ъ' : 'І�?лы�?и�?ъ';
    footer.innerHTML = `
      <button class="monitor-btn ${state.diagMode ? 'danger' : 'primary'}" id="monToggleDiagnostics">�?�? �?иа�?Ѕ�?у�?и�?а · ${diagLabel}</button>
      <button class="monitor-btn" id="monToggleDarkTheme">�?�? �?�?�?Ѕая �?е�?а</button>
      <button class="monitor-btn" id="monRefresh">�??? �?бЅ�?Іи�?ъ</button>
    `;

    document.getElementById('monToggleDiagnostics').onclick = () => {
      state.diagMode = !state.diagMode;
      document.body.classList.toggle('diag-on', state.diagMode);
      state.diagTapCount = 0;
      toast(`�?иа�?Ѕ�?у�?и�?а ${state.diagMode ? 'І�?лы�?еЅа' : 'І�?�?лы�?еЅа'}`);
      if (state.diagMode) {
        document.getElementById('footer').textContent = `�?иІ�?�? бл�?�?Ѕ�?�? · v0.4 · �?иа�?Ѕ�?у�?и�?а: І�?л`;
      } else {
        document.getElementById('footer').textContent = `�?иІ�?�? бл�?�?Ѕ�?�? · v0.4`;
      }
      render();
      renderTab();
    };

    document.getElementById('monToggleDarkTheme').onclick = () => {
      const isDarkNow = document.documentElement.getAttribute('data-force-dark') === 'true';
      if (isDarkNow) {
        document.documentElement.removeAttribute('data-force-dark');
        toast('�?�?�?Ѕая �?е�?а: �?�? уиу�?е�?е');
      } else {
        document.documentElement.setAttribute('data-force-dark', 'true');
        toast('�?�?�?Ѕая �?е�?а: І�?лы�?еЅа');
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

document.getElementById('monitorBtn').addEventListener('click', () => Monitor.open());
document.getElementById('monitorClose').addEventListener('click', () => Monitor.close());
document.getElementById('monitorBackdrop').addEventListener('click', (e) => {
  if (e.target.id === 'monitorBackdrop') Monitor.close();
});
document.querySelectorAll('.monitor-tab').forEach(tab => {
  tab.addEventListener('click', () => {
    Monitor.setTab(tab.dataset.tab);
  });
});

// �?��?� Ў�?еЅа �?Ѕя: �?�?лЅ�?�?ъ и І�?зІта�? І �?тил�?жеЅие �?��?��?��?��?��?��?��?��?��?��?��?��?��?��?��?��?��?��?��?��?��?��?��?��?��?��?��?��?��?�
let lastDay = startOfDay(Date.now());
let midnightTimer = null;

async function onDayRollover(showToast = false) {
  const today = startOfDay(Date.now());
  if (today === lastDay) return false;
  lastDay = today;
  await render();
  if (showToast) toast('�?�?І�?�? лиу�?');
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
scheduleMidnight();

const intervalId = setInterval(async () => {
  try {
    const rolled = await onDayRollover(false);
    if (!rolled) await render();
  } catch (e) { console.error('render tick:', e); Audit.error('render', e, { action: 'renderTick' }); }
}, 60000);

async function onResume() {
  try {
    await onDayRollover(false);
    await render();
    scheduleMidnight();
  } catch (e) { console.error('resume:', e); Audit.error('window', e, { action: 'resume' }); }
}

document.addEventListener('visibilitychange', () => {
  if (document.hidden) {
    Audit.log({ type: 'APP_HIDDEN', source: 'system', result: 'ok' });
  } else {
    Audit.log({ type: 'APP_RESUME', source: 'system', result: 'ok', details: { via: 'visibilitychange' } });
    onResume();
  }
});
window.addEventListener('pageshow', e => {
  Audit.log({ type: 'APP_RESUME', source: 'system', result: 'ok', details: { via: 'pageshow', persisted: !!(e && e.persisted) } });
  if (e.persisted) onResume();
});
window.addEventListener('focus', onResume);

// �?лаІиа�?�?та: �?ете�?лы�?еЅие лиу�?�?І
document.addEventListener('keydown', e => {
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

// �?�?л�?у�?а лиу�?�?І: жеу�?�? и �?ли�?и
{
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

  // �?�?�?�?и �? �?еле�?ит�?ІаЅие
  document.getElementById('sheetDots').addEventListener('click', e => {
    const btn = e.target.closest('[data-sheet]');
    if (!btn) return;
    if (Date.now() < suppressSheetClick) return;
    switchSheetTo(btn.dataset.sheet === 'main' ? null : btn.dataset.sheet);
  });

  // Ў�?тел�?и
  document.getElementById('sheetPrev').addEventListener('click', () => switchSheetBy(-1));
  document.getElementById('sheetNext').addEventListener('click', () => switchSheetBy(1));
}

// �?л�?балъЅ�?�? �?ете�?Іа�?: runtime-�?�?иб�?и и Ѕе�?бтаб�?�?аЅЅ�?е �?т�?�?иу�?.
window.addEventListener('error', e => {
  const err = e && (e.error || e.message);
  Audit.error('window', err, { action: 'windowError', file: e && e.filename, line: e && e.lineno, column: e && e.colno });
});
window.addEventListener('unhandledrejection', e => {
  Audit.error('promise', e && e.reason, { action: 'unhandledrejection' });
});

window.addEventListener('beforeunload', () => {
  clearInterval(intervalId);
  clearTimeout(midnightTimer);
});

(async () => {
  try {
    console.log('[INIT] Starting initialization...');
    await DB.init();
        console.log('[INIT] DB initialized');
        applyPlatformClass();
                const insets = safeAreaInsets();
                document.documentElement.style.setProperty('--safe-area-top', insets.top + 'px');

                // DL-007: е�?иЅу�?ІеЅЅая �?�?�?�?а �?ла�?�?�?т�?еЅЅ�?�? listeners (Ѕи�?а�?и�? if(isAPK) ІЅе control.js).
                const control = installControlSystem(
                  {
                    capacitor: window.Capacitor,
                    host: window.__DOM_HOST__ ?? undefined, // EXT-�?�?у�? І�?у�?аІляе�? �?ла�? �?�? и�?�?�?т�?а
                    window,
                    document,
                    safeAreaTop: insets.top,
                    safeAreaBottom: insets.bottom,
                  },
                  {
                    onBack: () => {
                      // APK: hardware back �?? за�?т�?�?ъ �?�?Ѕи�?�?т / �?а�?у�?л�? / І�?�?�?и
                      if (state.diagMode) { state.diagMode = false; render(); return; }
                      if (state.capsuleUi.open) {
                        state.capsuleUi = toggleCapsule(state.capsuleUi, state.activeSheet, Date.now());
                        render(); return;
                      }
                      // �?алъ�?е �? у�?аЅ�?ат�?Ѕ�?е �?�?Іе�?еЅие (history.back или Capacitor exit)
                    },
                    onPause: () => {
                      // APK: у�?�?таЅи�?ъ �?�?, �?�?�? �?�?т�?�?�? �?етеу�?и�?а�?ъ (�?а�?у�?ла, config). �?а�?е�?�?и �?же І IDB.
                      if (state.capsuleUi.open) {
                        saveConfig(window.localStorage, state.mlConfig);
                      }
                    },
                    onResume: () => {
                      render(); // �?етеу�?и�?а�?ъ mood/�?а�?у�?л�? �?�?уле І�?зІта�?а
                    },
                  }
                );
                      state.controlProfile = control.profile;

                      // DL-008: �?лаІиа�?�?тЅ�?�? ул�?�? �? �?�?�?�?лъ installShortcuts (за�?еЅяе�? иЅла�?Ѕ §5.4 DL-007; �?�?бля Esc-�?бтаб�?�?�?и�?�?І Ѕе�?).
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
                            // �?�?�?�?а тау�?итеЅия: �?тил�?жеЅие �?�?же�? І�?у�?аІи�?ъ window.__undo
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
                            toast('Esc �? за�?т�?�?ъ · �??/�?? �? ЅаІи�?а�?ия · N �? Ѕ�?Іая · Ctrl/Cmd+Z �? �?�?�?еЅа · Ctrl/Cmd+M �? �?�?Ѕи�?�?т');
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
      const seeds = ['�?�?зІ�?Ѕи�?ъ �?а�?е �?�? 20', '�?�?�?и�?ъ �?�?л�?�?�?', '�?�?�?и�?а�?ъ �?�?�?�?�? заІ�?та І 11', 'за�?иуа�?ъуя �? з�?б�? І �?я�?Ѕи�?�?', '�?�?�?�?а�?а�? �?иЅ�?'];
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
    // Capacitor native init (Ѕе бл�?�?ит�?е�?, �?и�?�? �?а�?ае�? еули Ѕе Ѕа�?иІЅ�?е �?�?Ѕ�?)
    try {
      const { initCapacitor, shareNote, isNative, hapticLight, hapticSuccess, scheduleOverdueCheck } = await import('./js/capacitor.js');
      window.__shareNote = shareNote;
      window.__hapticLight = hapticLight;
      window.__hapticSuccess = hapticSuccess;
      window.__isNative = isNative;
      window.__scheduleOverdueCheck = scheduleOverdueCheck;
      await initCapacitor();
      scheduleOverdueCheck(state.notes);
    } catch (_) { /* ignore �? Ѕе Capacitor */ }
  } catch (e) {
    console.error('[INIT] Initialization error:', e);
    Audit.error('db', e, { action: 'appInit' });
    const list = document.getElementById('list');
    if (list) {
      list.innerHTML = `<div class="empty" style="color:var(--overdue)">
        <div class="greeting">�?�?иб�?а иЅи�?иализа�?ии</div>
        ${escapeHtml(e.message)}<br><br>
        <strong>Ре�?еЅие:</strong> �?�?�?т�?�?�?е �?а�?л �?етез л�?�?алъЅ�?�? уетІет:<br>
        <code style="font-size:11px; background:rgba(0,0,0,0.05); padding:4px 8px; border-radius:4px; display:inline-block; margin-top:8px;">
          python -m http.server 8080
        </code><br>
        за�?е�? <code style="font-size:11px;">http://localhost:8080</code>
      </div>`;
    }
  }
})();

// DL-006: ь�?у�?�?т�?/�?�?иу�?�?а ж�?тЅала �?б�?�?еЅия (�?�?Ѕу�?лъ бта�?зета).
window.__exportTraining = () => exportTrainingLog(window.localStorage);
window.__clearTraining = () => { clearTrainingLog(window.localStorage); };

// Ре�?иу�?та�?ия service worker: app shell І �?ь�?е, �?�?ла�?Ѕ-�?етеза�?�?у�?.
// �?�?уле �?�?те�?елеЅия Audit, �?�?�?б�? Ѕе б�?л�? TDZ.
if ('serviceWorker' in navigator) {
  const register = () => navigator.serviceWorker.register('./sw.js', { updateViaCache: 'none' })
    .catch(err => { try { Audit.error('pwa', err, { action: 'registerSW' }); } catch (_) {} });
  if (document.readyState === 'complete') register();
  else window.addEventListener('load', register, { once: true });
}
