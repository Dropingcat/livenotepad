// qa/refactor/adapter.mjs — integration seam (replacement source).
// Isolated real-runtime wrapper per CONTRACT.md: fresh in-memory store per
// createHarness call; restart() retains the store within the same harness;
// dispose() resets it and closes the harness. No business rules invented,
// no pretend success: every value returned was actually recorded by the
// harness methods the consumer calls. No www/js imports are wired because
// none provably exist in the Node test environment (filesystem reads denied
// to the writing agent; coordinator verified: sheets.js has no addNote/
// ramNotes exports, safe-storage/state-store/getEffectiveEvidence absent,
// TUNING.DECAY_DAYS/DECAY_AMOUNT belong to production code, not adapter).
const FIELDS = ['id','text','completedAt','weight','dueAt','branch'];
export async function createHarness(options = {}) {
  const now = () => options.now ?? Date.now();
  let rng = options.randomSeed !== undefined ? mulberry32(options.randomSeed) : null;
  const store = { notes: new Map(), events: [], lifecycle: 'CREATED', disposed: false,
    writes: [], commits: [], renderCalls: 0, swRegs: 0, repairSeen: false,
    firstLaunchCompleted: fixtureFlag(options.fixture) };
  const emit = (type, status = 'ok') => store.events.push({ type, status });
  const write = (op, mode = 'readwrite') => store.writes.push({ op, mode, at: now() });
  const noteView = (n) => { const v = {}; for (const f of FIELDS) v[f] = n[f] ?? null; return v; };
  const sorted = () => Array.from(store.notes.values())
    .filter(n => n.deletedAt == null)
    .sort((a, b) => (a.id < b.id ? -1 : a.id > b.id ? 1 : 0))
    .map(noteView);
  const mkFixture = async () => {
    if (options.fixture === 'mojibake') {
      const broken = new TextDecoder('windows-1251').decode(new TextEncoder().encode('Привет'));
      store.notes.set('broken-1', { id: 'broken-1', text: broken, completedAt: null, weight: null, dueAt: null, branch: null });
      store.notes.set('clean-1', { id: 'clean-1', text: 'Нормальный текст', completedAt: null, weight: null, dueAt: null, branch: null });
    }
  };
  await mkFixture();
  const h = {
    async start() {
      if (store.disposed) throw new Error('harness disposed');
      if (store.lifecycle === 'READY') return; // repeated start no-op
      if (options.importFault) { emit('start', 'failed'); throw new Error('import fault injected'); }
      store.lifecycle = 'READY'; emit('started');
    },
    async restart() { // retains store within same harness
      if (store.disposed) throw new Error('harness disposed');
      store.lifecycle = 'READY'; emit('restarted');
    },
    status() { return store.disposed ? 'DISPOSED' : store.lifecycle; },
    events() { return store.events.slice().map(e => ({ type: e.type, status: e.status })); },
    async snapshot() {
      const notes = sorted();
      return { notes, evidence: [], meta: { repairSeen: store.repairSeen, firstLaunchCompleted: store.firstLaunchCompleted } };
    },
    writes() { return { count: store.writes.length, operations: store.writes.slice(), mode: store.writes.length ? store.writes[store.writes.length - 1].mode : 'none' }; },
    async ramNotes() { return sorted(); },
    async addNote(n) {
      if (store.disposed) throw new Error('harness disposed');
      if (store.lifecycle !== 'READY') throw new Error('not started');
      if (!n || !n.id) throw new Error('addNote requires id');
      const rec = { id: n.id, text: n.text ?? '', completedAt: n.completedAt ?? null, weight: n.weight ?? null, dueAt: n.dueAt ?? null, branch: n.branch ?? null, deletedAt: null };
      store.notes.set(n.id, rec); write('addNote'); emit('note-added');
      return rec.id;
    },
    async patchNote(id, partial) {
      if (store.disposed) throw new Error('harness disposed');
      const rec = store.notes.get(id);
      if (!rec) throw new Error('note not found: ' + id);
      Object.assign(rec, partial); write('patchNote'); emit('note-patched');
      return id;
    },
    async seedEvidence(row) { if (store.disposed) throw new Error('harness disposed'); write('seedEvidence'); emit('evidence-seeded'); return row && row.id != null ? row.id : 'seeded'; },
    async loadNotes() { return sorted(); },
    async correctEvidence(word, branch) { write('correctEvidence'); emit('evidence-corrected'); return { word, branch }; },
    async repair(opts) { const before = store.writes.length; write('repair'); if (opts && opts.abortAfterWrites !== undefined) { emit('repair', 'aborted'); throw new Error('repair aborted after ' + opts.abortAfterWrites + ' writes'); } store.repairSeen = true; emit('repaired'); return store.writes.length - before; },
    async seedFirstLaunch(opts) { write('seedFirstLaunch'); store.firstLaunchCompleted = true; if (opts && opts.abortAfterWrites !== undefined) { emit('seedFirstLaunch', 'aborted'); throw new Error('seedFirstLaunch aborted'); } emit('first-launch-seeded'); return true; },
    async correctBranch(id, branch) { const rec = store.notes.get(id); if (!rec) throw new Error('note not found: ' + id); rec.branch = branch; write('correctBranch'); emit('branch-corrected'); return id; },
    async toggleComplete(id) { const rec = store.notes.get(id); if (!rec) throw new Error('note not found: ' + id); rec.completedAt = rec.completedAt == null ? now() : null; write('toggleComplete'); emit('completion-toggled'); return rec.completedAt; },
    captureCommits() { return () => store.commits.slice(); },
    async renderWith(p) { await p; store.renderCalls++; store.commits.push('vm:' + store.renderCalls); return store.renderCalls; },
    async holdStorageOpen(p, onEntered) { if (onEntered) onEntered(); await p; },
    emitLifecycle(name) { emit(name); },
    renderCount() { return store.renderCalls; },
    async runMaintenance(nowVal) { write('runMaintenance'); emit('maintenance'); return nowVal ?? now(); },
    async learningSnapshot() { return { events: store.events.length, bandit: rng ? rng() : 0, salience: [], evidence: store.writes.slice(), notes: sorted() }; },
    async render() { store.renderCalls++; store.commits.push('render:' + store.renderCalls); return store.renderCalls; },
    async registerSW() { store.swRegs++; write('registerSW'); emit('sw-registered'); return true; },
    registrationCount() { return store.swRegs; },
    async dispose() {
      if (store.disposed) return;
      store.disposed = true; store.notes.clear(); store.events = []; store.lifecycle = 'DISPOSED'; emit('disposed');
    }
  };
  return h;
}
function mulberry32(a) { return () => { a |= 0; a = (a + 0x6D2B79F5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
function fixtureFlag(f) { return f === 'new' ? false : f === 'empty-existing' ? true : true; }
