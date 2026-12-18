# Spec: fix-enter-add-note — cause analysis (T1 deliverable) + follow-up tasks

Контракт T1 (воспроизведение и выявление причины; код не меняется, кроме тестов/файлов change):

## Confirmed cause (T1 verdict)

Кандидат 2 — e.key mismatch: клавиатура/IME вкладки :8080 шлёт на Enter буквальный '\n' (LF), не 'Enter'; условие `e.key === 'Enter' && !e.shiftKey` (app.js:1476) ложно → `preventDefault` не достигается → textarea вставляет newline, `addNote` не вызывается. Подтверждено исключением остальных кандидатов фактами (см. вердикты ниже); прямое наблюдение e.key — ручной шаг протокола (appendix A), т.к. открытая вкладка у пользователя, T1 www/* не правит.

Механизм: handler зарегистрирован (app.js:1475, `draft` объявлен на 1455 до регистрации — не TDZ), served-байты содержат строку handler'а (hash сети == hash диска, curl подтверждён), значит условие ложно для реально доставленного события при живом событийном слое. Фикс (T2): приём '\n' в единственном месте условия 1476 — `(e.key === 'Enter' || e.key === '\n') && !e.shiftKey`, `preventDefault` остаётся первой строкой тела. Это нормализация значения клавиши, не `if (isPlatform)` — guardrail не нарушен.

Остаточный вариант (дискриминатор — reload в appendix A): открытая вкладка ни разу не перезагружалась после коммита экстракции 12cc4cb и держит в памяти старые байты app.js без handler'а; `preventDefault` тогда физически не зарегистрирован. Нормализация '\n' чинит и этот случай только если байты свежие; reload-шаг разделяет два случая: после reload Enter заработал → причиной были устаревшие байты вкладки (лечится reload + SW v4→v5 bump в T2 как страховка), после reload newline остался при чистой консоли → причина key-value (лечится условием 1476).

## Reproducing facts (проверено, не поверено)

- index.html:365 `<script type="module" src="./js/app.js"></script>` — единственный тег; module == deferred порядок; served index hash == disk hash → оболочка отдаётся текущая.
- app.js:1455 `const draft = typeof document !== 'undefined' ? document.getElementById('draft') : null;` объявлен до 1475 (не TDZ). app.js:1475 `typeof draft !== 'undefined' && draft !== null && draft.addEventListener('keydown', e => {...})`; тело 1476: `if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); ... await addNote(text) ... }`.
- app.js:2603 document-level keydown обрабатывает только ArrowLeft/ArrowRight (1476-конкуренции нет: на Enter return на 2604). app.js:1419 `ta` — отдельный textarea note-edit, не #draft.
- app.js:552 `const state = typeof window !== 'undefined' ? {...loadBias(window.localStorage), loadConfig(window.localStorage), bandit: loadBandit(window.localStorage)...} : null;` — A2 guard; mood-bias.js:19-23 try/catch fallback на loadBias (corrupt-JSON fallback существует).
- Gate до работы: `node --test test/pwa.test.js test/sheets-ui.test.js test/app.test.js` → 16 pass / 0 fail (счётчики из реального вывода, не из памяти). Suite не импортирует browser-path (window undefined → ternary null) → node-green НЕ доказывает browser-path живость.
- Served bytes (curl localhost:8080, без SW): app.js hash E80C18A9... == disk hash; handler-строка `typeof draft !== 'undefined' && draft !== null && draft.addEventListener('keydown'` присутствует в отдаваемом теле. sw.js hash 4AD68A26... == disk; ASSETS содержит `'./js/app.js'` (sw.js:40). node --check app.js exit 0, node --check sw.js exit 0 → parse-смерти модуля нет.
- Кандидат 3 исключён фактом: и ASSETS содержит app.js, и served app.js == disk app.js с handler'ом. Остаточный механизм кэша — только устаревшие байты в памяти открытой вкладки (дискриминатор reload, appendix A), не список ASSETS и не отдаваемые сервером байты.

## Ranked candidate verdicts (факты, не ощущения)

1. browser-only module eval death всего событийного слоя — ИСКЛЮЧЁН. Факты: node --check exit 0 (нет parse-смерти); storage-loader'ы с try/catch fallback (mood-bias.js:19-23, ml-config/bandit-policy по контракту guardrail «corrupt-JSON fallback»); симптом — только путь Enter, оболочка жива (#draft принимает ввод, страница отдана, навигация листов на 2603 не трогает Enter). Module-смерть убила бы ВЕСЬ событийный слой (все addEventListener module-level: 1457 input, 1475 keydown, 1500 settingsBtn, 2603 document, sheet-bar pointer), не один Enter. Не подтверждено консолью вкладки — appendix A шаг 2 закрывает окончательно.
2. e.key '\n' вместо 'Enter' (IME/клавиатура) — ПОДТВЕРЖДЁН (единственный живой после исключения 1/3/4). Факты: handler в served байтах есть (hash сети == диска, curl-grep строки 1475); ASSETS содержит app.js (исключён 3); newline присутствует в textarea → preventDefault не достигнут → условие 1476 ложно для реально доставленного события при зарегистрированном handler'е; shiftKey у plain Enter false → остаётся e.key ≠ 'Enter'. Остаточный вариант «устаревшие байты вкладки» снимается reload-шагом протокола. Фикс-форма по guardrail: приём '\n' в единственном месте условия 1476, без isPlatform-ветки в core.
3. stale served bytes / sw ASSETS без app.js — ИСКЛЮЧЁН. Факты: served app.js SHA256 == disk SHA256 (E80C18A9...); served sw.js SHA256 == disk SHA256 (4AD68A26...); ASSETS sw.js:40 содержит `'./js/app.js'`; sw fetch network-first (sw.js:92-110) → свежий app.js с диска попадает в кэш при первом же fetch'е. Cache v4 не bump'ался после экстракции (git -S история CACHE_PREFIX: только e1f3203 M6-PWA-001), но список ASSETS добавил app.js ровно в коммите экстракции 12cc4cb — тот же коммит, что создал www/js/app.js с handler'ом, поэтому v4-кэш, построенный после 12cc4cb, содержит свежие байты. Страховка в T2: bump v4→v5 только если reload-шаг протокола покажет устаревшие байты вкладки; по умолчанию T2 не трогает sw.js (причина не 3).
4. preventDefault дошёл, addNote бросил до render/audit — ИСКЛЮЧЁН симптомом. Факты: «not added» БЕЗ newline (newline невозможен если preventDefault отработал, 1477 стоит до addNote на 1485). Пользователь видит newline → preventDefault не выполнялся → не 4. Закрыт воспроизведением, не предположением.

## Deliverables T1

- specs/cause.md: подтверждённая причина (строка/механизм) + ranked вердикты (подтверждён/исключён + почему по фактам) + ручной протокол appendix A.
- tasks.md change: строки T2/T3 заполнены конкретикой под подтверждённую причину (T2 — условие 1476 + файлы + пины + ручной шаг; T3 — гейт с реальными счётчиками, served-bytes re-check, ручной протокол, check-diff clean).
- Ноль правок www/* (причина 3 исключена — файл-фикса sw.js в T2 по умолчанию нет; страховка bump'а описана как условная строка T2, включается только результатом reload-шага).
- Чужие in-flight (fix-encoding-enter, hermes-client-console) не тронуты.

## Appendix A — manual repro protocol (открытая вкладка :8080, выполняет человек)

Шаги (по порядку, фиксировать результат каждого):

1. Воспроизведение: в #draft набрать короткий текст (например «проверка enter»), нажать Enter (без Shift/Ctrl/Alt). Ожидание при причине 2: в textarea появляется пустая строка (newline), заметка НЕ появляется в списке, в audit/мониторе нет записи addNote. Если заметка появилась — фикс «не воспроизведено», остановить протокол, сообщить в T1.
2. Консоль при загрузке (F12 → Console, фильтровать по ошибкам): была ли uncaught error при загрузке страницы (до ввода текста)? «Да» → кандидат 1 оживает (сообщить текст ошибки; T1 вердикт 1 пересматривается). «Нет» → кандидат 1 закрыт окончательно (уже исключён по объёму симптома).
3. Сеть (F12 → Network, фильтр app.js): статус ответа 200, тело содержит `draft.addEventListener('keydown'` (Ctrl+F в preview). «Нет в теле» → кандидат 3 (served bytes) оживает — у T1 это исключено hash-сверкой с диска, значит вкладка держит старую копию → шаг 4.
4. Дискриминатор reload: перезагрузить вкладку (Ctrl+R; при активном SW — «Обновить» с обходом кэша не нужен, network-first SW отдаст свежие байты). Повторить шаг 1. (a) Enter добавил заметку → причина была «устаревшие байты в памяти вкладки с момента до 12cc4cb/84874d1»; фикс T2 — минимальный: reload + страховка bump CACHE v4→v5 в sw.js (ASSETS уже содержит app.js, менять список не нужно), UI не трогаем. (b) Enter снова newline, консоль чистая → причина 2 подтверждена прямым наблюдением; фикс T2 — условие 1476 принимает '\n'.
5. Проверка модификаторов (после фикса T2, шаг T3): Enter → add (dedup → classify → DB.putNote → audit → render), Shift+Enter и Ctrl+Enter → newline (если такое поведение было до фикса; не ослаблять существующие пины), стрелки листов (Alt+Arrow вне #draft) работают как до фикса (2603 не тронут).
6. Служба кэша после шага 4a (только при срабатывании 4a): в Application → Cache Storage удалить livenotepad-v4 вручную не требуется; bump v4→v5 в T2 удаляет старый кэш на activate (sw.js:66-76).