# Proposal: fix-gh-pages-utf8-serve

## What

Re-serve the `gh-pages` deploy snapshot as live UTF-8 bytes flattened from the working tree `www/*`, replacing three dead UTF-16LE-committed files, and bump the service-worker cache version in the same commit. No code re-authoring: the Enter-add guard (`3e68c9d`) already rides in the bytes; the gh-pages copies are byte-dead, not content-wrong.

## Why (evidence, not inference)

- Live-origin byte probe (`https://dropingcat.github.io/livenotepad/js/app.js`, `arrayBuffer` + UTF-16LE decode): `bomUtf16le: true`, `nulInUtf8View: true`, 275 610 served bytes; `sw.js` 6 608 and `index.html` 51 602 the same. `js/constants.js` (1 724 bytes) plain UTF-8 — corruption is file-level, in exactly the files the `fix-app-encoding` wave rewrote.
- `git show gh-pages:js/app.js` etc. reproduce the same BOM/lengths → the dead bytes are **committed at gh-pages tip `10a347b`**, not a server-side artifact; `origin/gh-pages` serves them.
- Content identity: after UTF-16LE decoding, gh-pages `js/app.js` sha == working-tree `www/js/app.js` sha. The deployed file *contains* the LF guard (`enterGuards: 2`, `lfGuard: true`, `ver 'v0.54'`) — the fix code shipped but its bytes never run.
- Mechanism: `<script type="module" src="./js/app.js">` decodes as UTF-8 per spec; the UTF-16LE body mojibakes → module SyntaxError on load → no keydown handler registers in the served app → Enter in `#draft` does the textarea default (newline) and `addNote` never runs. This is the user's live symptom ("следующая строка, а не внесение"). `index.html` and `sw.js` decode fine (classic scripts honor the BOM), which is why the shell renders and typing works while all app.js behavior is dead.
- `main` (`12cc4cb`, extraction commit) trails: no guard at all; gh-pages is a stale snapshot of the surfacing wave content in dead bytes.

## Scope

- IN: `www/sw.js` CACHE bump `livenotepad-v0.54` → `livenotepad-v0.55` (source; same commit as the deploy bytes change — guardrail "never ship without bumping the SW cache version"); gh-pages snapshot rebuild = flattened `www/*` (UTF-8 working-tree bytes) over the gh-pages root for `index.html`, `js/*`, `css/*`, `icons/*`, `manifest.webmanifest`, `sw.js`; keep gh-pages-only `.github/` and `.gitignore`; per-file byte-gate before commit; post-push live-origin byte probe; `node --test` gate (real output count) + `check-diff` on `www/sw.js` scope; manual live-behavior discrimination (appendix A protocol).
- OUT (recorded follow-ups, never bundled): junk on gh-pages root (`test-*.log`, `deepseek_html_*.html`, Cyrillic-named html, committed `node_modules/`, `android/`, `dist/` build output) — separate change; `'\r'` acceptance in the Enter guard (only if the live discriminator ever observes `e.key === '\r'`); browser-console discriminator automation (browse MCP is on a stale post-update process until OpenCode restarts — user-manual protocol until then).
- Version triple ML-13 is NOT moved: version stays v0.54; the deploy changes bytes, not the release identity. Guardrail "never bump one of the three alone" is honored by not moving any.

## Deploy mechanics and discipline

- gh-pages is a snapshot deploy branch (`chore(gh-pages): app shell bytes from ...` history); rebuild appends one commit on top — no force-push, no main touched (ff-only rule for main unaffected).
- Push `origin/gh-pages` happens only with explicit user approval (AGENTS.md: commit/push/deploy only with approval; no CI pipeline in-repo; this push IS the deploy).
- One commit = this one change (Conventional Commits scope `chore(gh-pages)`); no unrelated refactor bundled.

## Verification gates

1. Pre-commit byte-gate on the rebuilt worktree: for `index.html`, `js/app.js`, `sw.js` — UTF-16LE BOM absent, no NUL in first 512 bytes, `APP_VERSION` `v0.54` in app.js, `js/app.js` content sha == working tree after decode, `sw.js` carries `v0.55`. Scratch probe under `.opencode/.tmp/` (not a deliverable).
2. Post-push live-origin probe: same three files status 200, `bomUtf16le: false`, `appVer v0.54`; `js/constants.js` still plain UTF-8.
3. `node --test` real output gate (668/668/0 expected; count read from output, never memory).
4. `node .opencode/scripts/check-diff.mjs --paths www/sw.js` exit 0 (comment budget, ~1 test line per code line, one regression test per bug fix).
5. Manual live behavior: reload `/livenotepad/` tab → console clean at load → type in `#draft` → Enter adds a note row (no newline in textarea); Shift+Enter newline; if the guard ever misses again, the injected `window.__keylog` records the real `e.key` (appendix A discriminator).

## Missing specialization

No listed agent covers gh-pages deploy/commit mechanics (the roster is www/ frontend, claim-model QA/backend, harness onboarding). `fullstack-engineer.build` is the fallback body for 2.1/4.1, recorded here per the enrichment rule.