# ARCHITECTURE.md

## Architecture Overview

«Живой блокнот» is a local-first, serverless note application: one live sheet of notes per day, automatic branch classification, due dates, trash, learning from corrections, an append-only audit log, and branch sheets. It ships as a PWA (GitHub Pages), a Capacitor Android shell, and a browser-extension host, all sharing one vanilla-JS module layer. Architectural style: static client-side app + IndexedDB persistence + service-worker shell cache; no backend, no accounts, no network API.

The constraint that holds the whole design: **there is no server to move logic to**. Every feature lives in `www/` and must work offline; anything that needs a network (PWA install, crypto.subtle/randomUUID) is unavailable on the HTTP LAN build and must degrade, not break.

## 1. Project Structure

```
www/                  the application
  index.html          entry + inline module (DB, audit, learning, classification, corrections, UI wiring)
  css/platform.css    platform classes (web-mobile/web-desktop/apk), safe-area vars
  js/*.js             ~40 shared ES modules (see §3.3)
  icons/              PWA icons (192, 512, maskable, apple-touch)
  sw.js               service worker (versioned cache, network-first nav/same-origin GET)
  manifest.webmanifest
test/                 node:test suites, one <module>.test.js per www/js module (39 files, 613 tests)
scripts/              serve.js (dev/LAN static server), generate-android-resources.cjs, refactor-m0.mjs
docs/                 architecture, audit format, PWA, preview, problems register, changelog, superpowers specs/plans
android/              Capacitor Android shell (tracked; build outputs gitignored)
extension/            browser-extension host (gitignored; shares www/js/* where it imports)
dist/                 built artifacts (app-debug.apk tracked)
.opencode/            harness runtime files (harness-models.json, harness-run.json)
.megamemory/          project knowledge graph
.runs/                runtime factory reports/artifacts (not in git)
```

Boundary to keep: `extension/` differences must live in the extension host, never as `if (host)` branches inside `www/js/*`; otherwise the shared layer silently assumes a host it does not have.

## 2. High-Level System Diagram

```mermaid
flowchart LR
  U[User: browser / PWA / APK / EXT] --> H[www/index.html\ninline module]
  H --> M[www/js/* shared modules]
  H --> C[www/css/platform.css]
  M --> IDB[(IndexedDB livenotepad v3)]
  M --> LS[(localStorage: moodBias, bandit, trainingLog, audit fallback)]
  H --> SW[sw.js shell cache]
  D[scripts/serve.js :8080] -.serves.-> U
  A[android/ Capacitor shell] -.wraps.-> U
  E[extension/ host] -.imports.-> M
  GH[GitHub Pages] -.hosts.-> U
```

## 3. Core Components

### 3.1 Frontend / User Interface
`www/index.html` is the single page: header (date, monitor/settings buttons), draft textarea, note list, sheet bar, footer, and the floating "Листик" panel. The app state machine (render loop, classifier orchestration, correction debounce, monitor UI) moved from the inline module to `www/js/app.js` (2854 lines, ES module loaded by `<script type="module" src="./js/app.js">`, commit `12cc4cb`); `index.html` keeps a 9-line inline `<script>` — the `DB` IndexedDB shim that duplicates `www/js/idb.js` (see §3.3, one-layer rule). Constraint: **`app.js` is the largest ungated file** — no `test/app.test.js` exists, so a syntax error there ships, and the extraction left its import specifiers as `'./js/x.js'`, which ES-module resolution resolves relative to the module URL (`www/js/app.js`) → `www/js/js/x.js`: the module cannot load in any host (a node import of `www/js/app.js` fails with `Cannot find module .../js/js/constants.js`; the browser console fails the same way, silently, with no server to log it). `npm test` cannot see either failure because no test imports `app.js`. Every `app.js` edit is unverified until a matching test imports it directly; the import specifiers must be relative to `www/js/` (`'./constants.js'`), never `'./js/constants.js'` — crossing that line breaks module load for every host (WEB-M/WEB-D/APK/EXT) at once.

### 3.3 Shared Libraries / Common Code
`www/js/*` is the tested core: `constants.js` (TUNING, BRANCHES, BRANCH_KEYS), `time.js`, `stemmer.js`, `classifier.js` (seed bigrams + fuzzy), `due-parser.js`/`due-state.js`, `live-sheet.js`, `branches.js`, `note-edit.js`, `dedup.js`, `import.js`/`export-format.js` (validate + plan + hash), `idb.js` (promTx, applyMergePlan, readSnapshot, applyDecay), `audit.js`, `entities.js`, `sheets.js`/`sheet-policy.js`, `adaptive-state.js` (salience S), `context-mood.js`, `platform.js`, `control.js`, `shortcuts.js`, `ml-config.js`, `ml-calibration.js`, `bandit-policy.js`, `synthetic-events.js`, `training-audit.js`, `service-monitor.js`, `render-note-row.js`, `gestures.js`, `capsule-ui.js`, `learning-service.js`, `mood-bias.js`, and `app.js` (the extracted state machine: render loop, classifier orchestration, correction debounce, monitor UI).

Boundaries: modules must stay pure or dependency-injected (no DOM/IDB reads at import time); `render-note-row.js` explicitly takes `opts` and returns HTML, so it can be tested without a browser — crossing that line makes the module untestable in node. `app.js` import specifiers must be written relative to `www/js/` (`'./constants.js'`, not `'./js/constants.js'`): specifiers resolve against the importing module's own URL, so the `./js/` prefix resolves to `www/js/js/` and the module fails to load in every host at once — and since no test imports `app.js`, nothing in `npm test` reports it. `app.js` also has no matching `test/app.test.js`, violating the one-test-per-module gate; the extraction commit (`12cc4cb`) delivered the extract half of TD-DEV-2 but not the test half, and left the import paths unresolved, so the extracted module is unloadable as shipped.

### 3.4 CLI / Scripts / Automation
`scripts/serve.js` — dev/LAN static server on `PORT` (default 8080), serves `www/`, with a traversal guard: `normalize(join(root, path))` must `startsWith(root)` or it returns 403. Removing that guard turns a LAN dev server into an arbitrary-file read. `scripts/generate-android-resources.cjs` copies PWA icons into mipmap densities. `scripts/refactor-m0.mjs` is a one-off history artifact.

## 4. Data Flow

Add-note journey: user types in `#draft` → Enter → dedup (`isDuplicateAdd`, 2 s window) → `classify()` (USER_OVERRIDE → SEED → LEARNED_CONFIRMED → SEED-low → LEARNED_PROVISIONAL → TIME_FALLBACK/NONE, with a boot guard < MIN_BOOT_MS_FOR_FALLBACK) → `DB.putNote` → `Audit.log` → `render()`. Correction journey: branch change → debounce `TUNING.CORRECTION_DEBOUNCE_MS` → `UserOverrideService.override` + `WordLearningService.onCorrection` → audit CORRECT + BRANCH_CHANGE → re-render; leaving before the debounce fires means the correction never commits (the pending chip shows the countdown). Constraint: the checkbox never teaches, editing text never changes branch, reopening never changes branch — violating that corrupts the learned evidence model that later classifications trust.

## 5. Data Stores

- **IndexedDB `livenotepad` v3** — `notes` (id key, indexes completedAt/deletedAt), `word_evidence` (stem+branch key), `word_meta` (stem key), `training_log` (autoIncrement), `backup` (autoIncrement), `note_entities` (autoIncrement, by_noteId index), `entity_cooccurrence` (entityA+entityB key). Schema changes require an `onupgradeneeded` bump; opening an old client against a new schema without a migration path loses data, and the app has no server-side fallback.
- **localStorage** — `livenotepad.moodBias`, `livenotepad.bandit`, `livenotepad.trainingLog`, audit fallback queue (`DEFAULT_FALLBACK_KEY`). Corrupt JSON must fall back to defaults, not throw.
- **Service worker cache** — versioned app shell; a cache version not bumped on a release serves stale JS and breaks the "update on reload" contract.
- **Git-tracked build output** — `dist/app-debug.apk` (see §15).

## 6. External Integrations / APIs

No network APIs. Integrations: Capacitor plugins (`@capacitor/app`, `haptics`, `local-notifications`, `share`, `splash-screen`) accessed through `platform.js` (`hapticLight`, `shareText`) so web builds no-op instead of throwing; GitHub Pages hosting (HTTPS — required for crypto.subtle/randomUUID/PWA install); LAN HTTP (no secure context — those APIs are unavailable, documented as a limitation, not a bug).

## 7. Key Technologies

Vanilla ES modules (no framework, no bundler), IndexedDB, service worker, node:test, Capacitor 8 for Android, GitHub Pages. Architectural relevance: no bundler means every file is served as-is — a missing file in `sw.js` ASSETS or a stale cache version is a runtime failure, not a build error. No framework means DOM wiring lives in the entry point, which is why the inline module is the largest, least-gated file.

## 8. Deployment & Infrastructure

Web: `www/` published to `gh-pages` (no CI pipeline in-repo; release verified by title + `www/js/shortcuts.js` presence on origin/gh-pages per DEVELOPER_LOG). Android: `npm run build:android` = generate resources → `cap copy` → `cap sync` → gradle `assembleDebug`. Known hard failure on this machine: gradle dies creating `bcprov-jdk18on-1.79.jar` in the USERPROFILE jar cache while a shell probe writes to the same directory fine — blocked at the gradle-jvm level (Defender CFA/AV hypothesis, not a fact). Consequence: **no APK release without a real artifact** — an empty release would misrepresent the build state.

## 9. Security Architecture

No authentication or authorization by design (local-only data, no accounts, no endpoints). Trust boundaries: (a) note text is untrusted — `renderNoteRow`/`escapeHtml` escape it before HTML insertion, and removing that escaping is an XSS in the user's own browser with no server to catch it; (b) import files are untrusted — `validateImport` + `planImport` must pass before any write, and "replace all" requires an explicit backup; (c) `scripts/serve.js` traversal guard (§3.4); (d) no credentials exist in the repo — none may be added.

## 10. Monitoring & Observability

In-app service monitor (📊): overview, notes, learning (S_struct sparkline, thresholds, bandit summary), logs (audit), backups, settings. Append-only audit log (`Audit.log`/`error`, fallback queue when the DB is not ready, flushed on APP_START) exported as JSON via «Скачать аудит». Constraint: every meaningful action and every error must produce an audit record — a feature that mutates state without logging is invisible to the diagnostic surface the project relies on instead of server telemetry.

## 11. Performance & Scalability

Single-device, single-user scale (hundreds–thousands of notes). App column capped at 560 px. Data access is batch (`getAll` per store) rather than per-item queries; `classify` batches evidence+meta reads. Debounces: correction (`CORRECTION_DEBOUNCE_MS`), capsule ignore window (`capsule.ignoreWindowMs` 30 s). Caps: `training.maxRecords` 5000, `SALIENCE_STATS_MAX` 200, `HISTORY_MAX` 120. Violating the caps grows IndexedDB/localStorage without bound on a device that never gets a server-side cleanup.

## 12. Development Workflow

`npm install` once → `npm test` (`node --test`, 616 tests / 612 pass / 4 fail in the working tree as of 2026-12-10 — the 4 failures are uncommitted `test/pwa.test.js` assertions about an index.html state the tree does not have: "imports sheets.js" and "footer v0.4"; they are content drift, not app logic) → `npm run dev` (localhost:8080) → `npm run build:android` (requires Android SDK; fails on this machine per §8). Version rule ML-13: `package.json` version, `<title>`, and `const APP_VERSION` change together — the working tree already carries the 0.5.0 → 0.5.1 bump in all three places; bumping one alone makes the cache-bust check and the release identity disagree. Gate reads actual `node --test` output, never a remembered count (the stale 390/362 vs actual 613 drift is the exact failure class).

## 13. Testing Strategy

`node:test` suites in `test/`, one per `www/js` module, importing modules directly (no DOM). 39 files, 616 tests in the working tree; `app.js` has no matching `test/app.test.js` — the extraction (commit `12cc4cb`) created the module without the gate the one-test-per-module rule requires, so the app's largest file is the only untested module and a broken import path in it (`./js/*` resolving to `www/js/js/*`) passes `npm test` while the module fails to load in every host. Platform behaviour is covered by pure functions (`platform.test.js`, `control.test.js`, `shortcuts.test.js`) plus manual/smoke tests on APK — `npm test` is platform-agnostic. Gaps: `app.js` has no test (TD-DEV-2, test half still open — the module cannot even be imported in node until its specifiers are rewritten relative to `www/js/`); the browser gate runs outside `test/`. Constraint: the 616/612/4 working-tree count is read from `node --test` output; deleting or weakening an existing test to reach green is forbidden — a green arranged by deletion is worse than a red (the 4 red are uncommitted pwa.test.js drift, not app logic).

## 14. Architectural Decisions & Rationale

| Decision | Rationale | Rejected alternative |
|---|---|---|
| Shared `www/js/*` modules with platform differences in `platform.css`/`platform.js`/entry | keeps one code path testable in node; EXT shares it | `if (isPlatform)` in core — rejected because it makes every module host-aware and untestable |
| `renderNoteRow(note, opts)` as a pure helper | sheet/capsule/panel variants share one tested renderer | per-variant inline templates — rejected: three copies drift |
| One PWA, no backend | offline-first requirement; no account/server to lose | server-synced notes — rejected: contradicts "no server and account" premise |
| Append-only audit + fallback queue | diagnostics without telemetry | silent failures — rejected: no way to debug on a user's device |
| Capacitor APK attempts stop at a real artifact | honesty of the release | empty release — rejected as misrepresentation |
| Extract inline module to `www/js/app.js` (commit `12cc4cb`, "extract half" of TD-DEV-2) | shrinks the ungated inline surface; state machine reuses the tested-core import graph | keep inline — rejected: largest file stays with zero gate; rewrite imports to `www/js/`-relative on extraction — rejected at extraction time, leaving `./js/*` specifiers that resolve to `www/js/js/*` and make the module unloadable in every host; the test half (matching `test/app.test.js`) was not delivered |
| DESIGN tokens inline in `www/index.html` | one file to ship, no build step | CSS framework/tokens build — rejected: adds toolchain for a single-page app; the token catalogue now also lives in `DESIGN.md` (untracked, footer 2026-12-09) — the doc describes the system, the inline `<style>` block still ships it |

## 15. Constraints, Risks, and Technical Debt

- **TD-DEV-2 (half-closed, OPEN test half)**: the inline module is extracted to `www/js/app.js` (commit `12cc4cb`), but the matching `test/app.test.js` does not exist — the module ships ungated, and the extraction left import specifiers as `'./js/x.js'`, which resolve to `www/js/js/x.js`: `node` cannot import `www/js/app.js` (`Cannot find module .../js/js/constants.js`), and the browser module load fails the same way with no server to log it. `npm test` stays green on this because nothing imports `app.js`. Fix = rewrite specifiers relative to `www/js/` (`'./x.js'`) and add `test/app.test.js` importing it directly. Not a small doc-sync debt: it is a live load failure in every host.
- **Working-tree suite red**: `node --test` = 616 tests / 612 pass / 4 fail (2026-12-10). The 4 fails are uncommitted `test/pwa.test.js` assertions ("index.html imports sheets.js", "footer v0.4") that the tree contradicts (index.html loads `./js/app.js`; footer says v0.51). Content drift, not app logic — but the gate reads red until those assertions match the tree or the tree matches them.
- **Docs drift**: README:9 and GETTING_STARTED:35 say "390 тестов", docs/ARCHITECTURE:97 said "362" — actual 613 committed / 616 working-tree. This file no longer carries a stale count (§12/§13 read from `node --test` output). README "Статус" tops at v0.4.0/M8.
- **`dist/app-debug.apk` tracked** while README:86 says APK build pending.
- **APK unbuildable here** (§8); release blocked on a machine that can write the gradle jar.
- **Harness now initialized**: `.opencode/agents/*.md` exist (fullstack-engineer, qa-engineer, backend-engineer, frontend-engineer, verification-engineer, setup-engineer, planner; build/plan/fast tiers), `harness.json`/`harness-run.json`/`harness-models.json` present. `.opencode/source-roots.json` lists `E:\наработки\claim-model` — a different project — so this repo's architecture is read from its own tree, not the roots list. The stuck `qa-engineer` subagent (17:59:21, no end) was recorded 2026-12-09; treat as stale until verified.
- **Guardrail enforcer absent**: `.opencode/scripts/check-diff.mjs` does not exist (pc-guardrails-generic references it).

## 16. Future Considerations

Documented: DL-009 (undo stack, depth-capped), chore/ui-polish, extension host contract, APK build on a capable machine. Recommendations (not committed): extract the inline module to `www/js/app.js` + add a gate (closes TD-DEV-2); sync doc counts to `node --test` output; populate harness agents so tier models bind.

## 17. Project Identification

Name: Живой блокнот / livenotepad. Type: client-side PWA + Capacitor shell + extension host. Language: JavaScript (ES modules), no build step for web. Runtime: browser (IndexedDB, SW), Android WebView. Version: 0.5.1 (package.json, `<title>` and `const APP_VERSION` all bumped 0.5.0 → 0.5.1 in the working tree — ML-13 in sync; the bump is uncommitted). sw cache `livenotepad-v4`. Reviewed: 2026-12-10. Maintainer: Dropingcat.

## 18. Glossary

- **Лист** — the day's sheet (one column of notes); branch sheets appear at 6+ notes.
- **Ветка** (branch) — rabota/byt/ljudi/zdorovie/ucheba/none, each with colour + border form; classification target.
- **Капсула** — collapsed block of surfaced notes with undo toast.
- **Листик** — the floating panel that offers undo after deletion.
- **S_struct / salience** — adaptive surface score driving which notes appear.
- **θ surface**, **α** — calibrated salience threshold and EMA alpha (ML_BOUNDS-clipped).
- **Бандит** — UCB1 contextual bandit choosing α when eventsCount ≥ bandit.minEvents.
- **Аудит** — append-only action/error log exported as JSON.
- **Монитор** — in-app diagnostics panel (7 taps on version to toggle).
- **ML-13** — version-in-three-places rule.

<!-- Last updated: 2026-12-10 -->
