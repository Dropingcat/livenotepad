# Spec: fix-app-encoding — cause + literals contract (T1 deliverable, confirmed)

## Confirmed cause (read-only evidence, 2026-12-11)

Locus = **file-literal mojibake in `www/js/app.js` only**. `www/js/time.js` is clean: 46 lines,
no Cyrillic literals at all (grep for mojibake runs and for clean UTF-8 labels both returned 0 matches;
all date/month/weekday names live in `app.js` arrays/strings, not in `time.js`). `time.js` is **out of
scope** for T2 re-encode (T1 decision: do not touch).

Discriminator «literals not transport» (already captured in `.opencode/.tmp/fix-enter-add-note/prod-localhost-run-log.md`):
- served `www/js/app.js` (localhost:8080 and dropingcat.github.io) equals disk — LF-guard ×2 present in
  served text; served index.html clean bytes, footer «Живой блокнот · v0.51» renders clean.
- live DOM chip hint «СЃСЂРѕРє: …РІРµС‚РєР°: работа» passed through the JSON-value path clean → the damaged
  bytes are in the file, not in a console/render layer.
- meta charset UTF-8 + `serve` map `charset=utf-8` are correct → transport NOT in scope.

Live exhibit (firefox, prod + localhost v0.51): date header «РЎРµРіРѕРґРЅСЏ» / «РїСЏС‚РЅРёС†Р°», chip
«РІРµС‚РєР°: работа · 100%», toast «С‚РµРєСЃС‚ РёР·РјРµРЅС‘РЅ». Footer clean = exclusion from the map.

## Literal translation map (file:line → damaged → fixed)

Reverse transform for every row: encode the displayed mojibake chars as windows-1251 bytes → decode
as UTF-8 → original Cyrillic. 18 damaged runs across app.js; 0 in time.js.

| # | file:line | damaged literal (as stored) | fixed UTF-8 target |
|---|-----------|------------------------------|--------------------|
| 1 | app.js:780 | `'СЏРЅРІ','С„РµРІ','РјР°СЂ','Р°РїСЂ','РјР°СЏ','РёСЋРЅ','РёСЋР»','Р°РІРі','СЃРµРЅ','РѕРєС‚','РЅРѕСЏ','РґРµРє'` | `'янв','фев','мар','апр','май','июн','июл','авг','сен','окт','ноя','дек'` |
| 2 | app.js:782 | `'СЃРµРіРѕРґРЅСЏ'` | `'сегодня'` |
| 3 | app.js:783 | `'Р·Р°РІС‚СЂР°'` | `'завтра'` |
| 4 | app.js:784 | `'РїРѕСЃР»РµР·Р°РІС‚СЂР°'` | `'послезавтра'` |
| 5 | app.js:785 | `'РІС‡РµСЂР°'` | `'вчера'` |
| 6 | app.js:816 | `'РІРѕСЃРєСЂРµСЃРµРЅСЊРµ','РїРѕРЅРµРґРµР»СЊРЅРёРє','РІС‚РѕСЂРЅРёРє','СЃСЂРµРґР°','С‡РµС‚РІРµСЂРі','РїСЏС‚РЅРёС†Р°','СЃСѓР±Р±РѕС‚Р°'` | `'воскресенье','понедельник','вторник','среда','четверг','пятница','суббота'` |
| 7 | app.js:817 | `'СЏРЅРІР°СЂСЏ','С„РµРІСЂР°Р»СЏ','РјР°СЂС‚Р°','Р°РїСЂРµР»СЏ','РјР°СЏ','РёСЋРЅСЏ','РёСЋР»СЏ','Р°РІРіСѓСЃС‚Р°','СЃРµРЅС‚СЏР±СЂСЏ','РѕРєС‚СЏР±СЂСЏ','РЅРѕСЏР±СЂСЏ','РґРµРєР°Р±СЂСЏ'` | `'января','февраля','марта','апреля','мая','июня','июля','августа','сентября','октября','ноября','декабря'` |
| 8 | app.js:904 | `'РЎРµРіРѕРґРЅСЏ'` | `'Сегодня'` |
| 9 | app.js:996 | `РќР° СЌС‚РѕРј Р»РёСЃС‚Рµ РїСѓСЃС‚Рѕ.` / `Р—Р°РјРµС‚РєРё РІРµСЂРЅСѓС‚СЃСЏ, РєРѕРіРґР° РІРµС‚РєР° СЃРЅРѕРІР° СЂР°Р·СЂР°СЃС‚С‘С‚СЃСЏ.` | `На этом листе пусто.` / `Заметки вернутся, когда ветка снова разрастётся.` |
| 10 | app.js:1147 | `РРЎРџР РђР’Р›Р•РќРћ: РїРѕРґРїРёСЃСЊ СЃСЂРѕРєР° Р¶РёР·РЅРё РІ РґРёР°РіРЅРѕСЃС‚РёРєРµ` | `ИСПРАВЛЕНО: подпись срока жизни в диагностике` |
| 11 | app.js:1152 | `СЃРѕР·РґР°РЅРѕ ${age}${until ? ` В· СЃСЂРѕРє ${until}` : ''}` | `создано ${age}${until ? ` · срок ${until}` : ''}` |
| 12 | app.js:1414 | `'С‚РµРєСЃС‚ РёР·РјРµРЅС‘РЅ'` | `'Текст изменён'` |
| 13 | app.js:1468 | `СЃСЂРѕРє: ${formatDue(due.dueAt)}` | `срок: ${formatDue(due.dueAt)}` |
| 14 | app.js:1469 | `РІРµС‚РєР°: ${BRANCHES[cls.branch]?.name || cls.branch} В· ${Math.round(cls.confidence*100)}%` | `ветка: ${BRANCHES[cls.branch]?.name || cls.branch} · ${Math.round(cls.confidence*100)}%` |
| 15 | app.js:1708 | `СЃРµРіРѕРґРЅСЏ СЃСЂРѕРє` | `сегодня срок` |
| 16 | app.js:1764 | `РІРµС‚РєР°:` | `ветка:` |
| 17 | app.js:1767 | `СЃСЂРѕРє:` | `срок:` |
| 18 | app.js:1922 | `С‚РµРєСЃС‚:` / `РІРµС‚РєР°:` | `Текст:` / `ветка:` |

Additional damaged runs found in the full-file grep (same win1251→utf8 reverse transform applies;
T2 must re-encode these too so the post-fix needle count is 0): app.js:59, 489, 614, 892, 899, 915,
1073, 1437 (PHRASES array), 1489, 1506, 1507, 1524, 1552, 1556, 1653, 1654, 1733, 1756, 1757, 1775,
1776, 1873, 1888, 1961, 1965, 1973, 1980, 1989, 2004, 2044, 2067, 2077, 2087, 2102, 2105, 2109,
2116, 2129, 2133, 2148, 2150, 2162, 2211, 2232, 2245, 2317, 2326, 2338, 2341, 2350, 2366, 2370,
2386, 2402, 2437, 2453, 2478, 2489, 2491, 2503, 2506, 2555, 2765, 2807. The needle set for the pin
is the exact 18-row table above plus these line numbers; the pin counts 0 matches across the union.

## Legacy IDB row manifest (5 strings, re-encode win1251→utf8)

From the live IDB dump (Firefox origin http://localhost:8080, store `notes`, 14 rows; perBranch
byt 5 / rabota 2 / EMPTY 7). 5 rows are write-time mojibake (12-10 module-cache v4 sessions);
12-11 rows are clean → excluded from repair, count before/after stays 14 distinct, idempotent.

| # | damaged (stored text) | repaired form |
|---|------------------------|---------------|
| 1 | `РєСѓРїРёС‚СЊ РјРѕР»РѕРєРѕ` | `купить молока` |
| 2 | `РґРѕС‡РёС‚Р°С‚СЊ РѕС‚С‡С‘С‚ Р·Р°РІС‚СЂР° РІ 11` | `дочитать отчёт завтра в 11` |
| 3 | `РїРѕРґРєР°С‡Р°Р№ С€РёРЅС‹` | `подкачай шины` |
| 4 | `РїРѕР·РІРѕРЅРёС‚СЊ РјР°РјРµ РґРѕ 20` | `позвонить маме до 20` |
| 5 | `Р·Р°РїРёСЃР°С‚СЊСЃСЏ Рє Р·СѓР±Сѓ РІ РїСЏС‚РЅРёС†Сѓ` | `записаться к зубу в пятницу` |

Clean 12-11 rows (do not touch): `пупупу`, `завтра ко врачу в 12-00`, `купить молока` (clean
user-row), `REVIEW LF быт постирать шторы`, `REVIEW ENTER срок сегодня отчёт`, `бытовое событие`,
`тестовое событие`. Count before 14 / after 14 distinct, no duplicates introduced.

## Pin definition (source-level, T2 additive)

After fix, `node --test` gate + static grep on served==disk bytes:
- **negative pin**: 0 mojibake runs in `www/js/app.js` and `www/js/time.js` per the exact needle set
  above (18-row table + additional line list). Grep pattern class: Cyrillic-capital mojibake sequences
  (`РЎРµРіРѕРґРЅСЏ`, `РІРµС‚РєР°`, `СЃСЂРѕРє:`, `РїСЏС‚РЅРёС†Р°`, `С‚РµРєСЃС‚ РёР·РјРµРЅС‘РЅ`,
  `Р–РёРІРѕР№`, `РІРєР»`/`РІС‹РєР»`, `РЎРµСЂРІРёСЃРЅС‹Р№`). 0 matches in app.js AND 0 in time.js.
- **positive pins**: UTF-8 forms present — `Сегодня` (app.js:904), `пятница` (app.js:816),
  `ветка:` (app.js:1469 / 1764 / 1922), `срок:` (app.js:1468 / 1767), `Текст изменён` (app.js:1414).
- **served-bytes pin (T3)**: after deploy merge, fetch `localhost:8080/js/app.js` and
  `dropingcat.github.io/livenotepad/js/app.js`; both must contain the guard lines (LF-guard ×2) and
  0 needle matches; positive pins present in served text.
- **browser step (T3, relay)**: live firefox tab — date header + chip no longer mojibake in DOM;
  if relay unavailable, appendix protocol from this doc + manual user confirmation + header line
  written to `.opencode/.tmp` evidence.

## fix-encoding-enter overlap verdict

`openspec/changes/fix-encoding-enter/` (untracked, foreign in-flight) was read FIRST. Its
`specs/specs.md` S1 already maps the same literal class: `index.html:311` `#dateTitle` «РЎРµРіРѕРґРЅСЏ»,
`app.js:901` (this change's line 904 after drift), toast «С‚РµРєСЃС‚ РёР·РјРµРЅС‘РЅ» (1411/1486 there,
1414 here), PHRASES (1434 there, 1437 here), footer (1503–1507 there, 1506–1507 here), monitor
(1662/1726 there, 1706/1708 here). Its scope is `www/index.html` + `www/js/app.js`; this change adds
the `app.js`-only date/month/weekday arrays (lines 780–818) and the legacy IDB 5-row manifest, which
fix-encoding-enter does NOT cover. **Verdict: overlap on the app.js literal class is real; reuse its
reverse-transform wording (per-run win1251→utf8, clean runs untouched, footer excluded). Do NOT
duplicate scope into this change — the index.html rows belong to fix-encoding-enter; the app.js
date-literal rows + IDB manifest belong here. No merge of the foreign dir.**

## Notes

- Footer «Живой блокнот · v0.51» renders clean = exclusion from the map (do not rewrite).
- `time.js` is clean — out of scope for T2 re-encode (T1 decision, evidence above).
- Transport (meta charset, serve charset=utf-8, served==disk) is NOT in scope.
- node --test baseline (real output, read-only verify): `# fail 0`, `# cancelled 0`,
  `# skipped 0`, `# duration_ms 878.7629` — classifier/pwa/sheets/app all green.
- T2/T3 rows in tasks.md are filled from this map by T1 (this task). No www/* or test/* edits in T1.