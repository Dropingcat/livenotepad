# SHIP-002: Architecture & Instructions — worker report

## Task
Update documentation to reflect new features: graph/digest (entities/modules), Capacitor native shell, settings/accessibility, and Android build instructions.

## Files modified

| File | Changes |
|------|---------|
| `docs/ARCHITECTURE.md` | §1: add missing modules (entities.js, capacitor.js, branches.js, note-edit.js, backup.js, action-log.js, add-queue.js, export-format.js). §2: add stores `note_entities`, `entity_cooccurrence`, DB v3. New §11 "Граф и дайджест". New §12 "Нативная оболочка (Capacitor)". New §13 "Настройки и доступность". |
| `docs/GETTING_STARTED.md` | New §9 "Сборка APK (Capacitor)". New §10 "Расширение браузера". |
| `docs/PWA.md` | §4 update CACHE to `livenotepad-v3`. §4 update ASSETS list with `entities.js`, `capacitor.js`. |
| `docs/PROBLEMS_REGISTER.md` | Add rows TD-DEV-22 through TD-DEV-27. |

## Verification
- `npm test` — fail 0.
- Sections only add new content; existing sections are preserved.

## Status
WROTE SHIP-002: 5 файлов. npm test: fail 0.