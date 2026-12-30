# ARCHITECTURE.md

## Architecture Overview

«Живой блокнот» is a local-first, serverless note application: one live sheet of notes per day, automatic branch classification, due dates, trash, learning from corrections, an append-only audit log, and branch sheets. It ships as a PWA (GitHub Pages), a Capacitor Android shell, and a browser-extension host, all sharing one vanilla-JS module layer. Architectural style: static client-side app + IndexedDB persistence + service-worker shell cache; no backend, no accounts; network is used only for the optional Guardian & LLM channel (opt-in, key from runtime or a served file, local proxy, CORS text/plain, 2 s timeout, cache, aggregates only).

The constraint that holds the whole design: **there is no server to move logic to**. Every feature lives in `www/` and must work offline; anything that needs a network (PWA install, crypto.subtle/randomUUID) is unavailable on the HTTP LAN build and must degrade, not break.

## 1. Project Structure

```
www/                  the application
  index.html          thin boot bridge (index.html:398-406, comment "Никакой логики приложения здесь нет"): window.Audit stub + navigator.serviceWorker.register('./sw.js'); app logic lives in the external ./js/app.js module (index.html:397)
  css/platform.css    platform classes (web-mobile/web-desktop/apk), safe-area vars
  js/*.js             shared ES modules (see §3.3 and the generated inventory below)
  icons/              PWA icons (192, 512, maskable, apple-touch)
  sw.js               service worker (versioned cache, network-first nav/same-origin GET)
  manifest.webmanifest
test/                 node:test suites, one <module>.test.js per www/js module (41 files, 668 tests: real `node --test` output, never a remembered count); the tree holds 42 test entries — the "41 files" figure counts the per-module suites, the extra entry is the non-module suite
scripts/              serve.js (dev/LAN static server), generate-android-resources.cjs, refactor-m0.mjs
docs/                 architecture, audit format, PWA, preview, problems register, changelog, superpowers specs/plans
android/              Capacitor Android shell (tracked; build outputs gitignored)
extension/            browser-extension host (present in the tree; .gitignore:17-19 ignores only extension/js/, extension/manifest.json, extension/generate-icons.cjs — not the whole directory; shares www/js/* where it imports)
dist/                 built artifacts (app-debug.apk present in the tree, not tracked — .gitignore:20 ignores dist/; the "tracked" claim in §15 refers to the decision to track it, not the current git state)
.opencode/            harness runtime (`harness.json` model routing, `harness-models.json` per-tier
                      models, `agents/*.md` 6 specialists × {build,fast,plan} tier variants regenerated
                      by `scripts/sync-agents.mjs` + `scripts/pc-subagent-tiers-core.js` from base
                      templates; tier workers spawn by annotated tier name, e.g. `frontend-engineer.build`)
  .agents/skills/       project skill catalog (`pc-guardrails-*`, `pc-repo-verify`, plus installed
                      `frontend-design` + `web-design-guidelines`); user-global catalog at `~/.agents/skills/`
.megamemory/          project knowledge graph
.runs/                runtime factory reports/artifacts (not in git)
```

Boundary to keep: `extension/` differences must live in the extension host, never as `if (host)` branches inside `www/js/*` (host differences only in platform.css/platform.js/entry points); otherwise the shared layer silently assumes a host it does not have. Confirmed live instance of the forbidden pattern: `www/js/control.js:35` (`host === 'extension' ? PLATFORMS.EXT : detectPlatform(env)`) — a host branch inside core, recorded against this rule.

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
`www/index.html` is the single page: header (date, monitor/settings buttons), draft textarea, note list, sheet bar, footer, and the floating "Листик" panel. The app state machine (render loop, classifier orchestration, correction debounce, monitor UI) lives in `www/js/app.js` (ES module loaded by `<script type="module" src="./js/app.js">`, commit `12cc4cb`), after extraction its import specifiers are `www/js/`-relative (`'./constants.js'`); `test/app.test.js` namespace-imports `app.js` directly (commit `84874d1`), so the TD-DEV-2 gate is closed and app.js loads in node. Residual TD-DEV-2 gap (constraint, not a load failure): `node --check` is static and runtime-blind — the P0 bare `WordLearningService.effectiveBranch` call (app.js:466, fixed `ae01528`) was green to `node --check` while a live ReferenceError rode the shipped v0.52 bytes; the only gate that catches the runtime chain is the namespace pin calling `classify`.

Capsule surfacing (fix-cap8-surfacing, commit `ddcf5c1`, decision C1b keep-formula-8+θ1.5): rows hidden by `partitionNotes` (w≤θSurface at the collapse threshold) must stay VISIBLE as a trace while the capsule lives — `render` now emits a `CollapsedGroup` head block «Капсула · N» with a native `button[data-action=toggle-capsule][aria-expanded]` (single state transition `capsuleUi.open` via `toggleCapsule` in capsule-ui.js:15-29, DL-007 precedent; no second state/accordion), body renders only when open (app.js:1046-1065); `sheets.js` `countHiddenBySheet` drives a `count-dot` on the sheet-bar dot for main sheet and per branch tab when hidden>0 (0 → no dot). Ungrouping half (list below threshold → capsule null → plain surfaced rows, no chrome) already worked; the fixed half was the invisibility while the capsule lives plus the missing trace on the branch sheet. Constraint: the toggle is one state source — grep `capsuleUi` for a second state field must stay 0; count-dot only when hidden>0 (a dot at hidden 0 is drift).

### 3.3 Shared Libraries / Common Code
`www/js/*` is the tested core: the named modules below plus the generated inventory; see the MODULES block for the current count and list. Seven were missing from the earlier list and are now named: `action-log.js`, `add-queue.js`, `audit-rewards.js`, `backup.js`, `capacitor.js`, `distance.js`, `stopwords.js`.

Boundaries: modules must stay pure or dependency-injected — no unguarded DOM/IDB reads at import time. The two guarded exceptions, named so the claim is precise: `app.js:593` top-level `const state = typeof window !== 'undefined' ? {...} : null` (guarded read of window.localStorage-backed state), and `capacitor.js:12` reads `window.Capacitor` inside the exported `isNative()` (module-level `window` access behind a guard). The rule stays: no unguarded reads at import time. `render-note-row.js` explicitly takes `opts` and returns HTML, so it can be tested without a browser — crossing that line makes the module untestable in node. `app.js` import specifiers are written relative to `www/js/` (`'./constants.js'`, not `'./js/constants.js'`): specifiers resolve against the importing module's own URL, so a `./js/` prefix resolves to `www/js/js/` and fails the module load in every host at once. The TD-DEV-2 test half landed via `test/app.test.js` namespace-importing app.js (commit `84874d1`), so the extraction is no longer ungated; the import-path half of the debt stays true as the rule above.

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

No network APIs in the core. Integrations: Capacitor plugins (`@capacitor/app`, `haptics`, `local-notifications`, `share`, `splash-screen`) accessed through `platform.js` (`hapticLight`, `shareText`) so web builds no-op instead of throwing; GitHub Pages hosting (HTTPS — required for crypto.subtle/randomUUID/PWA install); LAN HTTP (no secure context — those APIs are unavailable, documented as a limitation, not a bug).

### 6.1 Guardian & LLM channel (opt-in)
- Off by default; nothing leaves the device unless the user enables the channel.
- Key resolution order: runtime value (env/CI) → served file on the same origin (`guardian-key.js`, `KEY_FILE_GLOBAL`); the file is a plain string, never a JSON blob.
- Local proxy mode: the app talks to a same-origin `/guardian/` endpoint that forwards to the upstream LLM; the proxy adds `Access-Control-Allow-Origin: *` and `Content-Type: text/plain` for the preflight and the body.
- Timeout: 2 s per request; a timeout or network failure falls back to the template phrase, never blocks the girl from showing.
- Cache: one in-memory reply per (role, digest) key; the cache is not persisted.
- Only aggregates cross the boundary: `computeDailyDigest` output (topBranch, added, counts) and the resolved role — never note text, entities, or raw evidence.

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

`npm install` once → `npm test` (`node --test`, 668 tests / 668 pass / 0 fail in the working tree as of 2026-12-12 — real `node --test` output, never a remembered count; the stale 390/362/613/660/664/666 figures are the drift class this repo already has) → `npm run dev` Version rule ML-13: `package.json` version, `<title>`, and `APP_VERSION` change together; `APP_VERSION` lives once (canonical in `www/js/constants.js`, re-exported by `app.js`, no second literal; audit's `DEFAULT_APP_VERSION` read from it). Bumping one alone makes the cache-bust check and the release identity disagree. Gate reads actual `node --test` output, never a remembered count (the stale 390/362 vs actual 613 drift is the exact failure class).

## 13. Testing Strategy

`node:test` suites in `test/`, one per `www/js` module, importing modules directly (no DOM). 668 tests in the working tree (real `node --test` output 2026-12-12; the 616/612/4 snapshot of 2026-12-10 is superseded — pwa/sheets-ui content drift was aligned by `f29573f`). `test/app.test.js` namespace-imports `www/js/app.js` (commit `84874d1` closed the TD-DEV-2 test half together with the module-relative import specifiers): app.js loads in node, so the "module cannot load in any host / unloadable as shipped" paragraph of 2026-12-10 is closed. `fix-cap8-surfacing` T2 added 2 additive pins in `test/app.test.js` (per-sheet hidden count from partitionNotes; count-dot only when hidden>0); T3 ran the gate (real `node --test` output: 668/668/0, app.test.js +42 pins, check-diff on the test scope clean, the check-diff whole-scope run takes HEAD as base while origin/HEAD is behind until the lead push). The 668/0 count is read from `node --test` output; deleting or weakening an existing test to reach green is forbidden.

## 14. Architectural Decisions & Rationale

| Decision | Rationale | Rejected alternative |
|---|---|---|
| Shared `www/js/*` modules with platform differences in `platform.css`/`platform.js`/entry | keeps one code path testable in node; EXT shares it | `if (isPlatform)` in core — rejected because it makes every module host-aware and untestable |
| `renderNoteRow(note, opts)` as a pure helper | sheet/capsule/panel variants share one tested renderer | per-variant inline templates — rejected: three copies drift |
| One PWA, no backend | offline-first requirement; no account/server to lose | server-synced notes — rejected: contradicts "no server and account" premise |
| Append-only audit + fallback queue | diagnostics without telemetry | silent failures — rejected: no way to debug on a user's device |
| Capacitor APK attempts stop at a real artifact | honesty of the release | empty release — rejected as misrepresentation |
| Extract inline module to `www/js/app.js` (commit `12cc4cb`, "extract half" of TD-DEV-2) | shrinks the ungated inline surface; state machine reuses the tested-core import graph | keep inline — rejected: largest file stays with zero gate; rewrite imports to `www/js/`-relative on extraction — rejected at extraction time, leaving `./js/*` specifiers that resolve to `www/js/js/*` and make the module unloadable in every host; the test half (matching `test/app.test.js`) was not delivered |
| Capsule surfacing keep-formula-8 + θ 1.5, make hidden VISIBLE (decision `livenotepad-cap8-C1b-selected`, commit `ddcf5c1`) | `partitionNotes` still hides w≤θSurface rows at threshold 8, but the hiding must leave a trace while the capsule lives: head `CollapsedGroup` «Капсула · N» + native toggle with `aria-expanded` (one state source `capsuleUi.open` → `toggleCapsule`, DL-007), body only when open; per-sheet count-dot when `hidden>0` on main sheet and every branch tab | hide-only rows with no trace + no branch-sheet dot (the "капсула исчезает, заметки остаются без визуализации" half already worked via ungrouping) — rejected: invisibility while the capsule lives is the reported bug, and a head-only trace with no toggle/aria/count-dot was the pre-T2 state that left the second half of the complaint unfixed |
| DESIGN token catalogue duplicated in `DESIGN.md` | one shipped inline `<style>` block is the runtime source; `DESIGN.md` (untracked, footer 2026-12-09) documents the system for tools that cannot see the repo — the two stay aligned by the update run (`pc-make-design`) on token moves | no second runtime home for tokens — rejected: two shipped sources drift (the same failure class as the version triple and the remembered test counts) |

## 15. Constraints, Risks, and Technical Debt

- **TD-DEV-2 (half-closed, OPEN test half)**: the inline module is extracted to `www/js/app.js` (commit `12cc4cb`), but the matching `test/app.test.js` does not exist — the module ships ungated, and the extraction left import specifiers as `'./js/x.js'`, which resolve to `www/js/js/x.js`: `node` cannot import `www/js/app.js` (`Cannot find module .../js/js/constants.js`), and the browser module load fails the same way with no server to log it. `npm test` stays green on this because nothing imports `app.js`. Fix = rewrite specifiers relative to `www/js/` (`'./x.js'`) and add `test/app.test.js` importing it directly. Not a small doc-sync debt: it is a live load failure in every host.
- **Working-tree suite**: `node --test` = 664 tests / 664 pass / 0 fail (2026-12-12, real output). Prior red (616/612/4, 2026-12-10) was uncommitted pwa.test.js drift, resolved by `f29573f`.
- **Docs drift**: README:9 and GETTING_STARTED:35 say "390 тестов", docs counters in this file said "362/613/616" — all superseded by the 664/0 real tally (2026-12-12); counts live in `node --test` output only.
- **`dist/app-debug.apk` tracked** while README:86 says APK build pending.
- **APK unbuildable here** (§8); release blocked on a machine that can write the gradle jar.
- **Harness now initialized**: `.opencode/agents/*.md` exist (fullstack-engineer, qa-engineer, backend-engineer, frontend-engineer, verification-engineer, setup-engineer, planner; build/plan/fast tiers), `harness.json`/`harness-run.json`/`harness-models.json` present. `.opencode/source-roots.json` lists `E:\наработки\claim-model` — a different project — so this repo's architecture is read from its own tree, not the roots list. The stuck `qa-engineer` subagent (17:59:21, no end) was recorded 2026-12-09; treat as stale until verified.
- **Guardrail enforcer present**: `.opencode/scripts/check-diff.mjs` exists (comment budget <10% of added code, ~1 test line per code line, one regression test per bug fix) and gates diffs: `node .opencode/scripts/check-diff.mjs --paths <scope>` must exit 0 on the change scope and on the whole diff after the wave's commits; findings reopen the owning task for the next wave instead of being fixed by the lead (a budget overrun caught there costs one worker turn, caught at final verification it costs a pass over every file).

## 16. Future Considerations

Documented: DL-009 (undo stack, depth-capped), chore/ui-polish, extension host contract, APK build on a capable machine. Done since the 2026-12-09 pass: inline module extracted to `www/js/app.js` + direct-import gate `test/app.test.js` + module-relative specifiers (TD-DEV-2 closed); doc counts synced to real `node --test` output (666/0 on 2026-12-12); harness specialists populated (6 base agents × build/fast/plan, `sync-agents.mjs` + `pc-subagent-tiers-core.js` regenerate the tier files at startup, tier names spawnable, cloudru 3-segment model ids accepted) so tier models bind instead of silently falling back to a base worker. Recommendations (not committed): DOM-level browser gate wired into `npm test` (relay gap remains the honest browser-step hole); APK build on a machine that can write the gradle jar.

## 17. Project Identification

Name: Живой блокнот / livenotepad. Type: client-side PWA + Capacitor shell + extension host. Language: JavaScript (ES modules), no build step for web. Runtime: browser (IndexedDB, SW), Android WebView. Version: 0.6.0 (package.json `<title>`/footer `APP_VERSION` — the value is defined once in `www/js/constants.js` and re-exported by `app.js`; all three bumped 0.5.0→0.5.1→0.5.2→0.5.3→0.5.4→0.6.0 across commits `25e1325`/`6bcd156`/`ae01528`/ship wave; ML-13 in sync at every step; the ship wave `ddcf5c1`→`ac59d19` also changed app.js/sw.js bytes, so the SW cache bumped to `livenotepad-v0.60` in the same commit — guardrail "never ship without bumping the SW cache version" satisfied; after the gh-pages deploy the served site is v0.60). sw cache `livenotepad-v0.60`. Same class as the drift: the live origin was measured serving UTF-16LE-corrupted index.html/app.js/sw.js bytes (BOM ff fe, NULs ≈ half) with `charset=utf-8` while the working tree is clean UTF-8 — the deploy, not the tree, holds the bad bytes (see docs/PROBLEMS_REGISTER.md TD-DEV-28). Browser-confirmed 2026-12-13 on the live origin (firefox-2 dedicated tab, closed after capture): page console `SyntaxError: illegal character U+FFFD` loading /js/app.js — the only module script on the page, so it is that module that never parses; `#list` has 0 children and the header renders («Живой блокнот · v0.60»); the script layer is not driving the interface chrome. Probe caveat recorded 2026-12-13: `window.Audit` is UNDEFINED on BOTH the live origin AND clean localhost (0 console errors there, shell works) — that probe reading is an artifact, not evidence; the proof is the live-origin console U+FFFD against localhost's clean console on disk-clean bytes (see docs/PROBLEMS_REGISTER.md TD-DEV-28 for the corrected wording). Reviewed: 2026-12-16. Maintainer: Dropingcat.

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

<!-- Last updated: 2026-12-13 -->

<!-- MODULES:START -->
<!-- generated by scripts/docgen.mjs — список модулей, не редактировать -->
`www/js/*.js` — 69 modules: action-log.js, adaptive-state.js, add-queue.js, agenda-order.js, app.js, audit-rewards.js, audit.js, backup.js, bandit-policy.js, boot.js, branch-label.js, branches.js, calibration-report.js, capacitor.js, capsule-ui.js, classifier.js, cloud-profile.js, constants.js, context-mood.js, control.js, day-index.js, dedup.js, distance.js, draft-review.js, draft-store.js, due-parser.js, due-state.js, entities.js, export-format.js, gestures.js, guardian-digest.js, guardian-key.js, guardian-llm.js, guardian-memory.js, guardian-neya.js, guardian-templates.js, idb.js, import.js, ink.js, learning-service.js, live-sheet.js, ml-calibration.js, ml-config.js, mood-bias.js, motion.js, note-edit.js, note-history.js, paper-drag.js, paper.js, phrase-book.js, platform.js, prefs-store.js, priority.js, reason.js, render-note-row.js, sanitize.js, service-monitor.js, sheet-policy.js, sheet-view.js, sheets.js, shortcuts.js, stats-count.js, stemmer.js, sticker-model.js, stickers.js, stopwords.js, synthetic-events.js, time.js, training-audit.js
<!-- MODULES:END -->

## Восстановление настроек при запуске

Модуль boot.js ждёт initPrefs() перед импортом app.js. Сайт и расширение используют localStorage. В Android плагин NotebookPrefs восстанавливает настройки из SharedPreferences. При пустом нативном хранилище адаптер переносит существующие настройки из WebView. Записи с префиксом livenotepad.* (в preview lnPreview.*) дублируются под нативным префиксом livenotepad.*. Остальные ключи и база заметок IndexedDB в этот механизм не входят. При недоступности браузерного хранилища работает буфер в памяти. Состояние записи видно в настройках сервисного монитора.
