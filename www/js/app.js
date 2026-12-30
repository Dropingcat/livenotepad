import {dayIndex,periodStats,shiftMonth} from './day-index.js';
import {hasInk} from './ink.js';
import {installDrag} from './paper-drag.js';
import {getStatus as getPrefsStatus} from './prefs-store.js';

import { computeSheet, computeSheetDigest, orderSheet, sheetPage, PAGE_SIZE } from './sheet-view.js';
import { PhraseBook } from './phrase-book.js';
import { APP_VERSION, TUNING, BRANCHES, BRANCH_KEYS, saveLabel, BASE_LABELS } from './constants.js';
import { Tokenizer } from './stemmer.js';
import { SeedsClassifier, fallbackGuard } from './classifier.js';
import { refreshReminders, reminderStatus } from './capacitor.js';
import { reviewDraft } from './draft-review.js';
import { loadDraft, draftWriter, DRAFT_KEY } from './draft-store.js';
import { DueParser } from './due-parser.js';
import { DueState, DueStateCalculator, isOverdue } from './due-state.js';
import { branchStatuses } from './branches.js';
import { filterDeletedToday } from './live-sheet.js';
import { addDays, formatDue, nextMidnight, startOfDay } from './time.js';
import { applyTextEdit } from './note-edit.js';
import { GESTURE, isLeftDrag, resolveTouchAction, resolveMouseAction, resolveSheetSwipe, placeMenu } from './gestures.js';
import { isDuplicateAdd } from './dedup.js';
import { createSerialQueue } from './add-queue.js';
import { validateImport, planImport } from './import.js';
import { sanitizeNotes } from './sanitize.js';
import { buildExport, validateExport, computeFileHash } from './export-format.js';
import { promTx, applyMergePlan, readSnapshot, applyDecay } from './idb.js';
import { extractEntities, computeCooccurrence, clusterNotes } from './entities.js';
import { computeSheets, overflowKeys, filterBySheet, resolveActiveSheet, shiftSheet, sheetTitle, countHiddenBySheet, sheetBarCountDot } from './sheets.js';
import { computeCollapseThreshold, partitionNotes } from './sheet-policy.js';
import { computeSalience } from './adaptive-state.js';
import { applyAuditEventTo } from './audit.js';
import { computeMood, cssVarsForMood } from './context-mood.js';
import { applyPlatformClass, hapticLight, shareText, safeAreaInsets } from './platform.js';
import { loadBias, saveBias, biasToLabel, biasToAriaValueText } from './mood-bias.js';
import { loadConfig, saveConfig, getConfigValue } from './ml-config.js';
import { appendSalienceSample, shouldRecalibrate, computeCalibration } from './ml-calibration.js';
import { renderNoteRow } from './render-note-row.js';
import { mountPaper, paperRow } from './paper.js';
import { stickerSnapshot,withStickers,checkedStickers,mountStickers,dateKey,stampOf,noteSlip } from './stickers.js';
import { archiveMonth, historyDays } from './note-history.js';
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
import { buildCalibrationText } from './calibration-report.js';
import { createMotionWatcher, resolveFlipDuration } from './motion.js';
import { computeLatency, bumpPostpone, stallDays } from './stats-count.js';
import { pickPhrase, renderTemplate, pluralRu, timeOfDay, truncateNote } from './guardian-templates.js';
import { recordReaction, loadMemory, saveMemory } from './guardian-memory.js';
import { computeDailyDigest, computeGuardianContext } from './guardian-digest.js';
import { meetNeya, neyaPool, drawNeya } from './guardian-neya.js';
import {profile,scopeCache} from './cloud-profile.js';
import { CLOUD_MODEL, pickRegister, resolveKey, buildPayload, fetchGuardianReply, clearCache } from './guardian-llm.js';
import { GUARDIAN_KEY_B64 } from './guardian-key.js';
import { markerFor } from './priority.js'
import { rankAgenda, compareDue, hasAgendaDue } from './agenda-order.js'

export { APP_VERSION };

export const REPAIRED_MARK_KEY = 'livenotepad.repairSeen';

const WIN1251_REVERSE = new Map();
for (let b = 0x80; b <= 0xFF; b++) {
  const ch = new TextDecoder('windows-1251', { fatal: false }).decode(new Uint8Array([b]));
  if (ch.length === 1 && ch.charCodeAt(0) > 0x7F) WIN1251_REVERSE.set(ch, b);
}

export function repairLegacyMojibake(text) {
  if (typeof text !== 'string') return text;
  const bytes = [];
  for (let i = 0; i < text.length; i++) {
    const code = text.charCodeAt(i);
    if (code >= 0x0410 && code <= 0x042F) {
      bytes.push(code - 0x0410 + 0xC0);
    } else if (code >= 0x0430 && code <= 0x044F) {
      bytes.push(code - 0x0430 + 0xE0);
    } else if (code === 0x0401) {
      bytes.push(0xA8);
    } else if (code === 0x0451) {
      bytes.push(0xB8);
    } else {
      const rev = WIN1251_REVERSE.get(text[i]);
      if (rev !== undefined) {
        bytes.push(rev);
      } else if (code < 0x80) {
        bytes.push(code);
      } else {
        return text;
      }
    }
  }
  try {
    const decoded = new TextDecoder('utf-8', { fatal: true }).decode(new Uint8Array(bytes));
    return decoded === text ? text : decoded;
  } catch (e) {
    return text;
  }
}

let diagTapCount = 0;
let diagTapTimer = null;
let swUpdateTimer = null;

if (typeof window !== 'undefined') { window.handleVersionTap = function handleVersionTap() {
  diagTapCount++;
  clearTimeout(diagTapTimer);
  diagTapTimer = setTimeout(() => { diagTapCount = 0; }, 1500);
  if (diagTapCount >= 7) {
    diagTapCount = 0;
    Monitor.open();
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
    async setInk(note, ink) {
      const tx = db.transaction('notes', 'readwrite');
      const store = tx.objectStore('notes');
      const req = store.get(note.id);
      return new Promise((resolve,reject) => {
        tx.onabort = () => reject(tx.error || new Error('Note changed'));
        tx.oncomplete = () => resolve();
        req.onsuccess = () => {
          const current = req.result;
          if (!current || current.deletedAt != null || current.text !== note.text ||
              JSON.stringify(current.ink) !== JSON.stringify(note.ink)) return tx.abort();
          store.put({...current,ink});
        };
      });
    },
    async getAllEvidence() { if (!db) return []; const tx = db.transaction('word_evidence', 'readonly'); return promTx(tx, tx.objectStore('word_evidence').getAll()); },
    async putEvidence(e) { if (!db) throw new Error('DB not initialized'); const tx = db.transaction('word_evidence', 'readwrite'); return promTx(tx, tx.objectStore('word_evidence').put(e)); },
    async deleteEvidence(key) { if (!db) throw new Error('DB not initialized'); const tx = db.transaction('word_evidence', 'readwrite'); return promTx(tx, tx.objectStore('word_evidence').delete(key)); },
    async getAllMeta() { if (!db) return []; const tx = db.transaction('word_meta', 'readonly'); return promTx(tx, tx.objectStore('word_meta').getAll()); },
    async putMeta(m) { if (!db) throw new Error('DB not initialized'); const tx = db.transaction('word_meta', 'readwrite'); return promTx(tx, tx.objectStore('word_meta').put(m)); },
    async deleteMeta(stem) { if (!db) throw new Error('DB not initialized'); const tx = db.transaction('word_meta', 'readwrite'); return promTx(tx, tx.objectStore('word_meta').delete(stem)); },
    async getAllLogs() { if (!db) throw new Error('DB not initialized'); const tx = db.transaction('training_log', 'readonly'); return promTx(tx, tx.objectStore('training_log').getAll()); },
    async getSnapshot() {
      if (!db) throw new Error('DB not initialized');
      const tx = db.transaction(['notes', 'word_evidence', 'word_meta', 'training_log'], 'readonly');
      const data = await readSnapshot(tx);
      return {...data,stickers:stickerSnapshot(data.notes)};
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
        stickers: snapshot.stickers,
        word_evidence: snapshot.evidence,
        word_meta: snapshot.meta,
        training_log: snapshot.logs
      };
      const tx = db.transaction('backup', 'readwrite');
      const store = tx.objectStore('backup');
      const req = store.add(backup);
      const id = await promTx(tx, req);
      if (reason === 'replace-all') {
        const readTx = db.transaction('backup', 'readonly');
        const readStore = readTx.objectStore('backup');
        const readReq = readStore.get(id);
        const stored = await promTx(readTx, readReq);
        if (!stored || Object.keys(backup).some(key=>JSON.stringify(stored[key])!==JSON.stringify(backup[key]))) {
          throw new Error('Резервная копия не сохранена или не читается: замена отменена');
        }
      }
      return id;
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
      if (!backup) throw new Error('Бэкап не найден');
      const next = backup.stickers===undefined ? undefined : checkedStickers(backup.stickers,backup.notes);
      return withStickers(next,()=>this.replaceAll(backup));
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
      try {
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
      } catch (error) {
        tx.abort();
        throw error;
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

// Аудит действий и ошибокв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђ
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

  // Постановка в fallback с учётом результата push (R-7): сбой виден в консоли
  // ровно один раз, потери считает сама очередь (fallback.lost()).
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

  // Не блокирует UI: при сбое БД событие уходит в fallback-очередь.
  function log(payload) {
    let ev;
    try { ev = event(payload); } catch (e) { console.error('[audit] event build failed:', e); return null; }
    // До инициализации БД это не ошибка: копим в fallback и запишем на APP_START.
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

  // Перенос накопленной очереди в БД (APP_START).
  // Сначала addLog, удаление — только после успеха; сбойные возвращаются в очередь.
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
      // Сбой чтения не маскируем пустым списком (R-1): наружу — ошибка.
      console.error('[audit] buildExport DB:', err);
      throw err;
    }
    // Pending из fallback подмешиваются с дедупликацией по eventId (R-11).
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
  if (typeof window!=='undefined') {
    const id=new PhraseBook(window.localStorage).match(text);
    if(id&&Object.hasOwn(BRANCHES,id)) return {branch:id,source:'USER_OVERRIDE',confidence:1,matched:text};
  }
  const stems = Tokenizer.stems(text);
  if (stems.length === 0) return { branch: '', source: 'NONE', confidence: 0, matched: '' };
  
  // batch-чтение evidence + meta одним вызовом
  const [allEvidence, allMeta] = await Promise.all([DB.getAllEvidence(), DB.getAllMeta()]);
  
  // 1. USER_OVERRIDE — максимальный приоритет
  for (const s of stems) {
    const override = UserOverrideService.findOverride(s, allMeta, allEvidence);
    if (override) return override;
  }
  // Аббревиатуры ищутся по a: префиксу
  const tokens = Tokenizer.tokens(text);
  for (const tok of tokens) {
    const override = UserOverrideService.findOverride(tok.stem, allMeta, allEvidence);
    if (override) return override;
  }
  
  // 2. SEED (биграммы + слова + fuzzy)
  const seedResult = SeedsClassifier.classify(text);
  if (seedResult && seedResult.confidence >= TUNING.SEED_HIGH_CONFIDENCE) return { ...seedResult, source: 'SEED' };
  
  // 3. Learned CONFIRMED
  const learnedHits = [];
  for (const stem of stems) {
    try {
      const r = await WordLearningService.effectiveBranch(stem, allMeta, allEvidence);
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

export { classify };

async function assignBranch(note,id,remember) {
  const before={...note},book=new PhraseBook(localStorage),prior=book.match(note.text);
  const next={...note,branch:id,branchSource:'USER_CORRECTED',correctionCount:(note.correctionCount||0)+1};
  await DB.putNote(next);
  let saved=false;
  try {
    UserOverrideService.correctPhrase(book,note.text,id,remember);
    saved=!!id && remember;
  } catch { toast('Ветка изменена. Правило сохранить не удалось'); }
  await loadNotes();
  await render();
  toast(saved?'Запомнила фразу':'Только эта запись',{duration:6000,actionLabel:'Отменить',onAction:async()=>{
    const actual=state.notes.find(n=>n.id===note.id);
    if(!actual || actual.branch!==id) return;
    await DB.putNote({...actual,branch:before.branch,branchSource:before.branchSource,correctionCount:before.correctionCount});
    const latest=new PhraseBook(localStorage);
    if(saved && latest.match(before.text)===id) {
      if(prior) latest.remember(before.text,prior); else latest.forget(before.text);
    }
    await loadNotes();await render();
  }});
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

// ── Палитры акцента: ручной выбор поверх «настроения листа» ─────────────────
const PALETTE_KEY_APP = 'livenotepad.palette';
const PALETTES = Object.freeze({
  mood: { name: 'Авто · настроение' },
  cool: { name: 'Холодная', h: 205, c: 0.05, l: 0.72 },
  warm: { name: 'Тёплая', h: 35, c: 0.07, l: 0.72 },
  neutral: { name: 'Нейтраль', h: 150, c: 0.02, l: 0.72 },
  vivid: { name: 'Контраст', h: 280, c: 0.10, l: 0.70 },
});
function loadPalette() {
  try {
    const v = typeof localStorage !== 'undefined' ? localStorage.getItem(PALETTE_KEY_APP) : null;
    return v && Object.prototype.hasOwnProperty.call(PALETTES, v) ? v : 'mood';
  } catch (e) { return 'mood'; }
}
function persistPalette(key) {
  try { if (typeof localStorage !== 'undefined') localStorage.setItem(PALETTE_KEY_APP, key); } catch (e) { /* no-op */ }
}
function applyPalette() {
  const p = PALETTES[state.palette];
  if (!p || state.palette === 'mood') return false; // «Авто» — акцент считает render() из настроения листа
  const root = document.documentElement.style;
  root.setProperty('--accent-h', String(p.h));
  root.setProperty('--accent-c', p.c.toFixed(4));
  root.setProperty('--accent-l', p.l.toFixed(4));
  return true;
}

// ── Хранители (нативность): листик / кошка / ворона / собака ────────────────
const GUARDIAN_KEY_APP = 'livenotepad.guardian';
const GUARDIANS = Object.freeze({
  neya: { name: 'Нея', emoji: '🔮', tint: '#CDB5ED' },
  listik: { name: 'Листик', emoji: '🌿', tint: '#A5D6A7' },
  cat: { name: 'Кошка', emoji: '🐱', tint: '#FFCC80' },
  crow: { name: 'Ворона', emoji: '🐦', tint: '#90A4AE' },
  dog: { name: 'Собака', emoji: '🐶', tint: '#BCAAA4' },
});
function loadGuardian() {
  try {
    const v = typeof localStorage !== 'undefined' ? localStorage.getItem(GUARDIAN_KEY_APP) : null;
    if (v === 'off') return 'off';
    return v && Object.prototype.hasOwnProperty.call(GUARDIANS, v) ? v : 'listik';
  } catch (e) { return 'listik'; }
}
function persistGuardian(key) {
  try { if (typeof localStorage !== 'undefined') localStorage.setItem(GUARDIAN_KEY_APP, key); } catch (e) { /* no-op */ }
}

const SALIENCE_STATS_KEY = 'livenotepad.salienceStats';
function loadSalienceStats(storage) {
  try {
    if (typeof storage !== 'undefined' && typeof storage.getItem === 'function') {
      const raw = storage.getItem(SALIENCE_STATS_KEY);
      if (raw) {
        const arr = JSON.parse(raw);
        return Array.isArray(arr) ? arr : [];
      }
    }
  } catch (e) { return []; }
  return [];
}
function persistSalienceStats(stats, storage) {
  try { if (typeof storage !== 'undefined' && typeof storage.setItem === 'function') storage.setItem(SALIENCE_STATS_KEY, JSON.stringify(Array.isArray(stats) ? stats : [])); } catch (e) { /* no-op */ }
}

let lastStallEvalAt = 0;
async function recordStallEvals(now = Date.now()) {
  // Не чаще раза в минуту: render() горячий, а событий за сутки всё равно мало.
  if (Number.isFinite(lastStallEvalAt) && now - lastStallEvalAt < 60000) return;
  lastStallEvalAt = now;
  const dayKey = new Date(now).toISOString().slice(0, 10);
  const notes = Array.isArray(state.notes) ? state.notes : [];
  const seen = new Set(
    readTrainingLog(window.localStorage).map(r => r && r.clientEventId).filter(Boolean)
  );
  let wrote = 0;
  for (const n of notes) {
    if (!n || n.completedAt != null || n.deletedAt != null) continue;
    const clientEventId = `${n.id}:stall_eval:${dayKey}`;
    if (seen.has(clientEventId)) continue;
    const days = stallDays(n.lastUsedAt || n.createdAt, now);
    if (days <= 0) continue;
    appendTrainingRecord(window.localStorage, {
      type: 'priority_metric',
      noteId: n.id,
      event: 'stall_eval',
      payload: { stallDays: days, branch: n.branch || '' },
      clientEventId,
      ts: now,
    });
    seen.add(clientEventId);
    wrote += 1;
    if (wrote >= 200) break; // защита от лавины при массовом импорте
  }
}

const state = typeof window !== 'undefined' ? { notes: [], diagMode: false, pendingDelete: null, girlTimer: null, lastAdd: null, adding: false, trashExpanded: false, activeSheet: null, sheetOrderNewest: false, S_struct: 0.5, eventsCount: 0, lastReward: 0, capsuleUi: initialCapsuleState(), capsuleCount: 0, moodBias: loadBias(window.localStorage), palette: loadPalette(), guardian: loadGuardian(), guardianMemory: loadMemory(window.localStorage), mlConfig: loadConfig(window.localStorage), mlHistory: [], salienceStats: loadSalienceStats(window.localStorage), lastCalibrationAtEvents: 0, lastMood: null, capsuleIgnoreTimer: null, bandit: loadBandit(window.localStorage), controlProfile: null, shortcutsActive: false } : null;

// Аффорданс жестов: подсказки «⋮/шеврон» показываются первые 3 сессии, потом прячутся.
function bumpSessionHints() {
  try {
    const key = 'livenotepad.sessions';
    const n = (Number(localStorage.getItem(key)) || 0) + 1;
    localStorage.setItem(key, String(n));
    return n <= 3;
  } catch (e) { return false; }
}
const SHOW_HINTS = typeof window !== 'undefined' ? bumpSessionHints() : false;
if (typeof document !== 'undefined' && document.body) {
  document.body.classList.toggle('show-hints', SHOW_HINTS);
}
// Движение: подписка на prefers-reduced-motion (без утечек, один слушатель).
const motionWatcher = typeof window !== 'undefined' ? createMotionWatcher(window) : null;
if (motionWatcher) motionWatcher.init();

let sheetRenderSeq = 0;
const addQueue = createSerialQueue();

function liveSheet() { return computeSheet(state.notes, { now: Date.now() }); }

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

  toast(`Свернул в капсулу · ${count}`, {
    actionLabel: 'Развернуть',
    duration: windowMs,
    onAction: async () => {
      clearTimeout(state.capsuleIgnoreTimer);
      state.capsuleIgnoreTimer = null;
      const firstRect = capsuleElementFor(branchKey)?.getBoundingClientRect() ?? null;
      state.capsuleUi = toggleCapsule(state.capsuleUi, branchKey, Date.now());
      applyMlEvent(makeEvent({
        type: 'UNDO_AUTO_COLLAPSE',
        source: 'ui',
        result: 'ok',
        details: { sheet: branchKey, count },
      }));
      await render();
      playCapsuleFlip(capsuleElementFor(branchKey), firstRect);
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

function capsuleElementFor(key) {
  const sel = `.capsule[data-branch="${CSS.escape(String(key ?? ''))}"]`;
  return typeof document !== 'undefined' ? document.querySelector(sel) : null;
}

function prefersReducedMotion() {
  try {
    return !!(typeof window !== 'undefined' && window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches);
  } catch {
    return false;
  }
}

function playCapsuleFlip(el, firstRect) {
  const duration = resolveFlipDuration(prefersReducedMotion());
  if (!el || !firstRect) return;
  const lastRect = el.getBoundingClientRect();
  const dx = firstRect.left - lastRect.left;
  const dy = firstRect.top - lastRect.top;
  if (dx === 0 && dy === 0 && duration === 0) return;
  el.style.transition = 'none';
  el.style.transform = `translate(${dx}px, ${dy}px)`;
  void el.offsetHeight;
  el.style.transition = duration > 0 ? `transform ${duration}ms ease` : 'none';
  el.style.transform = '';
  const clearStyles = () => { el.style.transition = ''; el.style.transform = ''; };
  if (duration > 0) el.addEventListener('transitionend', clearStyles, { once: true });
  else clearStyles();
}

async function addNote(text, choice = null) {
  const trimmed = text.trim();
  if (!trimmed || state.adding) return;
  const now = Date.now();
  if (isDuplicateAdd(state.lastAdd, trimmed, now, TUNING.DUPLICATE_ADD_WINDOW_MS)) return;
  state.adding = true;
  try {
    const ctx = collectContext(trimmed);
    const due = choice?.dueAt != null
      ? {dueAt:choice.dueAt,source:'USER',confidence:1} : DueParser.parse(trimmed, now);
    const cls = choice?.branch
      ? {branch:choice.branch,source:'USER_CORRECTED',confidence:1,matched:''} : await classify(trimmed, ctx);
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
    // M5-001: извлечение сущностей и кокурренции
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
    refreshReminders(state.notes, toast, note);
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
  const facts=Array.isArray(n.dayEvents)?[...n.dayEvents]:[];
  if(!completing && !facts.some(f=>f.kind==='closed' && f.at===n.completedAt)) facts.push({kind:'closed',at:n.completedAt});
  facts.push({kind:completing?'closed':'reopened',at:now});
  n.dayEvents=facts;
  n.completedAt = completing ? now : null;
  n.reopenedAt = completing ? null : now;
  await DB.putNote(n);
  // Счётчик латентности: единственное место, после успешной записи; лог не блокирует UI.
  if (completing) {
    try {
      const dayKey = new Date(now).toISOString().slice(0, 10);
      const clientEventId = `${n.id}:completed:${dayKey}`;
      const log = readTrainingLog(window.localStorage);
      if (!log.some(r => r && r.clientEventId === clientEventId)) {
        appendTrainingRecord(window.localStorage, {
          type: 'priority_metric',
          noteId: n.id,
          event: 'completed',
          payload: { latencyMs: computeLatency(n.createdAt, now) },
          clientEventId,
          ts: now,
        });
      }
    } catch (e) { /* лог — не критический путь */ }
  }
  Audit.log({ ts: now, type: n.completedAt !== null ? 'COMPLETE' : 'REOPEN', source: 'ui', result: 'ok', noteId: n.id });
  const prev = state.activeSheet;
  await render();
  checkSheetDisappear(prev);
  if (completing && rhythm==='lively' && !state.pendingDelete && now-lastCheer>=60000) {
    lastCheer=now;
    showGirl(false,true);
  }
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
  // Восстановление из корзины и «вернуть» Листика — одно и то же действие для пользователя:
  // гасим подсказку, чтобы повторное «вернуть» не дало ложный UNDO_DELETE.
  hideGirl();
  state.pendingDelete = null;
  await render();
}

async function undoDelete() {
  if (!state.pendingDelete) return;
  const id = state.pendingDelete;
  const n = state.notes.find(x => x.id === id);
  // Заметка уже не удалена (её вернули из корзины) или исчезла — не пишем ложный UNDO_DELETE.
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
  // Применить decay с retire ко всем evidence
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
      // Retire: удалить если evidence=0 и истёк RETIRE_AFTER_DAYS
      if (decayed.evidence <= 0 && now - (decayed.lastSeenAt || now) > retireAfterMs) {
        if (!decayed.userCurated) {
          await DB.deleteEvidence([decayed.stem, decayed.branch]);
        }
      }
    }
  } catch (e) { console.error('decay pass error:', e); Audit.error('note', e, { action: 'decayPass' }); }
  state.notes = await DB.getAllNotes();
}

function formatTimeAgo(ts) {
  const diff = Date.now() - ts;
  const mins = Math.floor(diff / 60000);
  if (mins < 1) return 'только что';
  if (mins < 60) return `${mins} мин назад`;
  const hours = Math.floor(mins / 60);
  if (hours < 24) return `${hours} ч назад`;
  const days = Math.floor(hours / 24);
  return `${days} дн назад`;
}

function formatTimeUntil(ts) {
  const diff = ts - Date.now();
  if (diff < 0) return 'просрочено';
  const mins = Math.floor(diff / 60000);
  if (mins < 60) return `через ${mins} мин`;
  const hours = Math.floor(mins / 60);
  if (hours < 24) return `через ${hours} ч`;
  const days = Math.floor(hours / 24);
  return `через ${days} дн`;
}

function formatDate(ts) {
  const d = new Date(ts);
  const days = ['воскресенье','понедельник','вторник','среда','четверг','пятница','суббота'];
  const months = ['января','февраля','марта','апреля','мая','июня','июля','августа','сентября','октября','ноября','декабря'];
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

export function orderAgendaSheet(rows, newest) {
  return {
    notes: orderSheet(rows, { sort: 'agenda', filter: 'all', newest }),
    canOrder: rows.filter(n => !hasAgendaDue(n)).length >= 2
  };
}

let lastSheetDots = '';
function renderSheetBar(sheets, activeKey, hiddenCounts = new Map(), canOrder = false) {
  const bar = document.getElementById('sheetBar');
  if (sheets.length <= 1 && !canOrder) {
    bar.hidden = true;
    return;
  }
  bar.hidden = false;
  // Заголовок
  const active = sheets.find(s => s.key === activeKey) || sheets[0];
  document.getElementById('sheetTitle').textContent = `${active.title} · ${active.count}`;
  const orderBtn = document.getElementById('sheetOrder');
  if (!canOrder) {
    orderBtn.hidden = true;
  } else {
    orderBtn.hidden = false;
    orderBtn.textContent = state.sheetOrderNewest ? 'Сначала новые' : 'Сначала старые';
    orderBtn.setAttribute('aria-pressed', String(state.sheetOrderNewest));
  }
  // Точки
  const dots = document.getElementById('sheetDots');
  const markup = sheets.map(s => {
    const isActive = s.key === activeKey;
    const color = s.key === null ? 'var(--accent)' : `var(--branch-${s.key})`;
    const hidden = hiddenCounts.get(s.key) ?? 0;
    const hiddenLabel = hidden > 0 ? `, свёрнуто: ${hidden}` : '';
    return `<button class="sheet-dot${isActive ? ' active' : ''}" type="button" data-sheet="${s.key === null ? 'main' : s.key}" style="--dot-color: ${color}" aria-label="${s.title}, заметок: ${s.count}${hiddenLabel}" ${isActive ? 'aria-current="page"' : ''}>${sheetBarCountDot(hidden)}</button>`;
  }).join('');
  if (markup !== lastSheetDots) {
    dots.innerHTML = markup;
    lastSheetDots = markup;
  }
  // Стрелки
  const idx = sheets.indexOf(active);
  document.getElementById('sheetPrev').disabled = idx <= 0;
  document.getElementById('sheetNext').disabled = idx >= sheets.length - 1;
}

const sheetLimits = new Map();
let revealId = null;
function switchSheetTo(key, target = null) {
  const sheets = computeSheets(state.notes);
  if (key !== null) key = resolveActiveSheet(sheets, key);
  if (key === state.activeSheet && !target) return;
    revealId = target;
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
  if (next === state.activeSheet) return;
  switchSheetTo(next);
}

function noteTargetSheet(note, sheets) {
  const overflow = new Set(overflowKeys(sheets));
  return (note.branch && overflow.has(note.branch)) ? note.branch : null;
}

function notifyIfOtherSheet(note, sheets) {
  const target = noteTargetSheet(note, sheets);
  if (target === state.activeSheet) return;
  const title = target === null ? 'главном' : `«${sheetTitle(target)}»`;
  toast(`Заметка на ${title}`, { actionLabel: 'Открыть', onAction: () => switchSheetTo(target), duration: 4000 });
}

function checkSheetDisappear(prevActive) {
  if (prevActive === null) return;
  const sheets = computeSheets(state.notes);
  if (!resolveActiveSheet(sheets, prevActive)) {
    toast(`Лист «${sheetTitle(prevActive)}» свернулся — заметки снова на главном`);
  }
}

async function render() {
  const seq = ++sheetRenderSeq;
  refreshReminders(state.notes, toast);
  await recordStallEvals();
  if (seq !== sheetRenderSeq) return;
  document.getElementById('dateTitle').textContent = 'Сегодня';
  document.getElementById('dateSub').textContent = formatDate(Date.now());
  const list = document.getElementById('list');
  const now = Date.now();

  // Листы
  const sheets = computeSheets(state.notes);
  state.activeSheet = resolveActiveSheet(sheets, state.activeSheet);
  const activeKey = state.activeSheet;
  if (activeKey !== null) document.getElementById('dateTitle').textContent = sheetTitle(activeKey);
  const overflow = new Set(overflowKeys(sheets));

  // Живой лист, отфильтрованный по активному листу
    const allSheet = liveSheet();
    const sheet = filterBySheet(allSheet, activeKey, overflow);
    const open = sheet.filter(n => n.completedAt === null);
    const closed = sheet.filter(n => n.completedAt !== null);
    // Настроение листа: чистая функция, render() только применяет результат
    const mood = computeMood(sheet, {
      branchKey: activeKey ?? null,
      bias: state.moodBias ?? 0,
      now,
    });
    const moodVars = cssVarsForMood(mood.oklch);
    if (!applyPalette()) {
      for (const [k, v] of Object.entries(moodVars)) {
        document.documentElement.style.setProperty(k, v);
      }
    }
    state.lastMood = mood;
        const prevMl = state.mlHistory[state.mlHistory.length - 1];
        const nextMl = { t: now, S: state.S_struct, C: mood.C_tension };
        if (!prevMl || prevMl.S !== nextMl.S || prevMl.C !== nextMl.C) {
          state.mlHistory = pushHistory(state.mlHistory, nextMl);
        }
        // Просачивание: surfaced — на лист, остальное — капсула (аккордеон UI — позже)
                const openCountBefore = open.length;
            const { surfaced, capsule } = activeKey !== null
              ? { surfaced: open.slice(), capsule: null }
              : partitionNotes(open, {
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
                          persistSalienceStats(state.salienceStats, window.localStorage);
                        }
                        state.capsuleUi = trackCapsuleAppearance(state.capsuleUi, !!capsule, activeKey, now);

                        if (!capsule) {
                          clearTimeout(state.capsuleIgnoreTimer);
                          state.capsuleIgnoreTimer = null;
                        } else if (!hadCapsuleBefore) {
                          showCapsuleToast(capsule.count, activeKey);
                        }
  const agenda = rankAgenda(open, now)
  const byId = new Map(open.map(n => [n.id, n]))
  const ordered = agenda.order.map(id => byId.get(id))
  open.length = 0
  open.push(...ordered)
  const agendaReasons = agenda.reasons;
  const agendaSpans = agenda.spans || {};
  closed.sort((a,b) => b.completedAt - a.completedAt);

  // «Просрочено»: на главном глобальное, на листе ветки — только её
  let overdue, rest;
  if (activeKey === null) {
    const allOpen = allSheet.filter(n => n.completedAt === null);
    overdue = allOpen.filter(n => isOverdue(DueStateCalculator.of(n, now))).sort(compareDue);
    const overdueIds = new Set(overdue.map(n => n.id));
    rest = open.filter(n => !overdueIds.has(n.id));
  } else {
    overdue = open.filter(n => isOverdue(DueStateCalculator.of(n, now)));
    rest = open.filter(n => !isOverdue(DueStateCalculator.of(n, now)));
  }
  const orderedSheet = orderAgendaSheet(rest, state.sheetOrderNewest);
  rest = orderedSheet.notes;

  const overdueIds = new Set(overdue.map(n => n.id));
  const capsuleGroups = [];
  if (activeKey === null) {
    const grouped = new Map();
    const pushGrouped = (key, note) => {
      if (overdueIds.has(note.id)) return;
      const k = key && BRANCH_KEYS.includes(key) ? key : null;
      if (!grouped.has(k)) grouped.set(k, []);
      grouped.get(k).push(note);
    };
    for (const n of (capsule && capsule.notes) || []) {
      pushGrouped(n.branch, n);
    }
    for (const n of allSheet) {
      if (n.branch && overflow.has(n.branch) && n.completedAt === null && !n.deletedAt) {
        pushGrouped(n.branch, n);
      }
    }
    for (const [k, notes] of grouped) {
      if (notes.length > 0) capsuleGroups.push({ key: k, notes, count: notes.length });
    }
  }

  let html = '';
  const sheetEmpty = sheet.length === 0 && overdue.length === 0 && capsuleGroups.length === 0;
  if (sheetEmpty) {
    if (activeKey === null && sheets.length > 1 && state.notes.some(n => !n.deletedAt && n.completedAt == null)) {
      html += `<div class="empty"><div class="greeting">На главном пусто.</div>Всё разложено по листам — полистай внизу.</div>`;
    } else if (activeKey !== null) {
      html += `<div class="empty"><div class="greeting">На этом листе пусто.</div>Заметки вернутся, когда ветка снова разрастётся.</div>`;
    } else {
      html += `<div class="empty"><div class="greeting">Жду задачи.</div>Лист открыт, места много.</div>`;
    }
  } else {
    if (overdue.length > 0) {
          html += `<div class="overdue-block" id="overdueBlock"><div class="overdue-head" id="overdueHead"><span>Просрочено · ${overdue.length}</span><span class="chev">›</span></div><div id="overdueBody"></div></div>`;
        }
        for (const capsule of capsuleGroups) {
              const isOpen = state.capsuleUi.open && state.capsuleUi.branchKey === capsule.key;
              const toggleLabel = `${isOpen ? 'скрыть' : 'показать'} ${capsule.count} свёрнутых`;
              const branchColor = capsule.key && BRANCHES[capsule.key] ? `var(--branch-${capsule.key})` : 'var(--branch-none)';
              html += `<div class="capsule collapsed-group" data-branch="${capsule.key ?? ''}" style="border-left-color: ${branchColor}">`;
              html += `<div class="capsule-head">`;
              html += `<span class="capsule-label" style="color: color-mix(in oklch, ${branchColor} 58%, var(--label-mix, #1a1a1a))">Капсула · ${capsule.key === null ? 'Без ветки' : sheetTitle(capsule.key)} · ${capsule.count}</span>`;
              html += `<button class="capsule-toggle" type="button" data-action="toggle-capsule" aria-expanded="${isOpen}">${toggleLabel}<span class="chev ${isOpen ? 'open' : ''}" aria-hidden="true">›</span></button>`;
              html += `</div>`;
              if (isOpen) {
                html += `<div class="capsule-body">`;
                for (const n of capsule.notes) {
                                  html += renderNoteRow(n, {
                                    variant: 'capsule',
                                    paperRow,
                                    now,
                                    classes: { base: 'capsule-note', capsule: 'note--capsule' },
                                    showBranch: false,
                                    showDue: false,
                                    showPin: false,
                                  });
                  if (activeKey === null && overflow.has(n.branch)) {
                    html += `<button class="jump-sheet" data-jump="${escapeHtml(n.id)}">На лист «${escapeHtml(sheetTitle(n.branch))}» →</button>`;
                  }
                                }
                html += `</div>`;
              }
              html += `</div>`;
            }
    // Дайджест: только на главном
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
            html += `<div class="digest-head">📊 Дайджест · ${clusters.size} темы</div>`;
            let groupIndex = 1;
            for (const [, noteIds] of clusters) {
              const showIds = noteIds.slice(0, maxHint);
              const extra = noteIds.length > maxHint ? `<span class="digest-extra"> +${noteIds.length - maxHint}</span>` : '';
              html += `<div class="digest-cluster">`;
              html += `<div class="digest-cluster-head">группа ${groupIndex}</div>`;
              for (const nid of showIds) {
                const n = allUrgent.find(x => x.id === nid);
                if (n) {
                  const digest = computeSheetDigest([n]);
                  html += `<div class="digest-item" data-id="${escapeHtml(nid)}"><span>· ${escapeHtml(digest.fragments[0] ?? n.text)}</span></div>`;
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
    const page = activeKey === null ? null : sheetPage(rest, sheetLimits.get(activeKey), revealId);
    if (page && revealId) sheetLimits.set(activeKey,page.maxRows);
    if (page && rest.length > PAGE_SIZE) {
      html += `<div class="section-head" aria-live="polite">На листе · ${page.rows.length} из ${rest.length}</div>`;
    }
    (page?.rows ?? rest).forEach(n => {
      const reason = agendaReasons[n.id];
      const suffix = reason === 'due-condition' && agendaSpans[n.id]
        ? ' — ' + agendaSpans[n.id] + ' · по условию поездки'
        : '';
      html += renderNote(n, now, suffix);
    });
    if (page && rest.length > PAGE_SIZE) {
      html += '<div class="continuation">';
      if (page.remaining) html += `<button data-page="next">↓ Ещё ${Math.min(PAGE_SIZE,page.remaining)}</button>`;
      if (page.remaining > PAGE_SIZE) html += `<button data-page="all">Показать все ${rest.length}</button>`;
      if (page.rows.length > PAGE_SIZE) html += '<button data-page="fold">↑ Свернуть</button>';
      html += '</div>';
    }
    if (closed.length > 0) {
      html += `<div class="section-head">Сделано сегодня · ${closed.length}</div>`;
      closed.forEach(n => html += renderNote(n, now));
    }
  }
  const allDeleted = filterDeletedToday(state.notes, now);
  const deleted = filterBySheet(allDeleted, activeKey, overflow);
  if (deleted.length > 0) {
    html += `<div class="trash-block ${state.trashExpanded ? 'expanded' : ''}" id="trashBlock">
      <div class="trash-head" id="trashHead"><span>Корзина · ${deleted.length}</span><span class="chev">›</span></div>
      <div class="trash-body" id="trashBody"${state.trashExpanded ? '' : ' hidden'}>${deleted.map(renderDeleted).join('')}</div>
    </div>`;
  }
  if (seq !== sheetRenderSeq) return;
  list.innerHTML = html;
  for (const button of list.querySelectorAll('[data-page]')) {
    button.onclick = async () => {
      const action = button.dataset.page;
      const before = sheetLimits.get(activeKey) ?? PAGE_SIZE;
      sheetLimits.set(activeKey,action === 'all' ? Infinity : action === 'fold' ? PAGE_SIZE : before + PAGE_SIZE);
      await render();
      if (state.activeSheet !== activeKey) return;
      const first = action === 'fold' ? 0 : before;
      const row = list.querySelectorAll(':scope > .note:not(.closed):not(.deleted)')[first];
      if (row) {
        row.tabIndex = -1;
        row.focus({preventScroll:true});
        row.scrollIntoView({block:'nearest'});
      }
    };
  }
  for (const button of list.querySelectorAll('[data-jump]')) {
    button.onclick = () => {
      const note = state.notes.find(n => n.id === button.dataset.jump);
      if (note) switchSheetTo(note.branch,note.id);
    };
  }
  list.querySelectorAll('.capsule-toggle').forEach(capsuleToggle => {
    capsuleToggle.onclick = async (e) => {
      e.stopPropagation();
      const capsuleEl = e.currentTarget.closest('.capsule');
      const key = capsuleEl && capsuleEl.dataset.branch ? capsuleEl.dataset.branch : null;
      const firstRect = capsuleEl ? capsuleEl.getBoundingClientRect() : null;
      const emitUndo = shouldEmitUndo(state.capsuleUi, Date.now());
      state.capsuleUi = toggleCapsule(state.capsuleUi, key, Date.now());
      if (emitUndo && key != null) {
        const ev = makeEvent({
                  type: 'UNDO_AUTO_COLLAPSE', source: 'ui', result: 'ok',
                  details: { sheet: key },
                });
                applyMlEvent(ev);
      }
      await render();
      playCapsuleFlip(capsuleElementFor(key), firstRect);
    };
  });
  list.querySelectorAll('[data-action="capsule-move"]').forEach(btn => {
    btn.onclick = (e) => {
      e.stopPropagation();
      const id = e.currentTarget.closest('[data-id]')?.dataset.id;
      if (!id) return;
      const r = e.currentTarget.getBoundingClientRect();
      openBranchMenu(id, r.x + r.width / 2, r.y + r.height / 2);
    };
  });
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
    let expanded = true;
    block.classList.add('expanded');
    const renderBody = () => {
      const show = expanded ? overdue : overdue.slice(0, 2);
      body.innerHTML = show.map(n => renderNoteRow(n, {
        variant: 'overdue',
        paperRow,
        swipeBg: true,
        showDue: false,
        showBranch: false,
        showPin: false,
        formatDue: (note) => (note.dueAt ? (note.dueSource === 'USER' ? 'Новый срок · ' : '') + formatDue(note.dueAt) : ''),
      })).join('') + (!expanded && overdue.length > 2 ? `<div class="overdue-more" id="overdueMore">ещё ${overdue.length - 2}</div>` : '');
      // Жесты (тап/долгое нажатие/ПКМ) вешает attachNoteHandlers на .overdue-item тоже —
      // отдельный click-обработчик не нужен (иначе двойной toggle).
      const more = document.getElementById('overdueMore');
      if (more) more.addEventListener('click', () => { expanded = true; renderBody(); });
    };
    renderBody();
    head.addEventListener('click', () => { expanded = !expanded; block.classList.toggle('expanded', expanded); renderBody(); });
  }
  // Дайджест: клик по заметке → toggle
  list.querySelectorAll('.digest-item[data-id]').forEach(el => {
    el.addEventListener('click', () => toggleNote(el.dataset.id));
  });
  const hiddenCounts = sheets.length > 1
    ? countHiddenBySheet(allSheet, sheets, {
        S_struct: state.S_struct ?? 0.5,
        thetaSurface: getConfigValue(state.mlConfig, 'salience.thetaSurface'),
        now,
        salienceFn: (note, o) => computeSalience(note, { now: o.now }),
      })
    : new Map();
  for (const key of overflow) hiddenCounts.delete(key);
  renderSheetBar(sheets, activeKey, hiddenCounts, orderedSheet.canOrder);
  attachNoteHandlers();
  paintLiveStickers();
  if (revealId) {
    const row = list.querySelector(`[data-id="${CSS.escape(revealId)}"]`);
    revealId = null;
    if (row) {
      row.tabIndex = -1;
      row.focus({preventScroll:true});
      row.scrollIntoView({block:'center'});
    }
  }
}

function renderNote(n, now, suffix = '') {
  const closed = n.completedAt !== null;
  const dueState = DueStateCalculator.of(n, now);
  const dueLabel = n.dueAt ? (n.dueSource === 'USER' ? 'Новый срок · ' : '') + formatDue(n.dueAt, now) : null;
  let dueHtml = '';
  if (dueLabel && !closed) dueHtml = `<div class="note-due ${isOverdue(dueState) ? 'overdue' : ''}">${dueLabel}</div>`;
  
  // ИСПРАВЛЕНО: подпись срока жизни в диагностике
  let lifetimeHtml = '';
  if (state.diagMode) {
    const age = formatTimeAgo(n.createdAt);
    const until = n.dueAt ? formatTimeUntil(n.dueAt) : '';
    lifetimeHtml = `<div class="note-lifetime">создано ${age}${until ? ` · срок ${until}` : ''}</div>`;
  }
  
  const diagHtml = state.diagMode ? `<div class="note-diag"><span class="tag">branch: ${n.branch || '?'}</span><span class="tag">conf: ${(n.branchConfidence || 0).toFixed(2)}</span><span class="tag">src: ${n.branchSource || '?'}</span>${n.matchedToken ? `<span class="tag">tok: ${escapeHtml(n.matchedToken)}</span>` : ''}${n.correctionCount ? `<span class="tag">corr: ${n.correctionCount}</span>` : ''}<span class="tag">state: ${dueState}</span></div>${lifetimeHtml}` : '';

  const marker = markerFor(n, now);
  const markerColor = marker.overdue ? 'var(--overdue)' : `var(--branch-${n.branch || 'none'}, var(--branch-none))`;
  const markerHtml = `<div class="note-marker ${marker.cls}" style="background:${markerColor}" role="img" aria-label="${marker.aria}"></div>`;

    return renderNoteRow(n, {
      variant: 'sheet',
      paperRow, suffix,
      now,
      classes: { completed: 'closed' },
      swipeBg: true,
      swipeBgText: (x) => (x.completedAt != null ? 'снять' : 'выполнено'),
      branch: true,
      branchStyleFn: branchStyle,
      bodyWrap: true,
      dueHtml: () => dueHtml,
      diagHtml: () => diagHtml,
      marker: markerHtml,
    });
  }

function renderDeleted(n) {
  return `<div class="note deleted" data-deleted-id="${escapeHtml(n.id)}"><div class="note-branch" style="${branchStyle(n.branch)}"></div><div class="note-body"><div class="note-text">${escapeHtml(n.text)}</div><div class="note-trash-actions"><span class="note-trash-hint">в корзине до полуночи</span><button class="note-restore" data-restore="${escapeHtml(n.id)}">вернуть</button></div></div></div>`;
}

function attachNoteHandlers() {
  document.querySelectorAll('.note:not(.deleted), .capsule-note:not(.deleted), .overdue-item[data-id]').forEach(el => {
    const id = el.dataset.id;
    const dots = el.querySelector('.note-hint');
    if (dots) {
      const menuBtn = document.createElement('button');
      menuBtn.type = 'button';
      menuBtn.className = 'note-hint';
      menuBtn.textContent = '⋮';
      menuBtn.setAttribute('aria-label','Действия с записью');
      for (const type of ['mousedown','mouseup','touchstart','touchmove','touchend','contextmenu']) {
        menuBtn.addEventListener(type,e=>e.stopPropagation());
      }
      menuBtn.onclick = e=>{
        e.stopPropagation();
        const rect = menuBtn.getBoundingClientRect();
        openBranchMenu(id,rect.left,rect.bottom);
      };
      dots.replaceWith(menuBtn);
    }

    // ── Касание ──────────────────────────────────────────────────────────
    let startX = 0, startY = 0, dxRaw = 0, dyRaw = 0;
    let scrolling = false, longPressed = false, touchTimer = null;
    let multi = false, lastTouchTs = 0;
    const clearTouchTimer = () => { if (touchTimer) { clearTimeout(touchTimer); touchTimer = null; } };
    const resetTouch = () => { dxRaw = 0; dyRaw = 0; longPressed = false; };
    // После touchend браузер шлёт compatibility mouse events (mousedown → mouseup → click)
    // и click. Основная защита — preventDefault в touchend; guard ниже страхует,
    // если compat-событие всё же пришло (Safari/старые Chrome).
    const isCompatMouse = e =>
      (e.sourceCapabilities && e.sourceCapabilities.firesTouchEvents) || Date.now() - lastTouchTs < 700;

    el.addEventListener('touchstart', e => {
      lastTouchTs = Date.now();
      // Касание заметки больше не порождает click (touchend гасит compatibility
      // события), поэтому открытое меню закрываем здесь — до фикса это делал
      // document-click. Поведение то же: тап мимо меню его закрывает.
      const openMenu = document.getElementById('branchMenu');
      if (openMenu.classList.contains('visible')) openMenu.classList.remove('visible');
      if (e.touches.length !== 1) {          // второй палец: жест отменяем, меню не открываем
        clearTouchTimer();
        multi = true;
        return;
      }
      multi = false;
      startX = e.touches[0].clientX; startY = e.touches[0].clientY;
      const touchX = startX, touchY = startY;
      resetTouch();
      scrolling = false;
      clearTouchTimer();
      touchTimer = setTimeout(() => { longPressed = true; openBranchMenu(id, touchX, touchY); }, TUNING.LONG_PRESS_MS);
    }, { passive: true });

    el.addEventListener('touchmove', e => {
      lastTouchTs = Date.now();
      // Мультитач: второй палец мог лечь вне заметки, поэтому проверяем число
      // касаний, а не то, попал ли он в этот элемент. Жест отменяем.
      if (e.touches.length !== 1) { clearTouchTimer(); multi = true; return; }
      dxRaw = e.touches[0].clientX - startX;
      dyRaw = e.touches[0].clientY - startY;
      const ax = Math.abs(dxRaw), ay = Math.abs(dyRaw);
      if (ax > GESTURE.MOVE_THRESHOLD || ay > GESTURE.MOVE_THRESHOLD) clearTouchTimer();
      // Свайп влево — подсказка «выполнено/снять»; вправо и вертикаль ничего не делают.
      if (ay > GESTURE.MOVE_THRESHOLD && ay >= ax) scrolling = true;
      if (!scrolling && !multi && !longPressed && ax > GESTURE.MOVE_THRESHOLD && isLeftDrag(dxRaw, dyRaw)) {
        el.classList.add('swiping');
        el.style.transform = `translateX(${Math.max(dxRaw, -GESTURE.SWIPE_MAX)}px)`;
      } else {
        el.classList.remove('swiping');
        el.style.transform = '';
      }
    }, { passive: true });

    el.addEventListener('touchend', e => {
      // preventDefault на touchend отменяет compatibility mouse events и click:
      // без него тап может вызвать мышиный toggle, а long-press тут же закрывает меню.
      e.preventDefault();
      lastTouchTs = Date.now();
      clearTouchTimer();
      // Мультитач: второй палец вне заметки тоже считается. Пока на экране
      // остаётся палец — жест не завершаем и не переключаем заметку.
      if (multi || e.touches.length > 0) {
        el.classList.remove('swiping');
        el.style.transform = '';
        if (e.touches.length === 0) { multi = false; resetTouch(); }
        return;
      }
      const end = e.changedTouches?.[0];
      const action = !scrolling && end && resolveTouchAction({
        dx: end.clientX - startX, dy: end.clientY - startY, longPressed
      });
      el.classList.remove('swiping');
      el.style.transform = '';
      resetTouch();
      // Только выполнение/снятие. Удаление из касаний невозможно.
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

    // ── Мышь ─────────────────────────────────────────────────────────────
    let mouseDown = false, mouseStartX = 0, mouseStartY = 0;
    let mouseMoved = false, mouseLong = false, mouseTimer = null, mouseTapStart = 0;
    const clearMouseTimer = () => { if (mouseTimer) { clearTimeout(mouseTimer); mouseTimer = null; } };

    el.addEventListener('mousedown', e => {
      if (isCompatMouse(e)) return;             // compatibility-событие после касания
      if (e.button !== 0) return;               // ПКМ и средняя кнопка в жестах не участвуют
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
      // Отпускание после long-press: click с target = заметка не должен закрыть
      // меню, сколько бы ни длилось удержание (M-1).
      if (wasLong) suppressMenuClickUntil = Date.now() + 150;
      mouseMoved = false; mouseLong = false;
      // Перетаскивание мышью и ПКМ до сюда не доходят; удаления здесь нет.
      if (action === 'toggle') toggleNote(id);
    });

    el.addEventListener('mouseleave', () => {
      clearMouseTimer();
      mouseDown = false; mouseMoved = false; mouseLong = false;
    });

    el.addEventListener('contextmenu', e => {
      e.preventDefault();                       // нативное меню не нужно ни на мыши, ни на таче
      if (isCompatMouse(e)) return;             // меню уже открыто touch-веткой
      clearMouseTimer();
      mouseLong = true;
      openBranchMenu(id, e.clientX, e.clientY);
    });
  });
}

// Подавление «клика-хвоста» открывающего жеста (синтетический click после
// long-press/contextmenu). Привязано к жесту, а не к скользящему окну:
// после открытия меню гасится только ближайший click, а осознанный тап
// по пункту через 150+ мс проходит.
let suppressMenuClickUntil = 0;

function openBranchMenu(noteId, x, y) {
  const note = state.notes.find(n => n.id === noteId);
  if (!note) return;
  Audit.log({ type: 'UI', source: 'ui', result: 'ok', noteId: note.id, details: { action: 'openBranchMenu' } });
  const menu = document.getElementById('branchMenu');
  const statuses = branchStatuses(state.notes, BRANCH_KEYS, Date.now())
    .sort((a, b) => Number(a.sleeping) - Number(b.sleeping) || (b.lastUsedAt || 0) - (a.lastUsedAt || 0));
  menu.innerHTML = `<div class="branch-menu-item edit" data-action="edit"><span class="branch-menu-swatch" style="background: var(--muted); display:flex; align-items:center; justify-content:center; font-size:10px; color: var(--bg)">✎</span><span>Редактировать · дата и текст</span></div>
    <button type="button" class="branch-menu-item" data-action="complete">${note.completedAt == null ? '✓ Выполнить' : '↶ Вернуть в работу'}</button>
    <div class="branch-menu-item" data-action="sticker"><span class="branch-menu-swatch" style="background:#ffe89a"></span><span>Стикер</span></div>
    <div class="branch-menu-item" data-action="share"><span class="branch-menu-swatch" style="background: var(--accent); display:flex; align-items:center; justify-content:center; font-size:10px; color: var(--bg)">↗</span><span>Поделиться</span></div>`
    + '<label class="branch-menu-item" data-memory><input type="checkbox" id="rememberPhrase"> Запомнить всю фразу</label>'
    + statuses.map(({ key: k, sleeping }) => {
    const isCurrent = note.branch === k;
    const tail = isCurrent
      ? '<span style="margin-left:auto">✓</span>'
      : (sleeping ? '<span class="branch-sleep">спит</span>' : '');
    return `<div class="branch-menu-item ${isCurrent?'current':''} ${sleeping?'sleeping':''}" data-branch="${k}"><div class="branch-menu-swatch" style="${branchStyle(k)}"></div><span>${BRANCHES[k].name}</span>${tail}</div>`;
  }).join('') + `<div class="branch-menu-item clear" data-branch="">× Убрать ветку</div>`
    + `<div class="branch-menu-item" data-importance="2"><span class="branch-menu-swatch" style="background: var(--overdue); display:flex;align-items:center;justify-content:center;font-size:10px;color:var(--bg)">↑↑</span><span>Срочно</span></div>`
    + `<div class="branch-menu-item" data-importance="1"><span class="branch-menu-swatch" style="background: var(--due); display:flex;align-items:center;justify-content:center;font-size:10px;color:var(--bg)">↑</span><span>Важно</span></div>`
    + `<div class="branch-menu-item clear" data-importance="0"><span class="branch-menu-swatch" style="background: var(--muted); display:flex;align-items:center;justify-content:center;font-size:10px;color:var(--bg)">·</span><span>Обычное</span></div>`
    + `<div class="branch-menu-item clear danger" data-action="delete"><span class="branch-menu-swatch" style="background: var(--overdue); display:flex;align-items:center;justify-content:center;font-size:10px;color:var(--bg)">🗑</span><span>Удалить</span></div>`;
  menu.classList.add('visible');
  suppressMenuClickUntil = Date.now() + 150;
  const rect = menu.getBoundingClientRect();
  const { left, top } = placeMenu({
    x, y, vw: window.innerWidth, vh: window.innerHeight,
    menuW: rect.width, menuH: rect.height
  });
  menu.style.left = left + 'px';
  menu.style.top = top + 'px';
  menu.querySelectorAll('.branch-menu-item:not([data-memory])').forEach(item => {
    item.onclick = (e) => {
      e.stopPropagation();
      if (item.dataset.action === 'complete') {
        menu.classList.remove('visible');
        toggleNote(note.id);
        return;
      }
      if (item.dataset.action === 'sticker') {
        menu.classList.remove('visible');
        stickers.editNote(note.id);
        return;
      }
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
      const imp = item.dataset.importance;
      if (imp !== undefined) {
        menu.classList.remove('visible');
        note.importance = Number(imp);
        DB.putNote(note).then(() => render());
        Audit.log({ ts: Date.now(), type: 'SET_IMPORTANCE', source: 'ui', result: 'ok', noteId: note.id, details: { importance: Number(imp) } });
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

            const fromBranch = note.branch;
            assignBranch(note,br,menu.querySelector('#rememberPhrase').checked).catch(()=>toast('Не удалось изменить ветку'));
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
  Audit.log({ type:'UI', source:'ui', result:'ok', noteId:id, details:{action:'startEdit'} });
  const panel = document.createElement('dialog');
  panel.id = 'editSheet';
  panel.setAttribute('aria-labelledby','editTitle');
  panel.innerHTML = `<h2 id="editTitle">Редактировать</h2>
    <textarea class="note-edit" rows="3" aria-label="Текст записи"></textarea>
    <div class="edit-grid">
      <label>День<input id="editDay" type="date"></label>
      <label>Время<input id="editTime" type="time"></label>
    </div>
    <div class="edit-quick"><button data-when="0">Сегодня</button><button data-when="1">Завтра</button><button data-clear>Без срока</button></div>
    <div class="edit-info"><output aria-live="polite"></output><button data-auto>Из текста</button></div>
    <div class="edit-actions"><button data-cancel>Отмена</button><button data-save>Сохранить</button></div>`;
  document.body.appendChild(panel);
  const find = selector => panel.querySelector(selector);
  const ta = find('textarea'), day = find('#editDay'), time = find('#editTime');
  const info = find('output');
  ta.value = note.text;
  const pad = n=>String(n).padStart(2,'0');
  const localDate = d=>[d.getFullYear(),pad(d.getMonth()+1),pad(d.getDate())].join('-');
  let override;
  function display(ms) {
    const d = new Date(ms);
    day.value = ms == null ? '' : localDate(d);
    time.value = ms == null || (d.getHours()===23 && d.getMinutes()===59 && !ta.value.includes('23:59'))
      ? '' : pad(d.getHours())+':'+pad(d.getMinutes());
    describe();
  }
  function describe() {
    const manual = override !== 'auto' && (override !== undefined || note.dueSource==='USER');
    const stamp = day.value ? new Date(day.value+'T'+(time.value || '23:59')).getTime() : null;
    info.textContent = stamp == null ? 'Без срока' : (manual ? 'Вручную · ' : 'Из текста · ')+formatDue(stamp);
    find('[data-auto]').hidden = !manual;
  }
  function changed() {
    if (!day.value) time.value = '';
    override = day.value ? new Date(day.value+'T'+(time.value || '23:59')).getTime() : null;
    describe();
  }
  function parseText() {
    override = 'auto';
    display(DueParser.parse(ta.value)?.dueAt ?? null);
  }
  day.oninput = changed;
  time.oninput = () => {
    if (time.value && !day.value) day.value = localDate(new Date());
    changed();
  };
  ta.oninput = () => {
    if (override==='auto' || (override===undefined && note.dueSource!=='USER')) parseText();
  };
  for (const b of panel.querySelectorAll('[data-when]')) b.onclick = ()=>{
    day.value = localDate(new Date(addDays(Date.now(),Number(b.dataset.when))));
    changed();
  };
  find('[data-clear]').onclick = ()=>{override=null;display(null);};
  find('[data-auto]').onclick = parseText;
  display(note.dueAt);
  panel.addEventListener('close',()=>panel.remove(),{once:true});
  hideToast();
  panel.showModal();
  let done = false;
  const finish = async (save) => {
    if (done) return;
    if (save && !ta.value.trim()) { ta.focus(); info.textContent='Введите текст записи'; return; }
    if (save && (!day.validity.valid || !time.validity.valid || Number.isNaN(override))) {
      info.textContent='Проверьте день и время'; return;
    }
    done = true;
    if (save) {
      const now = Date.now();
      const updated = applyTextEdit(note, ta.value, now, override);
      if (updated) {
        const oldDue = note.dueAt;
        const newDue = updated.dueAt;
        if (newDue && oldDue && Number(newDue) > Number(oldDue)) {
          updated.postponeCount = bumpPostpone(note.postponeCount);
          const dayKey = new Date(now).toISOString().slice(0, 10);
          const clientEventId = `${note.id}:postpone:${dayKey}`;
          const log = readTrainingLog(window.localStorage);
          if (!log.some(r => r && r.clientEventId === clientEventId)) {
            appendTrainingRecord(window.localStorage, {
              type: 'priority_metric',
              noteId: note.id,
              event: 'postpone',
              payload: { fromDueAt: oldDue, toDueAt: newDue, postponeCount: updated.postponeCount },
              clientEventId,
              ts: now,
            });
          }
        }
        await DB.putNote(updated);
        Audit.log({ ts: Date.now(), type: 'EDIT', source: 'ui', result: 'ok', noteId: note.id, text: truncateText(updated.text) });
        await loadNotes();
        toast(oldDue !== newDue ? 'Срок изменён' : 'Текст изменён');
        refreshReminders(state.notes, toast, updated);
      }
    }
    panel.close();
    await render();
  };
  find('[data-save]').onclick = () => finish(true).catch(()=>{
    done=false;
    info.textContent='Не удалось сохранить запись';
  });
  find('[data-cancel]').onclick = ()=>panel.close();
  ta.addEventListener('keydown', e => {
    if ((e.key === 'Enter' || e.key === '\n') && !e.shiftKey) { e.preventDefault(); find('[data-save]').click(); }
    else if (e.key === 'Escape') { e.preventDefault(); finish(false); }
  });

}

typeof document !== 'undefined' && document.addEventListener('click', e => {
  const menu = document.getElementById('branchMenu');
  if (!menu.classList.contains('visible')) return;
  // Гасим только click-хвост открывающего жеста (синтетический click после
  // long-press/ПКМ). Подавление короткое и привязано к жесту, поэтому тап
  // по пункту меню через 150+ мс срабатывает (M-2), а клик вне меню —
  // закрывает её (M-1).
  if (Date.now() < suppressMenuClickUntil) { e.stopPropagation(); e.preventDefault(); return; }
  if (!menu.contains(e.target)) menu.classList.remove('visible');
}, true);

const PHRASES = ['Оно сейчас пропадёт…', 'Сочно? Ещё три секунды…', 'Уйдёт. Уверен?', 'Подожди, можно вернуть…', 'Уношу? Ну ладно…'];
let guardianTurn = 0;
const rhythmKey='livenotepad.guardianRhythm';
let rhythm='normal', lastCheer=0;
try { rhythm=localStorage.getItem(rhythmKey)||'normal'; } catch {}
const cheers={
  listik:['Ещё одна галочка. Как новый листочек.','Тихонько отмечу это на полях.'],
  cat:['Мур. Теперь точно можно потянуться.','Эту галочку я бы повесила над лежанкой.'],
  crow:['Кар! А я уже приготовилась напомнить.','Блестящая галочка. Можно в гнездо?'],
  dog:['Сделано! Дай лапу!','Я видел, как ты справился!'],
  neya:['Я знала, что получится. Почти на сто процентов…','Галочку ставишь ты, а улыбаюсь я.']
};
function chooseGuardian(key) {
  if (key!=='off' && !Object.hasOwn(GUARDIANS,key)) return;
  if(state.guardian!==key) sessionCache=new Map();
  state.guardian=key;
  persistGuardian(key);
  clearCache(window.localStorage);
  clearTimeout(guardianPrefetchTimer);
  const selector=document.getElementById('paperGuardian');
  if (selector) selector.value=key;
  if (key==='off') hideGirl();
  else if (rhythm==='quiet') { hideGirl(); renderGuardianHome(); }
  else showGirl();
}
if (typeof document!=='undefined') {
  const selector=document.getElementById('paperGuardian');
  if (selector) {
    selector.innerHTML=Object.entries(GUARDIANS).map(([key,g])=>`<option value="${key}">${g.emoji} ${g.name}</option>`).join('')+'<option value="off">Выключен</option>';
    selector.value=state.guardian;
    selector.onchange=()=>chooseGuardian(selector.value);
    const mode=document.getElementById('guardianRhythm');
    mode.value=rhythm;
    mode.onchange=()=>{
      rhythm=mode.value;
      try { localStorage.setItem(rhythmKey,rhythm); } catch {}
      if (rhythm==='quiet') { clearTimeout(guardianPrefetchTimer); hideGirl(); }
    };
  }
}

function renderGuardianHome(mood = pickRegister()) {
  const home = typeof document !== 'undefined' ? document.getElementById('guardianHome') : null;
  if (!home) return;
  const on = state.guardian !== 'off';
  home.hidden = !on;
  const g = GUARDIANS[state.guardian] || GUARDIANS.listik;
  const av = document.getElementById('guardianHomeAvatar');
  if (av) {
    av.style.display = 'grid';
    av.style.width = av.style.height = state.guardian === 'neya' ? '39px' : '';
    if (state.guardian === 'neya') drawNeya(av, mood, false);
    else av.textContent = g.emoji;
  }
  home.style.background = on ? `linear-gradient(135deg, ${g.tint}33, ${g.tint}11)` : '';
  const girlEl = document.getElementById('girl');
  home.setAttribute('aria-pressed', girlEl && girlEl.classList.contains('visible') ? 'true' : 'false');
  home.setAttribute('aria-label', on ? `Хранитель: ${g.name} — позвать` : 'Хранитель выключен');
}

let reviewKey = '';
const profileKey='livenotepad.cloud.profile';
let cloud={model:CLOUD_MODEL,temperature:0.9};
try {cloud=profile(JSON.parse(localStorage.getItem(profileKey)));}catch{}
let sessionCache=new Map();
function guardianCache() {
  const entries=sessionCache;
  return scopeCache({getItem:k=>entries.get(k)??null,setItem:(k,v)=>entries.set(k,v),removeItem:k=>entries.delete(k)},cloud,state.guardian);
}
function privateDigest(digest){
  const name=k=>BASE_LABELS[k]||null;
  return {...digest,topBranch:name(digest.topBranch),favoriteBranch:name(digest.favoriteBranch),
    byBranch:Object.fromEntries(Object.entries(digest.byBranch||{}).filter(([k])=>name(k)).map(([k,n])=>[name(k),n]))};
}
let guardianPrefetchTimer = null;
function scheduleGuardianPrefetch(delayMs = 6000) {
  if (state.guardian==='off' || rhythm==='quiet' || !reviewKey) return;
  const key = reviewKey;
  if (key === null || (typeof navigator !== 'undefined' && navigator.onLine === false)) return;
  clearTimeout(guardianPrefetchTimer);
  guardianPrefetchTimer = setTimeout(() => {
    try {
      if(key!==reviewKey || state.guardian==='off' || rhythm==='quiet') return;
      const now = Date.now();
      const digest = computeGuardianContext(state.notes, { now });
      const branchKey = digest.topBranch || '';
      const branch = branchKey ? (BRANCHES[branchKey]?.name || branchKey) : '';
      const payload = buildPayload({ role: state.guardian, digest: privateDigest(digest), time: timeOfDay(now), locale: 'ru' });
      fetchGuardianReply({ payload, key, fetchImpl: fetch, profile:cloud, storage:guardianCache(), offline: navigator.onLine === false }).catch(() => {});
    } catch (e) { /* prefetch не должен ломать UI */ }
  }, Math.max(0, delayMs));
}

function showGirl(invited = false,cheer = false) {
  const neutral = state.pendingDelete && (rhythm==='quiet' || state.guardian==='off');
  const box = document.getElementById('girl');
  box.classList.toggle('neutral',Boolean(neutral));
  if (neutral) {
    guardianTurn++;
    document.getElementById('girlPhrase').textContent='Запись в корзине';
    document.getElementById('girlThinking').hidden=true;
    document.getElementById('girlUndo').hidden=false;
    box.classList.add('visible');
    clearTimeout(state.girlTimer);
    state.girlTimer=setTimeout(()=>hideGirl(),4000);
    return;
  }
  if (state.guardian === 'off') return;
  const guardian = GUARDIANS[state.guardian] || GUARDIANS.listik;
  const girl = document.getElementById('girl');
  const avatar = document.getElementById('girlAvatar');
  const name = document.getElementById('girlName');
  if (avatar) { avatar.textContent = guardian.emoji; avatar.style.background = `linear-gradient(135deg, ${guardian.tint}, ${guardian.tint}cc)`; }
  if (name) name.textContent = guardian.name;
  const now = Date.now();
  const turn = ++guardianTurn;
  const isNeya = state.guardian === 'neya';
  const digest = isNeya ? computeGuardianContext(state.notes, { now }) : computeDailyDigest(state.notes, { now });
  const mood = pickRegister({ now, ...digest });
  if (isNeya && avatar) drawNeya(avatar, mood);
  const branchKey = digest.topBranch || '';
  const branch = branchKey ? (BRANCHES[branchKey]?.name || branchKey) : '';
  const count = digest.added;
  const targetNote=state.pendingDelete ? state.notes.find(n=>n.id===state.pendingDelete) :
    state.notes.find(n=>!n.deletedAt && !n.completedAt && n.branch===branchKey);
  const noteText = targetNote?.text || 'первая строчка';
  document.getElementById('girlUndo').hidden = !state.pendingDelete;
  const shownHistory = (state.guardianMemory.reactions || [])
    .filter(r => r && r.type === 'shown' && r.phraseId)
    .slice(-2)
    .map(r => r.phraseId);
  const previous = state.guardianMemory.neya;
  if (isNeya && invited) state.guardianMemory.neya = meetNeya(previous, now);
  const progress = state.guardianMemory.neya;
  const greeting = isNeya && invited && mood !== 'concern' && progress.days !== previous?.days && [3,7].includes(progress.days);
  const lines = cheer ? cheers[state.guardian] : isNeya ? neyaPool(mood, progress) : null;
  const pool = lines && (greeting ? lines.slice(0,2) : lines).filter(line => !shownHistory.includes(line));
  const tpl = pickPhrase({ pool, role: state.guardian, rng: Math.random, history: shownHistory, favorites: state.guardianMemory.favorites || [] });
  const phrase = renderTemplate(tpl, { branch:branch||'блокнот', count, plural: pluralRu(count), time: timeOfDay(now), note: truncateNote(noteText) });
  document.getElementById('girlPhrase').textContent = phrase;
  state.guardianMemory = recordReaction(state.guardianMemory, { type: 'shown', phraseId: tpl, ts: now });
  saveMemory(window.localStorage, state.guardianMemory);
  girl.classList.add('visible');
  renderGuardianHome(mood);
  const bar = document.getElementById('girlBar');
  bar.style.transition = 'none'; bar.style.width = '100%';
  clearTimeout(state.girlTimer);
  const key = reviewKey || null;
  const llmExpected = !cheer && !state.pendingDelete && (!greeting || invited) && key !== null && navigator.onLine !== false;
  const source = document.getElementById('guardianSource');
  const thinking = document.getElementById('girlThinking');
  source.textContent = llmExpected ? '' : 'Локально';
  thinking.hidden = !llmExpected;
  const countdown = ms => {
    clearTimeout(state.girlTimer);
    bar.style.transition = 'none';
    bar.style.width = '100%';
    requestAnimationFrame(()=>requestAnimationFrame(()=>{
      if (turn !== guardianTurn) return;
      bar.style.transition = 'width '+ms+'ms linear';
      bar.style.width = '0%';
    }));
    state.girlTimer = setTimeout(()=>hideGirl('dismissed'),ms);
  };
  if (!llmExpected) { countdown(4700); return; }
  const payload = buildPayload({role:state.guardian,digest:privateDigest(digest),time:timeOfDay(now),locale:'ru'});
  let cached=false;
  fetchGuardianReply({payload,key,fetchImpl:fetch,profile:cloud,storage:guardianCache(),onCache:()=>{cached=true;}})
    .catch(()=>null).then(text=>{
      if (turn !== guardianTurn || key !== reviewKey) return;
      thinking.hidden = true;
      if (text) document.getElementById('girlPhrase').textContent=text;
      source.textContent = text ? (cached?'Кэш · Cloud.ru':'Cloud.ru') : 'Локально · нет ответа Cloud.ru';
      countdown(5600);
    });
}
function hideGirl(reason) {
  guardianTurn++;
  document.getElementById('girl').classList.remove('visible');
  renderGuardianHome();
  const th = document.getElementById('girlThinking');
  if (th) th.hidden = true;
  state.pendingDelete = null;
  clearTimeout(state.girlTimer);
  if (reason === 'dismissed') {
    state.guardianMemory = recordReaction(state.guardianMemory, { type: 'dismissed', phraseId: null, ts: Date.now() });
    saveMemory(window.localStorage, state.guardianMemory);
  }
  scheduleGuardianPrefetch();
}

let inputDebounce = null;
const draft = typeof document !== 'undefined' ? document.getElementById('draft') : null;
const hint = typeof document !== 'undefined' ? document.getElementById('inputHint') : null;
let accepted = null, request = null;
function resetCheck() {
  request?.abort();
  request = accepted = null;
  document.getElementById('draftCheck').hidden = !reviewKey || !draft.value.trim();
  document.getElementById('checkDraft').disabled = false;
  document.getElementById('useCheck').hidden = true;
  document.getElementById('checkResult').textContent = '';
}
if (draft) {
  const token = document.getElementById('assistantToken');
  const connect = document.getElementById('assistantConnect');
  const result = document.getElementById('checkResult');
  const apply = document.getElementById('useCheck');
  const status = document.getElementById('cloudStatus');
  const model=document.getElementById('cloudModel'),temp=document.getElementById('cloudTemp');
  model.value=cloud.model;
  temp.value=cloud.temperature;
  function setConnection(key) {
    if(document.getElementById('girl').classList.contains('visible') && !state.pendingDelete) hideGirl();
    clearTimeout(guardianPrefetchTimer);
    guardianTurn++;
    sessionCache=new Map();
    reviewKey=key||'';
    token.value='';
    token.hidden=model.disabled=temp.disabled=!!reviewKey;
    connect.textContent=reviewKey?'Отключить':'Подключить';
    status.textContent=reviewKey?'Ключ задан до перезагрузки · ответ ещё не проверен':'Локальный режим · ключ действует до перезагрузки';
    resetCheck();
    if(reviewKey) scheduleGuardianPrefetch();
  }
  connect.onclick=()=>{
    if(reviewKey) return setConnection('');
    const key=resolveKey(token.value,null);
    if(!key){token.focus();return;}
    try {cloud=profile({model:model.value.trim(),temperature:temp.valueAsNumber});}
    catch {status.textContent='Проверьте название модели и температуру от 0 до 2';return;}
    try{localStorage.setItem(profileKey,JSON.stringify(cloud));}catch{}
    setConnection(key);
  };
  document.getElementById('probeCloud').onclick=async()=>{
    if(!reviewKey){status.textContent='Сначала подключите личный ключ';return;}
    const key=reviewKey,role=state.guardian;
    if(role==='off'){status.textContent='Выберите хранителя для проверки';return;}
    status.textContent='Проверяю без отправки записей…';
    const reply=await fetchGuardianReply({key,fetchImpl:fetch,profile:cloud,payload:buildPayload({role}),storage:null,ttlMs:0});
    if(key===reviewKey && role===state.guardian) status.textContent=reply?'Получен ответ Cloud.ru · ключ до перезагрузки':'Нет ответа · можно продолжить локально';
  };
  document.getElementById('checkDraft').onclick = async e => {
    const text = draft.value.trim();
    if (!text || !reviewKey) return;
    resetCheck();
    if (text.length>1200) { result.textContent='Для сверки нужно до 1200 знаков'; return; }
    const current = request = new AbortController();
    e.currentTarget.disabled = true;
    result.textContent = 'Сверяю… Можно сохранить сразу';
    const suggestion = await reviewDraft({text,key:reviewKey,model:cloud.model,signal:current.signal});
    if (request !== current || text !== draft.value.trim()) return;
    document.getElementById('checkDraft').disabled = false;
    if (!suggestion) { result.textContent='Нет ответа. Сохраню локальный вариант'; return; }
    const label = [BRANCHES[suggestion.branch]?.name,suggestion.dueAt && formatDue(suggestion.dueAt)].filter(Boolean).join(' · ');
    result.textContent = 'Предложение: '+label;
    apply.hidden = false;
    apply.onclick = () => {
      if (request !== current || text !== draft.value.trim()) return;
      accepted = {text,...suggestion};
      hint.textContent = '';
      result.textContent = 'Выбрано: '+label;
      apply.hidden = true;
      draft.focus();
    };
  };
}
let draftStorage, writeDraft, draftTimer, draftDirty = false;
const pendingDrafts = [];
function draftWarning() {
  const warning=document.getElementById('draftWarning');
  warning.hidden=false;
  warning.textContent='Черновик изменён в другом окне или недоступен. Скопируйте свой текст перед обновлением.';
}
function flushDraft() {
  clearTimeout(draftTimer);
  const text = [...pendingDrafts, draft.value].filter(value => value.trim()).join('\n');
  draftDirty = !writeDraft(text);
  if (draftDirty) draftWarning();
}
function resizeDraft() {
  resetCheck();
  draft.style.height = 'auto';
  draft.style.height = draft.scrollHeight + 'px';
}
if (draft) {
  try { draftStorage = window.localStorage; } catch {}
  writeDraft=draftWriter(draftStorage);
  draft.value = loadDraft(draftStorage);
  try { if (!draft.value && draftStorage.getItem(DRAFT_KEY)!=null) draftWarning(); }
  catch { draftWarning(); }
  if (draft.value) resizeDraft();
  const flushChanges = () => { if (draftDirty) flushDraft(); };
  window.addEventListener('pagehide', flushChanges);
  document.addEventListener('visibilitychange', () => { if (document.hidden) flushChanges(); });
}
typeof draft !== 'undefined' && draft !== null && draft.addEventListener('input', () => {
  resizeDraft();
  draftDirty = true;
  clearTimeout(draftTimer);
  if (draft.value.trim()) draftTimer = setTimeout(flushDraft, 300);
  else flushDraft();
  clearTimeout(inputDebounce);
  const text = draft.value.trim();
  if (!text) { hint.innerHTML = ''; return; }
  inputDebounce = setTimeout(async () => {
    try {
      const due = DueParser.parse(text);
      const cls = await classify(text, collectContext());
      let chips = [];
      if (due) chips.push(`<span class="hint-chip due">срок: ${formatDue(due.dueAt)}</span>`);
      if (cls.branch) chips.push(`<span class="hint-chip">ветка: ${BRANCHES[cls.branch]?.name || cls.branch} · ${Math.round(cls.confidence*100)}%</span>`);
      const status = reminderStatus(text,due?.dueAt);
      if (status) {
        const label = status === 'ready'
          ? (globalThis.Capacitor?.isNativePlatform?.() ? 'Напомнить в срок' : 'Уведомления только в Android')
          : status;
        chips.push('<span class="hint-chip">'+label+'</span>');
      }
      if (draft.value.trim() !== text || accepted) return;
      hint.innerHTML = chips.join('');
    } catch (e) { console.error('input hint error:', e); Audit.error('note', e, { action: 'inputHint' }); }
  }, 200);
});
typeof draft !== 'undefined' && draft !== null && draft.addEventListener('keydown', e => {
  if ((e.key === 'Enter' || e.key === '\n') && !e.shiftKey) {
    e.preventDefault();
    const text = draft.value.trim();
    if (text) {
      const choice = accepted?.text === text ? accepted : null;
      clearTimeout(inputDebounce);
      const original = draft.value;
      pendingDrafts.push(original);
      draft.value = '';
      flushDraft();
      resetCheck();
      draft.style.height = 'auto';
      hint.innerHTML = '';
      addQueue.enqueue(async () => {
        try {
          await addNote(text, choice);
        } catch (err) {
          draft.value = draft.value.trim() ? original + '\n' + draft.value : original;
          resizeDraft();
          console.error('addNote error:', err);
          Audit.error('note', err, { action: 'addNote' });
          toast('Ошибка: ' + (err && (err.message || err.name)) || String(err));
        } finally {
          pendingDrafts.shift();
          flushDraft();
        }
      });
    }
  }
});

function setDiagnostics(enabled) {
  state.diagMode = enabled;
  document.body.classList.toggle('diag-on', enabled);
  renderFooter();
  render();
}

function closeSettingsOrMonitor() {
  const stickersDialog=document.getElementById('stickerDialog');
  if(stickersDialog.open){stickersDialog.close();return true;}
  const sheet = document.getElementById('notebookSettings');
  if (sheet.open) { sheet.close(); return true; }
  if (document.getElementById('monitorBackdrop').classList.contains('visible')) {
    Monitor.close();
    return true;
  }
  return false;
}

function renderFooter(detail = state.diagMode ? 'Выключить диагностику' : '') {
  document.getElementById('footer').textContent = `Живой блокнот · ${APP_VERSION}` + (detail ? ' · ' + detail : '');
}

if (typeof document !== 'undefined') renderFooter();

if (typeof document!=='undefined') {
  const el=id=>document.getElementById(id);
  el('footer').tabIndex=0;
  el('footer').setAttribute('role','button');
  el('footer').onclick=()=>state.diagMode ? setDiagnostics(false) : window.handleVersionTap();
  el('footer').onkeydown=e=>{ if(e.key==='Enter'||e.key===' ') {e.preventDefault();el('footer').click();} };
  function labelOptions() {
    const select=el('labelTarget');
    select.replaceChildren(new Option('＋ Новая ветка',''),...BRANCH_KEYS.map(k=>new Option(BRANCHES[k].name,k)));
    el('labelValue').value='';
    const list=el('phraseList');
    list.replaceChildren();
    const book=new PhraseBook(localStorage);
    for(const [phrase,id] of book.list()){
      const b=document.createElement('button');
      b.textContent='Забыть · '+phrase+' → '+(BRANCHES[id]?.name||'');
      b.onclick=()=>{new PhraseBook(localStorage).forget(phrase);labelOptions();};
      list.append(b);
    }
  }
  el('labels').ontoggle=labelOptions;
  el('labelTarget').onchange=e=>{el('labelValue').value=BRANCHES[e.target.value]?.name||'';};
  el('labelSave').onclick=()=>{
    try {
      saveLabel(localStorage,el('labelTarget').value,el('labelValue').value);
      labelOptions();render();el('labelStatus').textContent='Сохранено';
    }catch(e){el('labelStatus').textContent=e.message;}
  };
  const settings=el('notebookSettings');
  el('userCopies').onclick=()=>{settings.close(); Monitor.open('backups');};
  el('userBin').onclick=()=>{
    settings.close();
    const block=el('trashBlock');
    if(!block) return toast('Корзина пуста');
    if(!state.trashExpanded) el('trashHead')?.click();
    block.scrollIntoView({block:'center'});
  };
  el('userAlerts').textContent='Для напоминания укажите дату и время в записи. '+(window.Capacitor?.isNativePlatform?.()?'Проверьте разрешение на уведомления.':'Уведомления доступны в приложении Android.');
  for(const b of document.querySelectorAll('[data-theme]')) b.onclick=()=>{
    el('paperTheme').value=b.dataset.theme;
    el('paperTheme').dispatchEvent(new Event('change',{bubbles:true}));
  };
}

typeof document !== 'undefined' && (document.readyState === 'loading'
  ? document.addEventListener('DOMContentLoaded', () => { renderGuardianHome(); scheduleGuardianPrefetch(8000); }, { once: true })
  : (renderGuardianHome(), scheduleGuardianPrefetch(8000)));

typeof document !== 'undefined' && document.getElementById('guardianHome')?.addEventListener('click', () => {
  const girl = document.getElementById('girl');
  if (girl.classList.contains('visible')) hideGirl('dismissed');
  else showGirl(true);
});
typeof document !== 'undefined' && document.addEventListener('keydown', e => {
  if (e.key !== 'Escape') return;
  const girl = document.getElementById('girl');
  if (girl && girl.classList.contains('visible')) hideGirl('dismissed');
});

typeof document !== 'undefined' && document.getElementById('girlUndo').addEventListener('click', () => {
  state.guardianMemory = recordReaction(state.guardianMemory, { type: 'accepted', phraseId: null, ts: Date.now() });
  saveMemory(window.localStorage, state.guardianMemory);
  undoDelete();
});
typeof document !== 'undefined' && document.getElementById('girl').addEventListener('click', e => { if (e.target.id !== 'girlUndo') undoDelete(); });

let toastTimer = null;
if (typeof document !== 'undefined') document.getElementById('toast')?.addEventListener('click', hideToast);
let overrideUndo = null;

function showOverrideToast(stems, branch, noteId) {
  if (stems.length === 0) return;
  const label = stems.length === 1 ? stems[0] : `${stems[0]} +${stems.length - 1}`;
  overrideUndo = { stems, branch, noteId };
  toast(`Запомни: ${label} → ${BRANCHES[branch]?.name || branch}`, {
    actionLabel: 'Отменить',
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
    toast('Отменено: обучение возвращено к seed');
  } catch (e) {
    console.error('undo override error:', e);
    Audit.error('db', e, { action: 'undoOverride' });
    toast('Ошибка отмены');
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
  let monitorRenderSeq = 0;
  let activeRenderSeq = 0;

  function open(tab='overview') {
    document.getElementById('monitorBackdrop').classList.toggle('copies-only',tab==='backups');
    document.querySelector('#monitorBackdrop .monitor-title').textContent = tab==='backups' ? 'Копии и перенос' : '📊 Сервисный монитор';
    document.getElementById('monitorBackdrop').classList.add('visible');
    currentTab = tab;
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

      const fmt = (v, d = 3) => (v == null ? '—' : Number(v).toFixed(d));

          const cal = computeCalibration(state, { config: state.mlConfig });
          const calCount = cal.changes.length;
                const train = summarizeTraining(readTrainingLog(window.localStorage));
                const banditCtx = Object.keys(state.bandit?.contexts ?? {}).length;

                return `
        <div class="ml-panel">
          <div class="ml-row"><span>S_struct</span><b>${fmt(data.S_struct)}</b></div>
          <div class="ml-row"><span>C_tension</span><b>${fmt(data.C_tension)}</b></div>
          <div class="ml-row"><span>moodBias</span><b>${fmt(data.moodBias, 1)}</b></div>
          <div class="ml-row"><span>ΔH ветки</span><b>${fmt(data.deltaH, 1)}°</b></div>
          <div class="ml-row"><span>Капсула</span><b>${data.capsuleCount}</b></div>
          <div class="ml-row"><span>События</span><b>${data.eventsCount}</b></div>
          <div class="ml-row"><span>Последняя награда</span><b>${fmt(data.lastReward, 2)}</b></div>
          <div class="ml-row"><span>θ surface</span><b>${fmt(data.config.thetaSurface, 2)}</b></div>
          <div class="ml-row"><span>α</span><b>${fmt(data.config.alpha, 2)}</b></div>
        <div class="ml-row"><span>Калибровка</span><b>${calCount === 0 ? 'без изменений' : `${calCount} правк.`}</b></div>
        <div class="ml-row"><span>Калибровка · детали</span><b style="font-weight:400;font-size:11px;white-space:normal;line-height:1.35">${buildCalibrationText({ config: state.mlConfig, salienceStats: state.salienceStats, mlHistory: state.mlHistory })}</b></div>
          <div class="ml-row"><span>Обучение · записей</span><b>${train.total}</b></div>
          <div class="ml-row"><span>Средняя награда</span><b>${train.avgReward.toFixed(3)}</b></div>
          <div class="ml-row"><span>Средняя α</span><b>${train.avgAlpha.toFixed(3)}</b></div>
          <div class="ml-row"><span>Контекстов бандита</span><b>${banditCtx}</b></div>
          <div class="ml-row"><span>Бандит включён</span><b>${data.banditEngaged ? 'да' : 'нет'}</b></div>
          <div class="ml-row"><span>Событий до включения</span><b>${data.banditEventsRemaining}</b></div>
          <div class="ml-spark">
            <svg viewBox="0 0 240 40" width="100%" height="40" preserveAspectRatio="none">
              <path d="${spark}" fill="none" stroke="currentColor" stroke-width="1.5"/>
            </svg>
          </div>
        </div>
      `;
    }

  async function renderTab() {
    const seq = ++monitorRenderSeq;
    activeRenderSeq = seq;
    const body = document.getElementById('monitorBody');
    const footer = document.getElementById('monitorFooter');
    if (seq !== activeRenderSeq) return;
    body.innerHTML = '<div class="mon-empty">Загрузка...</div>';
    footer.innerHTML = '';

    try {
      if (currentTab === 'overview') await renderOverview(body, footer, seq);
      else if (currentTab === 'notes') await renderNotes(body, footer, seq);
      else if (currentTab === 'learning') { await renderLearning(body, footer, seq); if (seq !== monitorRenderSeq) return; body.insertAdjacentHTML('beforeend', renderLearningTab()); }
      else if (currentTab === 'logs') await renderLogs(body, footer, seq);
      else if (currentTab === 'backups') await renderBackups(body, footer, seq);
      else if (currentTab === 'settings') await renderSettings(body, footer, seq);
    } catch (e) {
      if (seq !== activeRenderSeq) return;
      console.error('Monitor render error:', e);
      Audit.error('render', e, { action: 'monitorRenderTab', tab: currentTab });
      body.innerHTML = `<div class="mon-empty" style="color:var(--overdue)">Ошибка: ${escapeHtml(e.message)}</div>`;
    }
  }

  async function renderOverview(body, footer, seq) {
    const notes = await DB.getAllNotes();
    const evidence = await DB.getAllEvidence();
    const meta = await DB.getAllMeta();
    const logs = await DB.getAllLogs();
    if (seq !== monitorRenderSeq) return;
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
        <div class="mon-stat"><div class="mon-stat-v">${active.length}</div><div class="mon-stat-l">всего</div></div>
        <div class="mon-stat"><div class="mon-stat-v">${open.length}</div><div class="mon-stat-l">открыто</div></div>
        <div class="mon-stat"><div class="mon-stat-v">${closed.length}</div><div class="mon-stat-l">сегодня</div></div>
        <div class="mon-stat"><div class="mon-stat-v" style="color:var(--overdue)">${overdue.length}</div><div class="mon-stat-l">просрочено</div></div>
        <div class="mon-stat"><div class="mon-stat-v">${dueToday.length}</div><div class="mon-stat-l">сегодня срок</div></div>
        <div class="mon-stat"><div class="mon-stat-v">${logs.length}</div><div class="mon-stat-l">логов</div></div>
      </div>
      <div class="mon-section-title">Ветки (открытые задачи)</div>
      ${BRANCH_KEYS.map(k => {
        const count = byBranch[k] || 0;
        const b = BRANCHES[k];
        return `<div class="mon-item" style="border-left-color:${b.color}">
          <span class="k">${b.name}:</span> <span class="v">${count}</span>
        </div>`;
      }).join('')}
      ${(byBranch[''] || 0) > 0 ? `<div class="mon-item" style="border-left-color:var(--branch-none)"><span class="k">без ветки:</span> <span class="v">${byBranch['']}</span></div>` : ''}
      <div class="mon-section-title">Обучение</div>
      <div class="mon-item">
        <div class="mon-section-title">Слова в словаре:</span> <span class="v">${meta.length}</span><br>
        <span class="k">CONFIRMED:</span> <span class="v">${meta.filter(m => m.state === 'CONFIRMED' && !m.userCurated).length}</span> · 
        <span class="k">PROVISIONAL:</span> <span class="v">${meta.filter(m => m.state === 'PROVISIONAL' && !m.userCurated).length}</span> · 
        <span class="k">CANDIDATE:</span> <span class="v">${meta.filter(m => m.state === 'CANDIDATE' && !m.userCurated).length}</span> · 
        <span class="k">OVERRIDE:</span> <span class="v" style="color:#6d28d9">${meta.filter(m => m.userCurated).length}</span><br>
        <span class="k">Evidence записей:</span> <span class="v">${evidence.length}</span>
      </div>
      <div class="mon-section-title">Система</div>
      <div class="mon-item">
        <span class="k">Версия:</span> <span class="v">${APP_VERSION}</span><br>
        <span class="k">БД:</span> <span class="v">${DB.isReady() ? '✓ IndexedDB' : '✗ не инициализирована'}</span><br>
        <span class="k">Диагностика:</span> <span class="v">${state.diagMode ? 'вкл' : 'выкл'}</span><br>
        <span class="k">Время:</span> <span class="v">${new Date().toLocaleString('ru-RU')}</span><br>
        <span class="k">Uptime:</span> <span class="v">${Math.floor(performance.now()/1000)}с</span>
      </div>
    `;
    footer.innerHTML = `
      <button class="monitor-btn primary" id="monExportAll">⬇ Экспорт всего</button>
      <button class="monitor-btn" id="monImportAll">← Импорт</button>
      <button class="monitor-btn danger" id="monReset">🔄 Сброс</button>
      <button class="monitor-btn" id="monRefresh">🔄 Обновить</button>
    `;
    document.getElementById('monExportAll').onclick = () => exportAll();
    document.getElementById('monImportAll').onclick = () => importAll();
    document.getElementById('monReset').onclick = () => resetToDefault();
    document.getElementById('monRefresh').onclick = () => renderTab();
  }

  async function renderNotes(body, footer, seq) {
    const notes = await DB.getAllNotes();
    if (seq !== monitorRenderSeq) return;
    const now = Date.now();
    const active = notes.filter(n => !n.deletedAt).sort((a,b) => b.createdAt - a.createdAt);

    body.innerHTML = `
      <div class="mon-section-title">Все заметки (${active.length})</div>
      ${active.length === 0 ? '<div class="mon-empty">Пусто</div>' : active.map(n => {
        const state = DueStateCalculator.of(n, now);
        const stateColor = isOverdue(state) ? 'var(--overdue)' : state === 'DUE_TODAY' ? 'var(--due)' : 'var(--muted)';
        const b = BRANCHES[n.branch] || { name: '?', color: 'var(--branch-none)' };
        return `<div class="mon-item" style="border-left-color:${b.color}">
          <div style="margin-bottom:4px"><strong>${escapeHtml(n.text)}</strong></div>
          <span class="k">id:</span> <span class="v">${escapeHtml(String(n.id).slice(0,8))}…</span> · 
          <span class="k">ветка:</span> <span class="v">${b.name}</span> · 
          <span class="k">src:</span> <span class="v">${n.branchSource || '?'}</span> · 
          <span class="k">conf:</span> <span class="v">${(n.branchConfidence || 0).toFixed(2)}</span><br>
          ${n.dueAt ? `<span class="k">срок:</span> <span class="v" style="color:${stateColor}">${formatDue(n.dueAt)} [${state}]</span> · ` : ''}
          <span class="k">соз:</span> <span class="v">${new Date(n.createdAt).toLocaleString('ru-RU')}</span>
          ${n.completedAt ? ` · <span class="v" style="color:#047857">✓ ${new Date(n.completedAt).toLocaleTimeString('ru-RU')}</span>` : ''}
          ${n.correctionCount ? ` · <span class="k">corr:</span> <span class="v">${n.correctionCount}</span>` : ''}
        </div>`;
      }).join('')}
    `;
    footer.innerHTML = `
      <button class="monitor-btn primary" id="monExportNotes">⬇ Экспорт заметок</button>
      <button class="monitor-btn" id="monRefresh">🔄 Обновить</button>
    `;
    document.getElementById('monExportNotes').onclick = () => exportNotes();
    document.getElementById('monRefresh').onclick = () => renderTab();
  }

  async function renderLearning(body, footer, seq) {
    const meta = await DB.getAllMeta();
    const evidence = await DB.getAllEvidence();
    if (seq !== monitorRenderSeq) return;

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
            ${isOverride ? `<button class="mon-forget-btn" data-forget-stem="${escapeHtml(m.stem)}" title="Забыть">✕</button>` : ''}
            <br>
            <span class="k">заметок:</span> <span class="v">${m.distinctNotes}</span> · 
            <span class="k">evidence:</span> <span class="v">{${details}}</span>
          </div>`;
        }).join('')}
      `;
    };

    body.innerHTML = `
      <div class="mon-stat-grid">
        <div class="mon-stat"><div class="mon-stat-v">${meta.length}</div><div class="mon-stat-l">слов</div></div>
        <div class="mon-stat"><div class="mon-stat-v">${evidence.length}</div><div class="mon-stat-l">evidence</div></div>
        <div class="mon-stat"><div class="mon-stat-v" style="color:#059669">${confirmed.length}</div><div class="mon-stat-l">CONFIRMED</div></div>
        <div class="mon-stat"><div class="mon-stat-v" style="color:#b45309">${provisional.length}</div><div class="mon-stat-l">PROVISIONAL</div></div>
        <div class="mon-stat"><div class="mon-stat-v" style="color:var(--muted)">${candidate.length}</div><div class="mon-stat-l">CANDIDATE</div></div>
        <div class="mon-stat"><div class="mon-stat-v" style="color:var(--accent)">${confirmed.length + provisional.length}</div><div class="mon-stat-l">Итого обучено</div></div>
      </div>
      <div class="mon-filter">
        ${filterStates.map(f => `<button class="mon-filter-btn ${currentFilter === f ? 'active' : ''}" data-learning-filter="${f}">${f}${f !== 'ALL' ? ` (${meta.filter(m => m.state === f).length})` : ''}</button>`).join('')}
      </div>
      ${currentFilter === 'ALL'
        ? `${renderGroup('Явные правки (override)', overrides, 'user')}${renderGroup('CONFIRMED', confirmed, 'confirmed')}${renderGroup('PROVISIONAL', provisional, 'provisional')}${renderGroup('CANDIDATE', candidate, 'candidate')}`
        : sortedFiltered.length === 0 ? '<div class="mon-empty">Нет записей этого статуса</div>'
          : sortedFiltered.map(m => {
            const evForStem = evidence.filter(e => e.stem === m.stem);
            const details = evForStem.map(e => `${e.branch}:${e.evidence}`).join(', ');
            const tagClass = m.state === 'CONFIRMED' ? 'confirmed' : m.state === 'PROVISIONAL' ? 'provisional' : 'candidate';
            return `<div class="mon-item">
              <span class="tag ${tagClass}">${m.state}</span>
              <strong>${escapeHtml(m.stem)}</strong>
              ${m.userCurated ? '<span class="tag" style="background:rgba(139,92,246,0.15);color:#6d28d9">user</span>' : ''}
              <br>
              <span class="k">заметок:</span> <span class="v">${m.distinctNotes}</span> · 
              <span class="k">evidence:</span> <span class="v">{${details}}</span>
            </div>`;
          }).join('')}
      ${meta.length === 0 ? '<div class="mon-empty">Словарь пуст. Слова появляются после коррекций веток (long-press → сменить ветку).</div>' : ''}
    `;
    footer.innerHTML = `
      <button class="monitor-btn primary" id="monExportLearning">⬇ Экспорт обучения</button>
      <button class="monitor-btn" id="monExportLearningJSONL">⬇ Экспорт JSONL</button>
      <button class="monitor-btn danger" id="monClearLearning">🗑 Очистить обучение</button>
      <button class="monitor-btn" id="monRefresh">🔄 Обновить</button>
    `;

    document.querySelectorAll('[data-learning-filter]').forEach(btn => {
      btn.onclick = () => setFilter(btn.dataset.learningFilter);
    });
    // M3-LEARN: кнопка «Забыть» для override
    document.querySelectorAll('[data-forget-stem]').forEach(btn => {
      btn.onclick = async () => {
        const stem = btn.dataset.forgetStem;
        try {
          const evidence = await DB.getAllEvidence();
          for (const e of evidence.filter(x => x.stem === stem)) {
            await DB.deleteEvidence([e.stem, e.branch]);
          }
          await DB.deleteMeta(stem);
          toast(`Override забыт: ${stem}`);
          renderTab();
        } catch (err) {
          Audit.error('db', err, { action: 'forgetOverride' });
          toast('Ошибка: ' + err.message);
        }
      };
    });
    document.getElementById('monExportLearning').onclick = () => exportLearning();
    document.getElementById('monExportLearningJSONL').onclick = () => exportLearningJSONL();
    document.getElementById('monClearLearning').onclick = async () => {
      if (!confirm('Удалить все данные обучения (evidence + meta)? Заметки останутся.')) return;
      try {
        for (const e of evidence) await DB.deleteEvidence([e.stem, e.branch]);
        for (const m of meta) await DB.deleteMeta(m.stem);
        toast('Обучение очищено');
        renderTab();
      } catch (err) { Audit.error('db', err, { action: 'clearLearning' }); toast('Ошибка: ' + err.message); }
    };
    document.getElementById('monRefresh').onclick = () => renderTab();
  }

  async function renderLogs(body, footer, seq) {
    const logs = await DB.getAllLogs();
    if (seq !== monitorRenderSeq) return;
    const sorted = [...logs].sort((a,b) => b.ts - a.ts);

    const types = typeFilterTypes();
    let filtered = logFilter === 'ALL' ? sorted : sorted.filter(l => l.type === logFilter);
    if (logSearch) {
      const q = logSearch.toLowerCase();
      const strMatch = (v) => (typeof v === 'string' && v.toLowerCase().includes(q)) || String(v || '').toLowerCase().includes(q);
      filtered = filtered.filter(l =>
        strMatch(l.text) ||
        strMatch(l.branch) ||
        strMatch(l.from) ||
        strMatch(l.to) ||
        String(l.noteId).toLowerCase().includes(q)
      );
    }

    body.innerHTML = `
      <input type="text" class="mon-search" id="logSearch" placeholder="Поиск по тексту, ветке, id..." value="${escapeHtml(logSearch)}">
      <div class="mon-filter">
        ${types.map(t => `<button class="mon-filter-btn ${logFilter === t ? 'active' : ''}" data-type="${t}">${t}${t !== 'ALL' ? ` (${sorted.filter(l => l.type === t).length})` : ''}</button>`).join('')}
      </div>
      <div class="mon-section-title">События (${filtered.length}${filtered.length !== sorted.length ? ` из ${sorted.length}` : ''})</div>
      ${filtered.length === 0 ? '<div class="mon-empty">Нет записей</div>' : filtered.slice(0, 200).map(l => {
        const tagClass = typeTagClass(l.type);
        const time = new Date(l.ts).toLocaleString('ru-RU');
        let details = '';
        if (l.type === 'CREATE') details = `<span class="k">текст:</span> <span class="v">${escapeHtml(l.text || '?')}</span> · <span class="k">ветка:</span> <span class="v">${l.branch || '?'}</span>`;
        else if (l.type === 'CORRECT') details = `<span class="k">${l.from} → ${l.to}</span>`;
        else details = `<span class="k">noteId:</span> <span class="v">${escapeHtml(String(l.noteId || '').slice(0,8))}</span>`;
        return `<div class="mon-item">
          <span class="tag ${tagClass}">${l.type}</span>
          <span class="k">${time}</span><br>
          ${details}
        </div>`;
      }).join('')}
      ${filtered.length > 200 ? `<div class="mon-empty">Показаны первые 200 из ${filtered.length}</div>` : ''}
    `;
    footer.innerHTML = `
      <button class="monitor-btn primary" id="monExportLogs">⬇ Экспорт логов</button>
      <button class="monitor-btn primary" id="monDownloadAudit">⬇ Скачать аудит</button>
      <button class="monitor-btn" id="monCopyAudit">📋 Копировать</button>
      <button class="monitor-btn danger" id="monClearLogs">🗑 Очистить логи</button>
      <button class="monitor-btn" id="monRefresh">🔄 Обновить</button>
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
        await downloadJSON(data, 'livenotepad-audit');
        Audit.log({
          type: 'EXPORT_AUDIT', source: 'export', result: 'ok',
          counts: data.counts,
          details: { pending: data.pending, lost: data.lost }
        });
        toast(`Аудит: ${data.counts.events} событий${data.pending ? ` (+${data.pending} в очереди)` : ''}`);
      } catch (e) {
        Audit.error('export', e, { action: 'exportAudit' });
        Audit.log({ type: 'EXPORT_AUDIT', source: 'export', result: 'error', details: { message: (e && (e.message || e.name)) || String(e) } });
        toast('Ошибка выгрузки аудита');
      }
    };
    document.getElementById('monCopyAudit').onclick = async () => {
      let json = '';
      try { json = await Audit.copy(); }
      catch (e) {
        Audit.error('export', e, { action: 'copyAudit' });
        toast('Ошибка аудита');
        return;
      }
      if (navigator.clipboard && typeof navigator.clipboard.writeText === 'function') {
        try {
          await navigator.clipboard.writeText(json);
          Audit.log({ type: 'EXPORT_AUDIT', source: 'export', result: 'ok', details: { method: 'clipboard' } });
          toast('Аудит скопирован');
          return;
        } catch (e) {
          console.error('[audit] clipboard failed:', e);
          Audit.error('export', e, { action: 'copyAuditClipboard' });
        }
      }
      if (typeof navigator.share === 'function') {
        try {
          await navigator.share({ title: 'Живой блокнот — аудит', text: json });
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
      if (!confirm('Удалить все логи? Это действие необратимо.')) return;
      try {
        await DB.clearLogs();
        toast('Логи очищены');
        renderTab();
      } catch (err) { Audit.error('db', err, { action: 'clearLogs' }); toast('Ошибка: ' + err.message); }
    };
    document.getElementById('monRefresh').onclick = () => renderTab();
  }

  const renderBackups = async (body, footer) => {
    const backups = await DB.listBackups();

    body.innerHTML = `
      <div class="mon-section-title">Резервные копии (${backups.length})</div>
      ${backups.length === 0 ? '<div class="mon-empty">Нет резервных копий</div>' : backups.map(b => {
        const date = new Date(b.exportedAt).toLocaleString('ru-RU');
        const noteCount = (b.notes || []).length;
        return `<div class="mon-backup-item">
          <div class="mon-backup-meta">
            <span class="k">Дата:</span> <span class="v">${escapeHtml(date)}</span> ·
            <span class="k">Причина:</span> <span class="v">${escapeHtml(b.reason || 'manual')}</span> ·
            <span class="k">Заметок:</span> <span class="v">${noteCount}</span> · Стикеров: ${b.stickers?.length??'—'}
          </div>
          <div class="mon-backup-actions">
            <button class="monitor-btn primary" data-restore-id="${escapeHtml(String(b.id))}">Восстановить</button>
            <button class="monitor-btn danger" data-delete-id="${escapeHtml(String(b.id))}">Удалить</button>
          </div>
        </div>`;
      }).join('')}
    `;

    footer.innerHTML = `
      <button class="monitor-btn primary" id="monCreateBackup">📦 Создать копию</button>
      <button class="monitor-btn danger" id="monReplaceAll">⚠ Заменить всё</button>
      <button class="monitor-btn danger" id="monResetAll">🔄 Сбросить всё</button>
      <button class="monitor-btn" id="monRefresh">🔄 Обновить</button>
    `;

    document.getElementById('monCreateBackup').onclick = async () => {
      try {
        const backupId = await DB.createBackup('manual');
        Audit.log({ type: 'BACKUP', source: 'ui', result: 'ok', backupId, reason: 'manual' });
        toast('Резервная копия создана');
        renderTab();
      } catch (err) { Audit.error('db', err, { action: 'createBackup' }); toast('Ошибка: ' + err.message); }
    };

    document.getElementById('monReplaceAll').onclick = async () => {
      if (!confirm('Вы уверены? Все текущие данные будут заменены. Резервная копия будет создана автоматически.')) return;
      if (!confirm('Это действие необратимо. Продолжить?')) return;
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
            toast('Ошибка разбора файла: ' + (err.message || String(err)));
            return;
          }
          // Валидация с помощью import-модуля
          const { validateImport } = await import('./import.js');
          let importContent, importCounts;
          const manifestValidation = validateExport(data);
          if (manifestValidation.errors.length > 0) {
            toast('Импорт отклонён: ' + manifestValidation.errors[0]);
            return;
          }
          if (data.formatVersion !== 4 || data.mode !== 'full' || manifestValidation.warnings.length > 0) {
            toast('Импорт отклонён: требуется полный формат 4 без предупреждений схемы');
            return;
          }
          if (!data.counts || typeof data.counts !== 'object' || !['notes','evidence','meta','logs'].every(k => Number.isInteger(data.counts[k]) && data.counts[k] >= 0)) {
            toast('Импорт отклонён: требуются все 4 счётчика');
            return;
          }
          const val = validateImport(data);
          if (val.errors.length > 0) {
            toast('Импорт отклонён: ' + val.errors[0]);
            return;
          }
          importContent = val.content;
          importCounts = val.counts;
          if (!importContent) {
            toast('Нет данных для импорта');
            return;
          }
          const plan = {
            notes: sanitizeNotes(importContent.notes || [], { branchKeys: BRANCH_KEYS }),
            word_evidence: importContent.word_evidence || [],
            word_meta: importContent.word_meta || [],
            training_log: importContent.training_log || []
          };
          try {
            await withStickers(manifestValidation.content.stickers,()=>DB.replaceAll(plan));
            stickers.reload();
            Audit.log({ ts: Date.now(), type: 'IMPORT', mode: 'replace', source: 'ui', result: 'ok', backupId, details: { message: 'replace-all import' } });
            await loadNotes();
            await render();
            renderTab();
            toast('Данные заменены');
          } catch (err) {
            Audit.error('db', err, { action: 'replaceAllApply' });
            toast('Ошибка замены: ' + err.message);
          }
        };
        input.click();
      } catch (err) { Audit.error('db', err, { action: 'replaceAllBackup' }); toast('Ошибка: ' + err.message); }
    };

    document.getElementById('monResetAll').onclick = async () => {
      if (!confirm('Сбросить все данные к начальному состоянию? Все заметки, обучение и логи будут удалены.')) return;
      const confirmWord = prompt('Введите слово "СБРОС" для подтверждения:');
      if (confirmWord !== 'СБРОС') {
        toast('Сброс отменён');
        return;
      }
      try {
        const backupId = await DB.createBackup('reset');
        await withStickers([],()=>DB.clearAll());
        stickers.reload();
        state.notes = [];
        const seeds = ['позвонить маме до 20', 'купить молока', 'дочитать отчёт завтра в 11', 'записаться к зубу в пятницу', 'подкачай шины'];
        for (const text of seeds) {
          try { await addNote(text); }
          catch (e) { console.error('seed note error:', e); Audit.error('note', e, { action: 'resetSeed' }); }
        }
        Audit.log({ ts: Date.now(), type: 'RESET', source: 'ui', result: 'ok', backupId });
        toast('Сброс выполнен');
        renderTab();
      } catch (err) {
        Audit.error('db', err, { action: 'resetToDefault' });
        toast('Ошибка сброса: ' + err.message);
      }
    };

    // Восстановление бэкапа
    body.querySelectorAll('[data-restore-id]').forEach(btn => {
      btn.onclick = async () => {
        const id = Number(btn.dataset.restoreId);
        if (!confirm('Восстановить данные из этой резервной копии? Текущие данные будут заменены.')) return;
        if (!confirm('Это действие необратимо. Продолжить?')) return;
        try {
          await DB.restoreBackup(id);
          stickers.reload();
          Audit.log({ ts: Date.now(), type: 'RESTORE_BACKUP', source: 'ui', result: 'ok', backupId: id });
          await loadNotes();
          await render();
          toast('Бэкап восстановлен');
          renderTab();
        } catch (err) { Audit.error('db', err, { action: 'restoreBackup' }); toast('Ошибка: ' + err.message); }
      };
    });

    // Удаление бэкапа
    body.querySelectorAll('[data-delete-id]').forEach(btn => {
      btn.onclick = async () => {
        const id = Number(btn.dataset.deleteId);
        if (!confirm('Удалить эту резервную копию?')) return;
        try {
          await DB.deleteBackup(id);
          Audit.log({ ts: Date.now(), type: 'DELETE_BACKUP', source: 'ui', result: 'ok', backupId: id });
          toast('Бэкап удалён');
          renderTab();
        } catch (err) { Audit.error('db', err, { action: 'deleteBackup' }); toast('Ошибка: ' + err.message); }
      };
    });
  }
  const downloadJSON = async (data, filename, ext = 'json') => {
    const json = ext === 'jsonl' ? data : JSON.stringify(data, null, 2);
    if (window.Capacitor?.getPlatform?.() === 'android') {
      const name = filename + '-' + new Date().toISOString().replace(/[:.]/g, '-') + '.' + ext;
      return window.Capacitor.Plugins.NotebookFiles.save({ name, json });
    }
    const blob = new Blob([json], { type: 'application/' + ext });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    const stamp = new Date().toISOString().replace(/[:.]/g, '-').slice(0, 19);
    a.href = url;
    a.download = `${filename}-${stamp}.${ext}`;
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
      wrap.innerHTML = '<div class="mon-section-title">Аудит JSON — выделите и скопируйте</div><textarea class="audit-json" id="auditJsonText" readonly></textarea>';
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
      await downloadJSON(data, 'livenotepad-full');
      Audit.log({ type: 'EXPORT', source: 'export', result: 'ok', counts: { notes: data.counts.notes, evidence: data.counts.evidence, meta: data.counts.meta, logs: data.counts.logs }, mode: 'all' });
      toast('Полный экспорт сохранён');
    } catch (e) { Audit.error('export', e, { action: 'exportAll' }); toast('Ошибка: ' + e.message); }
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
        toast('Ошибка импорта: ' + safeError(err));
        return;
      }

      // Валидация манифеста (формат 4)
      let importContent;
      let importCounts;
      const manifestValidation = validateExport(data);
      if (manifestValidation.errors.length > 0) {
        if (data.formatVersion===4 || data.data?.stickers!==undefined) {
          toast('Импорт отклонён: '+manifestValidation.errors[0]);
          return;
        }
        const val = validateImport(data);
        if (val.errors.length > 0) {
          Audit.log({ type: 'IMPORT', source: 'ui', result: 'error', mode: 'merge', details: { message: val.errors[0], errors: val.errors.slice(0, 10) } });
          toast('Импорт отклонён: ' + val.errors[0]);
          return;
        }
        importContent = val.content;
        importCounts = val.counts;
        // checksum для легаси-файлов не проверяем
      } else {
        importContent = manifestValidation.content;
        importCounts = manifestValidation.counts;

        // Проверка checksum
        const exportId = data.exportId;
        if (data.checksum !== undefined && manifestValidation.warnings.some(w => w.includes('checksum') && w.includes('не совпадает'))) {
          if (!confirm('Предупреждение: checksum файла не совпадает. Данные могли быть повреждены.\n\nИмпортировать без проверки (только объединить)?')) return;
        }
        if (data.checksum === undefined && manifestValidation.warnings.some(w => w.includes('checksum') && w.includes('отсутствует'))) {
          if (!confirm('Файл не содержит checksum (целостность не подтверждена).\n\nПродолжить импорт?')) return;
        }
      }

      // Объединяем warnings из обоих валидаторов
      let allWarnings = manifestValidation.errors.length === 0 ? manifestValidation.warnings : [];
      if (manifestValidation.errors.length > 0) {
        const val = validateImport(data);
        allWarnings = val.warnings;
      }
      if (allWarnings.length > 0) {
        if (!confirm('Предупреждения импорта:\n' + allWarnings.join('\n') + '\n\nПродолжить?')) return;
      }

      // Вычисляем fileHash для IMPORT события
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
        const summary = `Слияние без удаления:\n`
          + (importContent.stickers ? `стикеров в файле: ${importContent.stickers.length} (при совпадении остаются местные)\n` : '')
          + `заметки: +${plan.stats.notesAdded}, обновится ${plan.stats.notesUpdated}\n`
          + `evidence: +${plan.stats.evidenceAdded}, обновится ${plan.stats.evidenceUpdated}\n`
          + `meta пересчитано: ${plan.stats.metaRecomputed}\n`
          + `логов: +${plan.stats.logsAdded}\n\nПродолжить?`;
        if (!confirm(summary)) return;
      } catch (err) {
        toast('Ошибка импорта: ' + safeError(err));
        logImportError(err);
        return;
      }

      plan.logs.push(Audit.event({ ts: Date.now(), type: 'IMPORT', mode: 'merge', source: 'ui', result: 'ok', counts: plan.stats, fileHash, exportId: data.exportId || undefined }));
      try {
        await withStickers(importContent.stickers,()=>DB.mergeAll(plan),true);
        stickers.reload();
      } catch (err) {
        toast('Ошибка импорта: ' + safeError(err));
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
        toast('Импорт применён, но экран не обновился');
        return;
      }
      toast('Импорт завершён');
    };
    input.click();
  }

  const resetToDefault = async () => {
    if (!confirm('Сбросить все данные к начальному состоянию? Все заметки, обучение и логи будут удалены.')) return;
    const confirmWord = prompt('Введите слово "СБРОС" для подтверждения:');
    if (confirmWord !== 'СБРОС') {
      toast('Сброс отменён');
      return;
    }
    try {
      const backupId = await DB.createBackup('reset');
      await withStickers([],()=>DB.clearAll());
      stickers.reload();
      state.notes = [];
      
      // Загружаем seed-заметки
      const seeds = ['позвонить маме до 20', 'купить молока', 'дочитать отчёт завтра в 11', 'записаться к зубу в пятницу', 'подкачай шины'];
      for (const text of seeds) {
        try { await addNote(text); }
        catch (e) { console.error('seed note error:', e); Audit.error('note', e, { action: 'resetSeed' }); }
      }
      
      Audit.log({ ts: Date.now(), type: 'RESET', source: 'ui', result: 'ok', backupId });
      toast('Сброс выполнен');
      renderTab();
    } catch (err) {
      Audit.error('db', err, { action: 'resetToDefault' });
      toast('Ошибка сброса: ' + err.message);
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
      await downloadJSON(data, 'livenotepad-notes');
      Audit.log({ type: 'EXPORT', source: 'export', result: 'ok', counts: { notes: data.counts.notes }, mode: 'notes' });
      toast(`Экспортировано ${data.counts.notes} заметок`);
    } catch (e) { Audit.error('export', e, { action: 'exportNotes' }); toast('Ошибка: ' + e.message); }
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
      await downloadJSON(data, 'livenotepad-learning');
      Audit.log({ type: 'EXPORT', source: 'export', result: 'ok', counts: { evidence: data.counts.evidence, meta: data.counts.meta }, mode: 'learning' });
      toast('Обучение экспортировано');
    } catch (e) { Audit.error('export', e, { action: 'exportLearning' }); toast('Ошибка: ' + e.message); }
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
      await downloadJSON(lines, 'livenotepad-learning-jsonl', 'jsonl');
      Audit.log({ type: 'EXPORT', source: 'export', result: 'ok', counts: { evidence: evidence.length, meta: meta.length }, mode: 'jsonl' });
      toast(`JSONL экспортирован: ${evidence.length} строк`);
    } catch (e) { Audit.error('export', e, { action: 'exportLearningJSONL' }); toast('Ошибка: ' + e.message); }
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
      await downloadJSON(data, 'livenotepad-logs');
      Audit.log({ type: 'EXPORT', source: 'export', result: 'ok', counts: { logs: data.counts.logs }, mode: 'logs' });
      toast(`Экспортировано ${data.counts.logs} записей`);
    } catch (e) { Audit.error('export', e, { action: 'exportLogs' }); toast('Ошибка: ' + e.message); }
  }

  async function renderSettings(body, footer, seq) {
    if (seq !== monitorRenderSeq) return;
    const prefs = getPrefsStatus();
    Audit.log({ type: 'UI', details: { action: 'settingsOpen' } });

    body.innerHTML = `
      <div class="mon-section-title">Настройки</div>
            <div class="mon-item">
              <span class="k">Версия приложения:</span> <span class="v" id="appVersion" style="cursor:pointer" onclick="window.handleVersionTap()">${APP_VERSION}</span>
            </div>
            <div class="mon-item" id="prefsStatus">
              <span class="k">Хранилище настроек</span> <span class="v">${escapeHtml(prefs.backend)}</span> · ${prefs.error ? escapeHtml(prefs.error) : "Ошибок записи нет"}
            </div>
            <div class="setting-row">
              <label for="moodBiasSlider" class="setting-label">Характер листа</label>
              <input
                id="moodBiasSlider"
                type="range"
                min="-1" max="1" step="0.1"
                value="0"
                aria-label="Характер листа"
              >
              <span id="moodBiasLabel" class="setting-value">Авто</span>
            </div>
            <div class="setting-row" style="flex-wrap:wrap;gap:6px">
              <span class="setting-label">Палитра акцента</span>
              ${Object.entries(PALETTES).map(([key, p]) => `<button class="monitor-btn" type="button" data-palette="${key}" style="${state.palette === key ? 'outline:2px solid var(--accent);outline-offset:2px;' : ''}">${p.name}</button>`).join('')}
            </div>
            <div class="setting-row" style="flex-wrap:wrap;gap:6px">
              <span class="setting-label">Хранитель</span>
              <button class="monitor-btn" type="button" data-guardian="off" style="${state.guardian === 'off' ? 'outline:2px solid var(--accent);outline-offset:2px;' : ''}">Выключен</button>
              ${Object.entries(GUARDIANS).map(([key, g]) => `<button class="monitor-btn" type="button" data-guardian="${key}" style="${state.guardian === key ? 'outline:2px solid var(--accent);outline-offset:2px;' : ''}">${g.emoji} ${g.name}</button>`).join('')}
            </div>
          `;

    const diagLabel = state.diagMode ? 'выключить' : 'включить';
    footer.innerHTML = `
      <button class="monitor-btn ${state.diagMode ? 'danger' : 'primary'}" id="monToggleDiagnostics">🩺 Диагностика · ${diagLabel}</button>
      <button class="monitor-btn" id="monToggleDarkTheme">🌙 Тёмная тема</button>
      <button class="monitor-btn" id="monRefresh">🔄 Обновить</button>
    `;

    document.getElementById('monToggleDiagnostics').onclick = () => {
      setDiagnostics(!state.diagMode);
      toast(`Диагностика ${state.diagMode ? 'включена' : 'выключена'}`);
      renderTab();
    };

    document.getElementById('monToggleDarkTheme').onclick = () => {
      togglePaperNight();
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

        document.querySelectorAll('[data-palette]').forEach(btn => {
          btn.onclick = () => {
            const key = btn.dataset.palette;
            if (!Object.prototype.hasOwnProperty.call(PALETTES, key)) return;
            state.palette = key;
            persistPalette(key);
            applyPalette();
            render();
            renderTab();
            toast(`Палитра: ${PALETTES[key].name}`);
          };
        });

        document.querySelectorAll('[data-guardian]').forEach(btn => {
          btn.onclick = () => {
            const key = btn.dataset.guardian;
            chooseGuardian(key);
            renderTab();
            toast(key==='off'?'Хранитель выключен':`Хранитель: ${GUARDIANS[key].name}`);
          };
        });
      }

      return { open, close, setTab, renderTab };
})();

typeof document !== 'undefined' && document.getElementById('monitorClose').addEventListener('click', () => Monitor.close());
typeof document !== 'undefined' && document.getElementById('monitorBackdrop').addEventListener('click', (e) => {
  if (e.target.id === 'monitorBackdrop') Monitor.close();
});
typeof document !== 'undefined' && document.querySelectorAll('.monitor-tab').forEach(tab => {
  tab.addEventListener('click', () => {
    Monitor.setTab(tab.dataset.tab);
  });
});

// ── Смена дня: полночь и возврат в приложение ──────────────────────────────
let lastDay = startOfDay(Date.now());
let midnightTimer = null;
let stickers;
function paintLiveStickers() {
  if (!stickers) return;
  document.querySelectorAll('#list .paper-slip').forEach(b=>b.remove());
  for (const row of document.querySelectorAll('#list [data-id]:not(.deleted)')) {
    const s=stickers.get('note:'+row.dataset.id);
    const body=row.querySelector('.note-text');
    if (!s || !body) continue;
    body.insertAdjacentHTML('afterend',stickers.badge('note:'+row.dataset.id));
    const button=body.nextElementSibling;
    for (const name of ['touchstart','touchmove','touchend','mousedown','mouseup','contextmenu','click']) {
      button.addEventListener(name,e=>e.stopPropagation());
    }
    button.onclick=()=>stickers.editNote(row.dataset.id);
  }
}
let refreshOpenHistory = null;

async function onDayRollover(showToast = false) {
  const today = startOfDay(Date.now());
  if (today === lastDay) return false;
  const previous = lastDay;
  lastDay = today;
  try {
    await render();
    refreshOpenHistory?.();
  } catch (error) {
    if (lastDay === today) lastDay = previous;
    throw error;
  }
  if (showToast) toast('Новый лист');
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
    if (!rolled && !document.documentElement.hasAttribute('data-marking')) await render();
  } catch (e) { console.error('render tick:', e); Audit.error('render', e, { action: 'renderTick' }); }
}, 60000) : null;

async function onResume() {
  try {
    if (!await onDayRollover(false)) await render();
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

if (typeof document !== 'undefined') {
  const dialog = document.getElementById('historySheet');
  const search = document.getElementById('historySearch');
  const rows = document.getElementById('historyRows');
  const clock = new Intl.DateTimeFormat('ru-RU',{hour:'2-digit',minute:'2-digit'});
  const dates = document.getElementById('archiveDates');
  const calendar = document.getElementById('archiveCalendar');
  const branches = document.getElementById('archiveBranches');
  const filters = document.getElementById('archiveFilters');
  stickers=mountStickers({
    inFlow:()=>flow,
    notes:()=>state.notes,
    changed:()=>{
      if (dialog.open) showHistory(true);
      paintLiveStickers();
    },
    navigate:key=>{
      panel(null);
      recent = false;
      search.value=branch=filter='';
      selectedDay=selectedMonth=null;
      flow=false;
      if (key.startsWith('branch:')) branch=key.slice(7);
      if (key.startsWith('month:')) {selectedMonth=stampOf(key);flow=selectedMonth>monthOf(Date.now());}
      if (key.startsWith('day:')) {
        selectedDay=stampOf(key); flow=selectedDay>startOfDay(Date.now());
        selectedMonth=monthOf(selectedDay);
      }
      if (key.startsWith('note:')) {
        const id=key.slice(5);
        const group=[...dayIndex(state.notes,Date.now()).history].sort(([a],[b])=>b-a).map(([day,rs])=>({day,notes:rs.map(r=>r.note)})).find(g=>g.notes.some(n=>n.id===id));
        if (!group) {
          const note=state.notes.find(n=>n.id===id);
          if (note) { dialog.close(); switchSheetTo(note.branch??null,id); }
          return;
        }
        selectedDay=group.day;
        selectedMonth=monthOf(group.day);
        limit=Math.max(pageSize,group.notes.findIndex(n=>n.id===id)+1);
        showHistory(true);
        const row=rows.querySelector('[data-history-id="'+CSS.escape(id)+'"]');
        if (row) {
          row.classList.add('slip-found');
          row.scrollIntoView({block:'center'});
          row.querySelector('.paper-slip')?.focus({preventScroll:true});
          stickers.editNote(id,'archive');
        }
        return;
      }
      showHistory();
    }
  });
  document.getElementById('liftSticker').onclick=()=>stickers.fresh();
  installDrag(document,{
    hit:(x,y)=>{
      document.querySelector('.slip-over')?.classList.remove('slip-over');
      const target=document.elementFromPoint(x,y);
      const tray=target?.closest('#liftSticker,#allStickers,#newSticker,#mainStickers');
      if (tray) {
        tray.classList.add('slip-over');
        return 'tray';
      }
      const row=target?.closest('#list [data-id]:not(.deleted),[data-history-id]');
      if (!row) return null;
      row.classList.add('slip-over');
      return 'note:'+(row.dataset.historyId||row.dataset.id);
    },
    drop:(id,key)=>{
      if (stickers.drop(id,key) && key==='tray' && !dialog.open) toast('Стикер снят · Картотека → Стикеры');
    }
  });
  rows.addEventListener('click',e=>{
    const slip=e.target.closest('.attach-slip,.paper-slip');
    if (slip) stickers.editNote(slip.closest('[data-history-id]').dataset.historyId,flow?'flow':'archive');
  });
  const monthLabels = ['Янв','Фев','Мар','Апр','Май','Июн','Июл','Авг','Сен','Окт','Ноя','Дек'];
  const monthName = new Intl.DateTimeFormat('ru-RU',{month:'long',year:'numeric'});
  const pageSize = 30;
  let branch = '', filter = '', selectedMonth = null, selectedDay = null, limit = pageSize;
  let recent = false, flow=false;
  const jumpTo=day=>{
    panel(null);
    selectedDay=startOfDay(day);
    selectedMonth=monthOf(day);
    recent=false;
    if(selectedDay!==startOfDay(Date.now())) flow=selectedDay>startOfDay(Date.now());
    showHistory();
  };
  const localDate=day=>new Date(day).toLocaleDateString('ru-RU',{day:'2-digit',month:'2-digit',year:'numeric'});
  const modes=document.getElementById('archiveModes');
  dialog.addEventListener('click',e=>{
    const op=e.target.dataset.mode;
    if (!op) return;
    const day=selectedDay??selectedMonth??startOfDay(Date.now());
    if(op==='flow'||op==='history'){
      flow=op==='flow';
      jumpTo(Date.now());
    }
    if(op==='today') jumpTo(Date.now());
    if(op==='back'||op==='forward') {
      jumpTo(shiftMonth(day,op==='back'?-1:1));
      panel(datePanel);
    }
  });
  const picker=document.getElementById('archivePicker');
  picker.onchange=()=>{if(picker.value) jumpTo(new Date(picker.value+'T12:00').getTime());};
  const week = document.getElementById('archiveWeek');
  const toggle = document.getElementById('archiveToggle');
  const older = document.getElementById('archiveOlder');
  const newer = document.getElementById('archiveNewer');
  const compact = window.matchMedia('(max-width:760px), (max-height:540px) and (max-width:1100px)');
  const phone = dialog.querySelector('#archivePhone');
  const scrollArea = dialog.querySelector('#archiveScroll');
  const datePanel = dialog.querySelector('#archiveDatePanel');
  const searchPanel = dialog.querySelector('#archiveSearchPanel');
  const find = dialog.querySelector('#archiveFind');
  const positions = new Map();
  let scroller = rows;
  function panel(open) {
    if (!compact.matches) return;
    datePanel.hidden = open !== datePanel;
    searchPanel.hidden = open !== searchPanel;
    find.textContent = searchPanel.hidden ? 'Поиск и фильтры' : 'К записям';
    toggle.setAttribute('aria-expanded', String(!datePanel.hidden));
    find.setAttribute('aria-expanded', String(!searchPanel.hidden));
    scrollArea.scrollTop = 0;
    if (!searchPanel.hidden) search.focus({preventScroll:true});
    if (!datePanel.hidden && dates.firstChild) revealMonth();
  }
  function arrangeArchive() {
    const mobile = compact.matches;
    const offset = scroller.scrollTop;
    phone.hidden = scrollArea.hidden = !mobile;
    dialog.classList.toggle('compact', mobile);
    scroller = mobile ? scrollArea : rows;
    if (mobile) {
      const move = (target, ...nodes) => {
        for (const node of nodes) {
          const slot = document.createComment(node.id);
          positions.set(node,slot);
          node.replaceWith(slot);
          target.append(node);
        }
      };
      move(phone.querySelector('.archive-top'),modes,dialog.querySelector('#allStickers'),dialog.querySelector('#closeHistory'));
      move(datePanel.querySelector('.archive-select'),modes.querySelector('[data-mode=back]'),picker,modes.querySelector('[data-mode=forward]'),modes.querySelector('[data-mode=today]'));
      move(datePanel,week,dates,calendar,dialog.querySelector('#newSticker'));
      move(searchPanel,dialog.querySelector('#archiveToolbar'),filters,branches);
      move(scrollArea,dialog.querySelector('#historyCount'),rows);
      const nav = phone.querySelector('.archive-nav');
      move(nav,older,toggle,newer);
      nav.append(find);
      toggle.setAttribute('aria-controls',datePanel.id);
      panel(null);
    } else {
      for (const [node,slot] of positions) slot.replaceWith(node);
      positions.clear();
      toggle.setAttribute('aria-controls',calendar.id);
      toggle.textContent = 'Календарь и стикеры';
      toggle.removeAttribute('aria-label');
    }
    if (dialog.open) showHistory(true);
    scroller.scrollTop = offset;
  }
  compact.addEventListener('change',arrangeArchive);
  arrangeArchive();
  find.onclick = () => panel(searchPanel.hidden ? searchPanel : null);
  dialog.addEventListener('cancel',e=>{
    if (compact.matches && (!datePanel.hidden || !searchPanel.hidden)) {
      e.preventDefault();
      panel(null);
    }
  });
  const monthOf = ms => {
    const d = new Date(ms);
    return new Date(d.getFullYear(),d.getMonth(),1).getTime();
  };
  function tab(key,value,label,active,disabled = false) {
    return `<button type="button" data-${key}="${value}" aria-pressed="${active}" ${disabled?'disabled':''}>${label}</button>`;
  }
  function drawCalendar(groups,now) {
    const months = [...new Set(groups.map(g => monthOf(g.day)))];
    const visible = selectedMonth ?? months[0] ?? monthOf(now);
    stickers.refresh({day:selectedDay,month:visible,branch});
    const year = new Date(visible).getFullYear();
    const month = new Date(visible).getMonth();
    const years = [...new Set([year,year-1,year+1,...months.map(t => new Date(t).getFullYear())])].sort((a,b)=>b-a);
    dates.innerHTML = '<div class="archive-line"><select id="archiveYear" aria-label="Год">'+years.map(y =>
      `<option ${year===y?'selected':''}>${y}</option>`).join('')+'</select>'+
      tab('period','all','Все даты',!recent && selectedMonth===null)+'</div><div class="archive-months">'+monthLabels.map((label,i)=>{
        const ms = new Date(year,i,1).getTime();
        return tab('period',ms,label+stickers.pin(dateKey(ms,true)),ms===visible,false);
      }).join('')+'</div>';
    dates.querySelector('select').onchange = e => {
      recent = false;
      calendar.classList.add('expanded');
      jumpTo(shiftMonth(selectedDay??visible,12*(Number(e.target.value)-year)));
    };
    document.getElementById('monthGrid').innerHTML = '<div class="archive-line"><strong>'+monthName.format(visible)+'</strong></div><div class="archive-grid">'+
      ['Пн','Вт','Ср','Чт','Пт','Сб','Вс'].map(d=>'<span>'+d+'</span>').join('')+
      archiveMonth(groups,year,month).map(cell=>{
        if (!cell) return '<span></span>';
        const {day,count} = cell;
        return `<button type="button" data-date="${day}" aria-pressed="${day===selectedDay}" title="${formatDate(day)} · записей ${count}" >${new Date(day).getDate()}${stickers.pin(dateKey(day))}${count?'<i style="opacity:'+Math.min(1,0.25+count/10)+'"></i>':''}</button>`;
      }).join('')+'</div>';
  }
  function revealMonth() {
    const strip = dates.querySelector('.archive-months');
    const active = strip.querySelector('[aria-pressed=true]');
    if (active && strip.scrollWidth>strip.clientWidth) {
      strip.scrollLeft += active.getBoundingClientRect().left-strip.getBoundingClientRect().left-(strip.clientWidth-active.offsetWidth)/2;
    }
  }
  window.addEventListener('resize', () => { if (dialog.open) revealMonth(); });
  function showHistory(more = false) {
    if (more !== true) limit = pageSize;
    const now = Date.now();
    const today = startOfDay(now);
    const query=search.value.trim().toLocaleLowerCase('ru');
    const source=state.notes.filter(n=>{
      const papers=stickers.stack('note:'+n.id);
      if(filter==='star' && !(n.importance>0) || filter==='ink'&&!hasInk(n) || filter==='sticker'&&!papers.length) return false;
      return !query || [n.text, ...papers.map(p=>p.label)].some(t=>String(t).toLocaleLowerCase('ru').includes(query));
    });
    const index=dayIndex(source,now);
    const all=Array.from(flow?index.flow:index.history,([day,entries])=>({day,notes:flow?[...entries].sort((a,b)=>a.dueAt-b.dueAt):entries.map(r=>r.note)}))
      .sort((a,b)=>flow?a.day-b.day:b.day-a.day);
    const filtered=branch?dayIndex(source.filter(n=>n.branch===branch),now):index;
    const selected=selectedDay??selectedMonth??today;
    picker.value=dateKey(selected).slice(4);
    modes.querySelector('[data-mode=history]').setAttribute('aria-pressed',String(!flow));
    modes.querySelector('[data-mode=flow]').setAttribute('aria-pressed',String(flow));
    week.textContent=flow?'7 дней вперёд':'Последние 7 дней';
    const byBranch = new Map();
    let total = 0;
    const matching = [];
    for (const group of all) {
      total += group.notes.length;
      for (const note of group.notes) byBranch.set(note.branch,(byBranch.get(note.branch)||0)+1);
      const notes = branch ? group.notes.filter(n=>n.branch===branch) : group.notes;
      if (notes.length) matching.push({day:group.day,notes});
    }
    const grid=new Map([...filtered.history,...filtered.flow]);
    if(!flow&&filtered.history.has(today)) grid.set(today,filtered.history.get(today));
    drawCalendar([...grid].map(([day,notes])=>({day,notes})),now);
    if (dialog.open) revealMonth();
    branches.innerHTML = tab('topic','','Все <small>'+total+'</small>',!branch)+Object.entries(BRANCHES).map(([key,b]) =>
      tab('topic',key,'<span class="branch-label branch-label-'+key+'">'+escapeHtml(b.name)+'</span> <small>'+(byBranch.get(key)||0)+'</small>'+stickers.pin('branch:'+key),key===branch)).join('');
    filters.innerHTML = tab('kind','','Все',!filter)+tab('kind','star','<span class="priority-star">★</span> Важные',filter==='star')+tab('kind','ink','Выделенные',filter==='ink')+tab('kind','sticker','Стикеры',filter==='sticker');
    older.disabled=newer.disabled=false;
    older.onclick=()=>jumpTo(addDays(selected,-1));
    newer.onclick=()=>jumpTo(addDays(selected,1));
    week.setAttribute('aria-pressed',String(recent));
    toggle.setAttribute('aria-expanded',String(compact.matches ? !datePanel.hidden : calendar.classList.contains('expanded')));
    const start=recent?(flow?today:addDays(today,-6)):selectedDay??selectedMonth??-Infinity;
    const end=recent?(flow?addDays(today,6):today):selectedDay??(selectedMonth===null?Infinity:addDays(shiftMonth(selectedMonth,1),-1));
    const groups=matching.filter(g=>g.day>=start && g.day<=end);
    const stat=periodStats(filtered,start,end,{openOnly:true});

    const scope=recent?week.textContent:selectedDay!==null?localDate(selectedDay):selectedMonth!==null?monthName.format(selectedMonth):'Все даты';
    if (compact.matches) {
      toggle.textContent = scope;
      toggle.setAttribute('aria-label','Календарь · '+scope);
      find.classList.toggle('filtered',Boolean(query || branch || filter));
    }
    document.getElementById('historyCount').textContent=(compact.matches?'':scope+' · ')+(flow?'По сроку '+stat.planned+' · Веток '+new Set(groups.flatMap(g=>g.notes.map(n=>n.branch))).size:
      'Записей '+new Set(groups.flatMap(g=>g.notes.map(n=>n.id))).size+' · Внесено '+stat.created+' · Закрыто '+stat.closed)+' · План '+stat.planned;
    if(flow && selectedDay===today) {
      if(filtered.overdue.length) groups.push({day:today,notes:filtered.overdue,extra:'Прошлые сроки'});
      if(filtered.undated.length) groups.push({day:today,notes:filtered.undated,extra:'Без срока'});
    }
    if(flow) {
      const clustered=[];
      for(const group of groups){
        if(group.extra){clustered.push(group);continue;}
        const buckets=new Map();
        for(const n of group.notes){
          const key=n.branch||'';
          if(!buckets.has(key)) buckets.set(key,[]);
          buckets.get(key).push(n);
        }
        for(const [id,notes] of buckets) clustered.push({day:group.day,notes,extra:localDate(group.day)+' · '+(BRANCHES[id]?.name||'Без ветки')});
      }
      groups.splice(0,groups.length,...clustered);
    }
    const renderedCount=groups.reduce((n,g)=>n+g.notes.length,0);
    let left = limit;
    const scroll = more === true ? scroller.scrollTop : 0;
    const sections = [];
    for (const {day,notes,extra} of groups) {
      if (!left) break;
      const heading = extra?escapeHtml(extra)+' · '+notes.length:localDate(day);
      const batch = notes.slice(0,left);
      left -= batch.length;
      const items = batch.map(n => {
        const names={created:'Внесено',closed:'Закрыто',reopened:'Возвращено'};
        const events=filtered.history.get(day)?.find(r=>r.note.id===n.id)?.events??[];
        const status=flow?(n.dueAt!=null?formatDue(n.dueAt):'Без срока'):
          events.map(f=>names[f.kind]+' '+clock.format(f.at)).join(' · ');
        return '<div class="past-note" data-history-id="'+escapeHtml(n.id)+'">'+stickers.badge('note:'+n.id,!flow)+'<small>'+escapeHtml(status)+'</small>'+paperRow(n)+'</div>';
      }).join('');
      const tag = stickers.get(dateKey(day));
      const dayButton = `<button type="button" data-day-slip="${day}" class="day-slip${tag?' marked-day':''}" style="--tag:${tag?stickers.color(tag):'transparent'}">${tag?escapeHtml(tag.label):'＋ На лист'}</button>`;
      sections.push(`<section><h3>${heading}${dayButton}</h3>${items}</section>`);
    }
    rows.innerHTML = (sections.join('')||'<p>На этот день записей нет</p>')+(renderedCount>limit ? '<button type="button" id="archiveMore">Ещё '+Math.min(pageSize,renderedCount-limit)+' из '+(renderedCount-limit)+'</button>' : '');
    scroller.scrollTop = scroll;
  }
  toggle.onclick = () => {
    if (compact.matches) return panel(datePanel.hidden ? datePanel : null);
    toggle.setAttribute('aria-expanded',String(calendar.classList.toggle('expanded')));
  };
  week.onclick = () => {
    panel(null);
    recent = !recent;
    selectedDay = selectedMonth = null;
    calendar.classList.remove('expanded');
    showHistory();
  };
  function allDates() {
    recent = false;
    selectedMonth = selectedDay = null;
    showHistory();
  }
  function resetArchive() {
    calendar.classList.remove('expanded');
    search.value = branch = filter = '';
    allDates();
  }
  document.getElementById('historyBtn').onclick = () => {
    flow=false;
    panel(null);
    resetArchive();
    jumpTo(Date.now());
    calendar.classList.remove('expanded');
    dialog.showModal();
    revealMonth();
  };
  document.getElementById('historyReset').onclick = resetArchive;
  dialog.addEventListener('click',e=>{
    const b = e.target.closest('button');
    if (!b) return;
    const {kind,topic,period,date} = b.dataset;
    if (date!==undefined || period==='all' || b.id==='historyReset') panel(null);
    if (b.dataset.daySlip) return stickers.editDay(Number(b.dataset.daySlip));
    if (kind!==undefined) { filter=kind; showHistory(); }
    else if (topic!==undefined) { branch=topic; showHistory(); }
    else if (period==='all') { calendar.classList.remove('expanded'); allDates(); }
    else if (period!==undefined) {
      recent=false;
      const target=Number(period);
      const first=selectedDay??selectedMonth??startOfDay(Date.now());
      const delta=(new Date(target).getFullYear()-new Date(first).getFullYear())*12+new Date(target).getMonth()-new Date(first).getMonth();
      selectedMonth=target;
      selectedDay=null;
      if(target!==monthOf(Date.now())) flow=target>monthOf(Date.now());
      if(e.detail===2) selectedDay=shiftMonth(first,delta);
      calendar.classList.add('expanded');
      showHistory();
    } else if (date!==undefined) {
      recent=false;
      selectedDay=Number(date);
      if(selectedDay!==startOfDay(Date.now())) flow=selectedDay>startOfDay(Date.now());
      selectedMonth=monthOf(Number(date));
      calendar.classList.remove('expanded');
      showHistory();
    } else if (b.id==='archiveMore') {
      limit+=pageSize;
      showHistory(true);
    } else return;
    const key = ['kind','topic','period','date'].find(k=>k in b.dataset);
    if (key) dialog.querySelector(`[data-${key}="${b.dataset[key]}"]`)?.focus({preventScroll:true});
  });
  refreshOpenHistory = () => { if (dialog.open) showHistory(); };
  search.oninput = allDates;
  for(const [name,delta] of [['ArrowLeft',-1],['ArrowRight',1]]) dialog.addEventListener('keydown',e=>{
    if(e.key===name&&!e.target.closest('input,select,textarea,button')) {e.preventDefault();jumpTo(addDays(selectedDay??Date.now(),delta));}
  });
  let start;
  rows.addEventListener('touchstart',e=>{start=e.target.closest('button')?null:e.touches[0];},{passive:true});
  rows.addEventListener('touchend',e=>{
    const end=e.changedTouches[0];
    if(!start||!end) return;
    const dx=end.clientX-start.clientX,dy=end.clientY-start.clientY;
    start=null;
    if(Math.abs(dx)>65 && Math.abs(dx)>2*Math.abs(dy)) jumpTo(addDays(selectedDay??Date.now(),dx<0?1:-1));
  },{passive:true});
  document.getElementById('closeHistory').onclick = () => dialog.close();
}

// Клавиатура: переключение листов
typeof document !== 'undefined' && document.addEventListener('keydown', e => {
  if (document.getElementById('editSheet') || document.getElementById('historySheet').open || document.getElementById('stickerDialog').open) return;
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

const togglePaperNight = typeof document !== 'undefined' && mountPaper({
  find: id => state.notes.find(n => n.id === id && n.deletedAt == null),
  notify: toast,
  async save(note, ink) {
    try {
      await DB.setInk(note, ink);
    } catch (error) {
      state.notes = await DB.getAllNotes();
      await render();
      throw error;
    }
    state.notes = await DB.getAllNotes();
    await render();
  }
});

// Полоска листов: жесты и клики
if (typeof document !== 'undefined') {
  const bar = document.getElementById('sheetBar');
  let barStart = null, barMoved = false;
  let suppressSheetClick = 0;
  bar.addEventListener('click', e => {
    if (e.detail && performance.now() < suppressSheetClick) e.stopPropagation();
  }, true);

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
      suppressSheetClick = performance.now() + 150;
      switchSheetBy(action === 'next' ? 1 : -1);
    } else if (barMoved) {
      suppressSheetClick = performance.now() + 150;
    }
  });
  bar.addEventListener('pointercancel', () => { barStart = null; });

  // Точки — делегирование
  document.getElementById('sheetDots').addEventListener('click', e => {
    const btn = e.target.closest('[data-sheet]');
    if (!btn) return;
    switchSheetTo(btn.dataset.sheet === 'main' ? null : btn.dataset.sheet);
  });

  // Стрелки
  document.getElementById('sheetPrev').addEventListener('click', () => switchSheetBy(-1));
  document.getElementById('sheetNext').addEventListener('click', () => switchSheetBy(1));

  document.getElementById('sheetOrder').addEventListener('click', () => {
    state.sheetOrderNewest = !state.sheetOrderNewest;
    render();
  });
}

// Глобальный перехват: runtime-ошибки и необработанные промисы.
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
  clearInterval(swUpdateTimer);
});

if (typeof window !== 'undefined') {
(async () => {
  try {
    console.log('[INIT] Starting initialization...');
    await DB.init();
    console.log('[INIT] DB initialized');
    const platform = applyPlatformClass();
    console.log('[INIT] Platform: ' + platform);
    const insets = safeAreaInsets();
                document.documentElement.style.setProperty('--safe-area-top', insets.top + 'px');

                // DL-007: единственная точка платформенных listeners (никаких if(isAPK) вне control.js).
                const control = installControlSystem(
                  {
                    capacitor: window.Capacitor,
                    host: window.__DOM_HOST__ ?? undefined, // EXT-хост выставляет флаг до импорта
                    window,
                    document,
                    safeAreaTop: insets.top,
                    safeAreaBottom: insets.bottom,
                  },
                  {
                    onBack: async () => {
                      // APK: hardware back → закрыть монитор / капсулу / выйти
                      if (closeSettingsOrMonitor()) return;
                      if (state.diagMode) { setDiagnostics(false); return; }
                      if (state.capsuleUi.open) {
                        const firstRect = capsuleElementFor(state.activeSheet)?.getBoundingClientRect() ?? null;
                        state.capsuleUi = toggleCapsule(state.capsuleUi, state.activeSheet, Date.now());
                        await render();
                        playCapsuleFlip(capsuleElementFor(state.activeSheet), firstRect);
                        return;
                      }
                      // дальше — стандартное поведение (history.back или Capacitor exit)
                    },
                    onPause: () => {
                      // APK: сохранить то, что дорого пересчитать (капсула, config). Заметки уже в IDB.
                      if (state.capsuleUi.open) {
                        saveConfig(window.localStorage, state.mlConfig);
                      }
                    },
                    onResume: () => {
                      render(); // пересчитать mood/капсулы после возврата
                    },
                  }
                );
                      state.controlProfile = control.profile;

                      // DL-008: клавиатурный слой — модуль installShortcuts (заменяет инлайн §5.4 DL-007; дубля Esc-обработчиков нет).
                      function focusNoteByDelta(delta) {
                        const els = Array.from(document.querySelectorAll('.note[data-id], .capsule-note[data-id]'));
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
                          [SHORTCUT_ACTIONS.ESCAPE]: async () => {
                            const menu = document.getElementById('branchMenu');
                            if (menu?.classList.contains('visible')) {
                              menu.classList.remove('visible');
                              return;
                            }
                            if (closeSettingsOrMonitor()) return;
                            if (state.diagMode) { setDiagnostics(false); return; }
                            if (state.capsuleUi.open) {
                              const firstRect = capsuleElementFor(state.activeSheet)?.getBoundingClientRect() ?? null;
                              state.capsuleUi = toggleCapsule(state.capsuleUi, state.activeSheet, Date.now());
                              await render();
                              playCapsuleFlip(capsuleElementFor(state.activeSheet), firstRect);
                            }
                          },
                          [SHORTCUT_ACTIONS.UNDO]: () => {
                            // Точка расширения: приложение может выставить window.__undo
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
                            if (!closeSettingsOrMonitor()) Monitor.open();
                          },
                          [SHORTCUT_ACTIONS.HELP]: () => {
                            toast('Esc — закрыть · ↑/↓ — навигация · N — новая · Ctrl/Cmd+Z — отмена · Ctrl/Cmd+M — монитор');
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
    if (typeof localStorage !== 'undefined' && DB.isReady()) {
      if (!localStorage[REPAIRED_MARK_KEY]) {
        try {
          const notes = await DB.getAllNotes();
          const backupRows = [];
          for (const n of notes) {
            if (n.text && repairLegacyMojibake(n.text) !== n.text) {
              backupRows.push({ id: n.id, text: n.text });
            }
          }
          if (backupRows.length > 0) {
            if (window.Capacitor?.getPlatform?.() === 'android') {
              await window.Capacitor.Plugins.NotebookFiles.save({name:'repair-backup.json', json:JSON.stringify(backupRows, null, 2)});
            } else {
              const blob = new Blob([JSON.stringify(backupRows, null, 2)], { type: 'application/json' });
              const url = URL.createObjectURL(blob);
              const a = document.createElement('a');
              a.href = url;
              a.download = 'repair-backup.json';
              document.body.appendChild(a);
              a.click();
              document.body.removeChild(a);
              setTimeout(() => { try { URL.revokeObjectURL(url); } catch (e) {} }, 1000);
            }
          }
          for (const n of notes) {
            if (n.text) {
              const fixed = repairLegacyMojibake(n.text);
              if (fixed !== n.text) {
                n.text = fixed;
                await DB.putNote(n);
              }
            }
          }
        } catch (e) {
          console.error('[INIT] repair pass skipped:', e);
        }
      }
    }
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
      setTimeout(() => { if (!draft.value) draft.focus(); }, 100);
    }
    if (state.notes.length === 0) {
      console.log('[INIT] No notes found, adding seeds...');
      const seeds = ['позвонить маме до 20', 'купить молоко', 'дочитать отчёт завтра в 11', 'записаться к зубу в пятницу', 'подкачай шины'];
      for (const text of seeds) {
        try { 
          await addNote(repairLegacyMojibake(text)); 
          console.log('[INIT] Seed added:', text);
        }
        catch (e) { 
          console.error('[INIT] Seed note error:', text, e); 
          Audit.error('note', e, { action: 'initSeed' });
        }
      }
    }
    if (typeof localStorage !== 'undefined') localStorage[REPAIRED_MARK_KEY] = '1';
    console.log('[INIT] Initialization complete');
    // Capacitor native init (не блокирует, тихо падает если не нативное окно)
    try {
      const { initCapacitor, shareNote, isNative, hapticLight, hapticSuccess } = await import('./capacitor.js');
      window.__shareNote = shareNote;
      window.__hapticLight = hapticLight;
      window.__hapticSuccess = hapticSuccess;
      window.__isNative = isNative;
      await initCapacitor();
    } catch (_) { /* ignore — не Capacitor */ }
  } catch (e) {
    console.error('[INIT] Initialization error:', e);
    Audit.error('db', e, { action: 'appInit' });
    const list = document.getElementById('list');
    if (list) {
      list.innerHTML = `<div class="empty" style="color:var(--overdue)">
        <div class="greeting">Ошибка инициализации</div>
        ${escapeHtml(e.message)}<br><br>
        <strong>Решение:</strong> откройте файл через локальный сервер:<br>
        <code style="font-size:11px; background:rgba(0,0,0,0.05); padding:4px 8px; border-radius:4px; display:inline-block; margin-top:8px;">
          python -m http.server 8080
        </code><br>
        затем <code style="font-size:11px;">http://localhost:8080</code>
      </div>`;
    }
  }
})();
}

// DL-006: экспорт/очистка журнала обучения (консоль браузера).
if (typeof window !== 'undefined') {
window.__exportTraining = () => exportTrainingLog(window.localStorage);
window.__clearTraining = () => { clearTrainingLog(window.localStorage); };
}

// Регистрация service worker: app shell в кэше, офлайн-перезапуск.
// После определения Audit, чтобы не было TDZ.
if (typeof navigator !== 'undefined' && !globalThis.Capacitor?.isNativePlatform?.() && 'serviceWorker' in navigator) {
  const register = () => navigator.serviceWorker.register('./sw.js', { updateViaCache: 'none' })
    .then(reg => { swUpdateTimer = setInterval(() => reg.update(), 1800000); })
    .catch(err => { try { Audit.error('pwa', err, { action: 'registerSW' }); } catch (_) {} });
  if (document.readyState === 'complete') register();
  else window.addEventListener('load', register, { once: true });
}
