# Test seam contract (proposal, not implemented application API)

`createHarness(options)` returns isolated real-runtime wrapper. Async/sync methods can be normalized by adapter. No business rules, calculations, synthetic audit records or pretend success in adapter. Instrument genuine calls/events/DOM commits. `dispose()` closes DB, unsubscribes events, cancels timers and removes fixtures. Fresh DB per harness; use injected fake-indexeddb instance in unit, real browser IDB in E2E. Do not clear any real user data.

Options: `now` injected clock (ms), `randomSeed` deterministic RNG, `storageFault:'operations'` getItem/setItem throw, `importFault:true` actual bootstrap import seam rejects, `firstRenderFault:true` actual initial render rejects, `serviceWorkerMock:true` instrument register at host boundary, `fixture` selects below.

Fixtures (before start): default initialized empty with firstLaunchCompleted=true; `new` no notes/no flag; `empty-existing` zero notes with flag=true; `mojibake` two notes `broken-1` with damaged CP1251-decoded UTF8 of Привет and `clean-1` with Нормальный текст; actual stored damage constructed e.g. `new TextDecoder('windows-1251').decode(new TextEncoder().encode('Привет'))`. Marker absent. `maintenance` contains eligible expired record for explicit cleanup, and nonexpired evidence. Define exact expiry type according to production policy. Never duplicate model rules in adapter.

| Method | Contract |
|---|---|
| start, restart | invoke actual bootstrap; restart reloads runtime and retains DB. Failed startup rejects; repeated start is no-op after READY. |
| status | READY / DEGRADED / FAILED etc. from lifecycle |
| events | actual diagnostic events normalized to `{type,status?}`; preserve order |
| snapshot | stable sorted durable `{notes,evidence,meta,...}`; meta.repairSeen, meta.firstLaunchCompleted real markers; exclude volatile audit timestamps, keep actual DB business records |
| writes | snapshot of observed successful and attempted write operations, including transaction mode/count; reads must not increase it |
| ramNotes | runtime notes sorted as snapshot.notes |
| seedEvidence(row), loadNotes(), correctEvidence(word,branch) | seed actual record with correct IDB key; call real load/correction paths |
| repair({abortAfterWrites?}), seedFirstLaunch({abortAfterWrites?}) | invoke real service; inject tx.abort after N requests queued, before commit; reject on abort |
| patchNote(id,partial), addNote({id,text}), correctBranch(id,branch), toggleComplete(id) | invoke real commands with fixed IDs or adapt ID mapping consistently |
| captureCommits() | return function yielding observed renderer commits since registration (token strings) |
| renderWith(promise) | drive actual renderer with injected view-model Promise; no replacement of generation/commit logic |
| holdStorageOpen(promise,onEntered) | inject actual DB open barrier; callback when start reaches barrier |
| emitLifecycle(name), renderCount() | dispatch actual event; count real render calls |
| runMaintenance(now) | call actual maintenance; changes durable cleanup target once |
| learningSnapshot() | normalized snapshot of all ML-relevant state, event count, bandit, salience/history, durable evidence/logs; stable clock and RNG; do not strip meaningful differences |
| render() | invoke actual technical render without user action |
| registerSW(), registrationCount() | real manager with instrumented host registration call |

Direct module API assumptions: `www/js/storage/safe-storage.js` getSafeStorage(host) returns null if inaccessible; `www/js/idb.js` getEffectiveEvidence(row,now) returns number; legacy evidence used when baseEvidence absent; `www/js/runtime/state-store.js` createStateStore(initial) returns getState/setState/reset. `sheets.js` retains actual exports and replaces SHEET_MAIN with string main; legacy null normalized at ingress, note.branch null stays valid. TUNING.DECAY_DAYS/AMOUNT retained. These explicit contracts can be mapped to other file names with thin imports; do not alter domain requirements silently.

## Browser bridge
Install only under test build flag. Methods status, events, snapshot, addNote, learningSnapshot mirror above. `prepareMojibakeFixture()` writes real damaged records and removes actual marker in transaction so next load exercises migration; `prepareBranchFixture()` creates enough actual branch notes to overflow plus MAIN_SENTINEL and BRANCH_SENTINEL; `switchSheet(key)`, `shiftSheet(delta)`, `activeSheet()` exercise actual UI commands. `prepareLargeFixture(n)` seeds n notes, ensures initial load settled; `measureLoadAndRenderMs()` returns wall clock elapsed until actual first commit after load (performance.now). `buildId()` reports executing application build; `loadedBuildIds()` returns distinct IDs of actual executing/loaded release modules, derived from instrumented module identity/verified resource hash, not a constant array of buildId. `checkForUpdate()` awaits SW update attempt including failure handling; `acceptUpdate()` follows normal coordinated restart. During boot bridge status may be undefined; E2E polls. Missing methods fail, no skip or dummy results.

Use real DOM text assertions for durability/navigation, not just internal state. Add direct click/swipe selectors once known; the supplied browser tests use the command seam because selector contract is not provided. Synthetic visibility/focus events do not prove physical Android background behavior: manually test on device as well.
