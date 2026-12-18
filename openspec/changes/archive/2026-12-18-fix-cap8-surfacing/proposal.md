# Proposal: fix-cap8-surfacing

## Why

Свёрнутые в капсулу заметки не имели никакого следа в интерфейсе: при 8+ низкосалентных строках `partitionNotes` уводил их в `capsule.hidden`, а рендер показывал только surfaced-строки — пользователь видел «пропавшие» заметки без головы капсулы, без переключателя и без счётчика на панели листов (решение C1b: формулу 8/θ1.5 не пересматривать, сделать скрытое видимым).

## What Changes

- В `#list` на месте головы капсулы рендерится `CollapsedGroup`: «Капсула · N» + нативная кнопка-toggle `data-action=toggle-capsule` с `aria-expanded`, синхронизированная с единственным состоянием `capsuleUi.open` (второго состояния/аккордеона нет).
- Тело капсулы рендерится только при `open`; при `hidden = 0` капсула и счётчик не рендерятся вовсе.
- `sheets.js`: точка-счётчик `SheetBarCountDot` на главном листе и на каждой ветке-листе при `partitionNotes(sheetKey).hidden > 0`.
- CSS `.capsule.collapsed-group` / `.count-dot` / toggle + `:focus-visible` кольцо на токенах DESIGN.md; клавиатура Enter/Space на нативной кнопке.
- Пины: `test/app.test.js` — 7 контрактов (порог 8, единый toggle, счётчик только при hidden>0, отсутствие хрома при hidden 0, a11y).

## Impact

- Affected specs: `ui-sheet` (рендер листа), `priority` (салентность/порог капсулы)
- Affected code: `www/js/app.js`, `www/js/sheets.js`, `www/js/capsule-ui.js`, `www/css/platform.css`, `index.html`, `test/app.test.js`
