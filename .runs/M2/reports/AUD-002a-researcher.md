# AUD-002a — researcher report (ответы Q1–Q9)

Карта: `M2-AUD-002a`. Дата: 2026-11-23. Роль: `researcher` (контракт 08 §2/§5/§6.2; цепочка 10 §5). Код, тесты, план, отчёты и `PROBLEMS_REGISTER.md` **не правились**. TD не регистрировались. Временные скрипты и артефакты — `C:\Temp\opencode\` (вне проекта).

## 0. Ревизии, дрейф и воспроизводимость

Во время работы файл `www/index.html` правился другим звеном (AUDIT-001, `www/js/audit.js` появился 23:55:44). Поэтому все утверждения привязаны к хэшу.

| Момент | `sha256` `www/index.html` | Комментарий |
|---|---|---|
| Основные эксперименты Q1/Q2/Q4/Q6/Q8 (20:51–20:55 UTC) | `758824124e0507a8e30f61f37dc7c902c9e121b3034cb285b0891a3d2d8e390b` | ревизия APPROVE карты 002a |
| Проверка LAN http (20:57 UTC) | `2c51b99a…`, затем `45f9781b…` | дрейф из-за AUDIT-001; на факты о `crypto` не влияет |
| Отчёт (после 21:00 UTC) | `53B79466…`, затем `d98d16b1b3bf4f6b5407afbc9aa08181b6d0f496ed8cecb5ba644b3d0ed3777` | тела `exportAll/exportNotes/exportLearning/exportLogs/importAll/downloadJSON` **идентичны** ревизии `7588241…`; функции сдвинуты на **+100** строк (`exportAll` 1151→1251 и т.д.) |

Доказательство неизменности функций: `node -e` вытащил тела четырёх экспортёров из текущего файла — совпадают с прочитанными в ревизии `7588241…` (только номера строк). `getSnapshot` в текущем файле **отсутствует** (`Select-String -Pattern getSnapshot` → пусто). `www/js/import.js` не менялся с 23:21:52 (до экспериментов).

Текущее состояние сюиты (наблюдение, не оценка): `npm test` → `# tests 194 # pass 194 # fail 0` (было 171 в 002a; +23 теста `test/audit.test.js` от AUDIT-001).

Артефакты экспериментов (все в `C:\Temp\opencode`):

| Файл | Что внутри |
|---|---|
| `art/a2-q1-http.json`, `art/a2-q1-loopback.json`, `art/a2-q1-filetmp.json`, `art/a2-q1-appfile.json`, `art/a2-q1-lan.json`, `art/a2-q1-lan-fallback.json` | Q1: `crypto.subtle`/`randomUUID` по контекстам |
| `art/a2-q2-browser.json` | Q2: канонизация и хэш в браузере (7/7) |
| `art/a2-q5-result.json`, `art/out/*.json` | Q3/Q5: прототип `buildExport`, 4 файла, сценарии |
| `art/a2-q4.json` | Q4: DB не меняется, recovery (7/7) |
| `art/a2-q6.json` | Q6: прогон через старый `importAll` (8/8) |
| `art/a2-q7-result.json` | Q7: `mode`/replace, карта `sections` (plan-shape) |
| `art/a2-q9-result.json` | Q9: матрица версий |
| `art/a2-q8-download.json` | Q8: скачивание в headless (11/11) |
| `art/a2-q3-bench.json` (stdout сохранён в отчёте), `art/a2-q9-result.json` | цена хэширования, матрица |

Команды воспроизведения:

```
node C:\Temp\opencode\app-gate.mjs http://localhost:8080 C:\Temp\opencode\a2-q1-browser.js C:\Temp\opencode\art\a2-q1-http.json "…\www\index.html"
node C:\Temp\opencode\app-gate.mjs "http://192.168.1.100:8080" C:\Temp\opencode\a2-q1-browser.js C:\Temp\opencode\art\a2-q1-lan.json
node C:\Temp\opencode\app-gate.mjs "file:///C:/Temp/opencode/a2-q1-file.html" C:\Temp\opencode\a2-q1-browser.js C:\Temp\opencode\art\a2-q1-filetmp.json
node --test C:\Temp\opencode\a2-q2.test.mjs
node --test C:\Temp\opencode\a2-a09.test.mjs
node C:\Temp\opencode\a2-q5-run.mjs
node C:\Temp\opencode\a2-q3-scenarios.mjs
node C:\Temp\opencode\a2-q3-bench.mjs
node C:\Temp\opencode\a2-q7-run.mjs
node C:\Temp\opencode\a2-q9-run.mjs
node C:\Temp\opencode\a2-q8-download.mjs
```

---

## 1. Ответы Q1–Q9

### Q1. `crypto.subtle` / `node:crypto` / `randomUUID` по контекстам

**Ответ.** `crypto.subtle.digest('SHA-256', …)` доступен в Chrome 158 на `http://localhost:8080` и на `file://`, и в Node 22 (`node:crypto` + `crypto.webcrypto`); hex совпадает **побайтово**. Но в **небезопасном** контексте (`http://192.168.1.100:8080`, т.е. открытие с телефона по LAN) `crypto.subtle` и `crypto.randomUUID` **отсутствуют** (`isSecureContext=false`), `crypto.getRandomValues` работает. Приложение на LAN при этом грузится и работает (проверено). На `file://` приложение как модуль **не загружается** (ES-модули блокируются CORS, `list` пуст), поэтому сценарий «экспорт из `file://`» в Chrome фактически не существует — но `crypto` там secure.

Как сравнивать hex: `sha256:` + **lowercase** hex, строгое равенство строк после `toLowerCase()`; timing-safe сравнение не нужно (не секрет, не аутентификация). Хэшировать **UTF-8-байты** канонической строки (`TextEncoder` в браузере, `update(s,'utf8')` в Node), не UTF-16: для русского текста длины различаются (391 UTF-16 vs 399 байт UTF-8 в тестовом векторе) — иначе хэши разойдутся.

| Контекст | `isSecureContext` | `subtle.digest` | `randomUUID` | `getRandomValues` |
|---|---|---|---|---|
| `http://localhost:8080` (Chromium 158.0.8127.36) | true | **есть** | есть | есть |
| `http://127.0.0.1:8080` | true (loopback trustworthy) | есть | есть | есть |
| `file:///C:/Temp/opencode/a2-q1-file.html` | true | **есть** | есть | есть |
| `file:///…/www/index.html` | true | есть (но модуль приложения не грузится) | есть | есть |
| `http://192.168.1.100:8080` | **false** | **нет** | **нет** | есть |
| Node 22.23.1 (`node:crypto` / `webcrypto.subtle`) | — | есть | есть | — |

Значения-векторы (совпали во всех контекстах): `sha256("x") = 2d711642…1a4881`, `sha256("привет") = e58f1e8c…da5cab2`, `sha256("") = e3b0c442…b855`, `sha256('{"b":1,"a":2}') → digest of '{"a":2,"b":1}' = d3626ac3…af7a772`.

**Доказательство.** `art/a2-q1-http.json` (`hasSubtleDigest:true`, `digest-x` = node-вектор, `consoleErrors:[]`), `art/a2-q1-loopback.json` (`http://127.0.0.1:8080`: `isSecureContext:true`, `subtle:true`, тот же hex), `art/a2-q1-filetmp.json` (`protocol:"file:"`, `isSecureContext:true`, тот же hex), `art/a2-q1-appfile.json` (`app-module-loaded: pass:false`, `listHtmlLen:0`), `art/a2-q1-lan.json` (`isSecureContext:false`, `hasSubtleDigest:false`, `randomUUID: "crypto.randomUUID is not a function"`), `art/a2-q1-lan-fallback.json` (`getRandomValues` работает, приложение загрузилось), `a2-q1-node.mjs` (node-векторы, `equal:true`).

**Статус: pass.** `[UNVERIFIED]`: WebView/Capacitor (M6) — сборки нет; ожидание по спецификации: `https://localhost`/`capacitor://localhost` — potentially trustworthy → `subtle` есть, но это нужно измерить на устройстве. Практический вывод: **основной риск не `file://`, а LAN-http с телефона** (см. A-15, F-3).

---

### Q2. Канонический JSON: эталонный алгоритм

**Ответ.** Эталон — рекурсивная детерминированная сериализация без нормализации Unicode:

```js
function canonicalJson(v) {
  if (v === null) return 'null';
  const t = typeof v;
  if (t === 'number') {
    if (!Number.isFinite(v)) throw new Error('NaN/Infinity запрещены');
    if (Object.is(v, -0)) return '0';
    return JSON.stringify(v);                 // ECMAScript shortest round-trip
  }
  if (t === 'string') return JSON.stringify(v); // UTF-16 code units, \uXXXX для управления
  if (t === 'boolean') return v ? 'true' : 'false';
  if (Array.isArray(v)) return '[' + v.map(x => { if (x === undefined) throw new Error('undefined в массиве'); return canonicalJson(x); }).join(',') + ']';
  if (t === 'object') {
    const ks = Object.keys(v).filter(k => v[k] !== undefined).sort(); // sort() = UTF-16 code unit
    return '{' + ks.map(k => JSON.stringify(k) + ':' + canonicalJson(v[k])).join(',') + '}';
  }
  throw new Error('неподдерживаемый тип ' + t);
}
```

Правила (каждое проверено тестом):

| Правило | Решение | Почему |
|---|---|---|
| Глубина сортировки ключей | **рекурсивно, на любом уровне** | иначе перестановка во вложенном `context` меняет хэш |
| Критерий сортировки | `Array.sort()` по умолчанию = **UTF-16 code unit**, не `localeCompare` | `localeCompare` зависит от локали/ICU; на кириллице порядок другой (`Ё` U+0401 < `а` U+0430 по code unit; locale — наоборот) |
| Порядок массивов | **сохраняется** | массив — упорядоченная последовательность; перестановка = другие данные |
| `undefined` в объекте | **отбрасывается** | совпадает с `JSON.stringify` |
| `undefined` в массиве | **reject** (throw) | `JSON.stringify` дал бы `null` — это тихая подмена данных |
| `NaN`/`±Infinity` | **reject** | `JSON.stringify` даёт `null` — тихая порча; в данных таких чисел быть не должно (валидатор и так требует конечные числа) |
| `-0` | **нормализуется в `0`** | `JSON.stringify(-0) === "0"`; `Object.is` различает, JSON — нет |
| Числа | семантика `JSON.stringify` (shortest round-trip): `1e21` → `"1e+21"`, `0.1+0.2` → `"0.30000000000000004"`, `1.0` → `"1"` | одинаково в V8/Node/Chrome; явно зафиксировать в спецификации |
| Unicode | **`normalize()` НЕ вызывать** | канонизация должна хэшировать именно хранимые строки; `NFC`/`NFD` — разные code point sequences (`й` = U+0439 vs `и`+U+0306), разные байты и разные хэши. Нормализация в хэше скрыла бы реальное изменение данных и создала бы «одинаковый хэш у разных данных» |
| Хэш | SHA-256 по **UTF-8** байтам строки, `sha256:`+hex | см. Q1 |
| Прочие типы (`function`, `symbol`, `bigint`) | reject | в JSON их нет |

Свойство (проверено): перестановка ключей на **любом** уровне не меняет хэш; порядок массивов меняет. Тест: 300 случайных вложенных объектов с кириллицей (`слово`, `й`, `й`, `Ёлка`) и рекурсивным шаффлом ключей — 300/300 одинаковый канонический вид; плюс реалистичный экспорт с перестановкой на верхнем уровне и внутри каждой записи.

**Доказательство.** `a2-q2.test.mjs` → `# tests 11 # pass 11 # fail 0`; `art/a2-q2-browser.json` → 7/7; каноническая строка и хэш **совпали** между Node и браузером: `0abaac6f02ba297337b02dc855a2aa4feba20bc2da25d619742e7c9646cffc1f` (391 code unit, 399 UTF-8 байт). Сортировка с суррогатами: `{"z":2,"😀":1}` (0x7A < 0xD83D) — зафиксировано тестом.

**Статус: pass.** Замечание: «одинаковый хэш при перестановке ключей» верно только для **объектов**; массивы намеренно упорядочены. Импортёр обязан **переканонизировать `data` из распарсенного JSON** и никогда не хэшировать байты файла: pretty-print (`JSON.stringify(data,null,2)` в `downloadJSON`) и порядок ключей меняют байты, но не `data` (тест «pretty vs compact → одинаковый хэш»).

---

### Q3. Что хэшировать: `data`, `data`+манифест или байты файла

**Ответ.** Хэшировать **только `data`** (канонический JSON), а целостность манифеста обеспечивать **тремя дешёвыми инвариантами**, не криптографией:

1. `counts[key] === data[key].length` для каждой присутствующей секции и наоборот (нет лишних ключей).
2. `mode === 'full'` ⇔ присутствуют ровно 4 секции; `mode === 'partial'` ⇔ меньше 4.
3. `sections` (карта присутствия) ⇔ множество ключей `data`.

Байты файла хэшировать **нельзя**: импортёр их не воспроизведёт (pretty-print, порядок ключей, `\uXXXX`, пробелы, BOM, переводы строк), а экспортёр — не должен зависеть от косметики. `data`+манифест — **избыточно**: всё, что влияет на импорт, либо в `data`, либо ловится инвариантами; `exportedAt/exportId/appVersion/tuning` на импорт не влияют (`tuning` игнорируется по D2).

Проверено на прототипе (файл формата 4, `sections` — boolean-карта, как в DoD плана):

| Сценарий правки | Что ловит | Результат |
|---|---|---|
| текст/поле заметки, любая запись `data` | checksum | **error** «checksum не совпадает» |
| добавить неизвестное поле в заметку | checksum | **error** |
| `counts.notes` 5→4 | инвариант 1 | **error** «counts.notes=4, фактически 5» |
| лишний ключ в `counts` | инвариант 1 | **error** |
| `sections.notes=false` при наличии notes / лишний ключ | инвариант 3 | **error** |
| `mode: full→partial` (и наоборот) | инвариант 2 | **error** |
| `mode=full` на частичном файле (подделка) | инвариант 2 | **error** |
| `exportedAt` | — (метаданные) | ok |
| `tuning` | — (игнорируется, D2) | ok |
| `exportId` | — (метаданные) | ok |
| `schemaVersion 4→3` | — (только текст warning) | ok + warning |
| перестановка ключей во всём `data` | канонизация | ok |

Цена: канонизация+хэш 3.5 МБ (5 000 заметок + 20 000 логов) — **149 мс + 8 мс**; 12 МБ (20 000/50 000) — 366 мс + 27 мс; добавление `counts`+`mode` в хэшируемый объект — **+0.5 мс** (то есть цена не аргумент, аргумент — чистота контракта). `prettyBytes` на том же наборе на 54 % больше `data` — лишний повод не хэшировать байты.

**Доказательство.** `art/a2-q5-result.json` (12 сценариев, все совпали с ожиданием), `a2-q3-scenarios.mjs` (12 правок манифеста/данных), `a2-q3-bench.mjs` (замеры).

**Статус: pass.** Рекомендация совпадает с §6 дизайна в части «хэш `data`», но §6 нужно дополнить инвариантами и запретом хэшировать байты.

---

### Q4. Отсутствие/несовпадение checksum и путь восстановления

**Ответ.** Политика §7.2/§14.4 рабочая: отсутствие — warning (импорт возможен после подтверждения), несовпадение — **error до любой записи**. Безопасный путь ручной правки существует и **не ослабляет защиту по умолчанию**:

1. **Штатный путь (уже есть):** пользователь удаляет строку `checksum` из JSON → файл становится «без checksum» → warning + подтверждение → импорт. Это проверено: правка применяется, предупреждение показывается.
2. **Рекомендуемый UX (002b):** при несовпадении показывать не только error, но и инструкцию + кнопку «Импортировать без проверки — только объединить». Кнопка **никогда** не разрешает replace, логирует `IMPORT result:ok, checksum:'skipped'`, и доступна только при `mode !== 'replace'`. Так пользователь не редактирует JSON руками, а защита остаётся: по умолчанию — отказ, обход — явный, неразрушающий и журналируемый.
3. **Не делать:** авто-игнор несовпадения, «мягкий» warning на несовпадение, приём повреждённого файла в режиме replace.

Что при error БД не меняется: структурно `importAll` возвращается по `validation.errors.length` **до** чтения БД и до `mergeAll` (`index.html:1186–1190` в ревизии `7588241…`), `validateImport` — чистая функция (`import.js:56–227`). Эмуляция на реальной IndexedDB: файл с изменённым текстом → `errors:["checksum не совпадает"]`, `wrote:false`, `counts` до/после `{notes:3,…}`, текст заметки `"первая"` не изменился.

Проверенные сценарии:

| Сценарий | Результат |
|---|---|
| (a) файл без `checksum` | warning «checksum отсутствует», импорт разрешён, правка применилась |
| (b) изменён один символ в `data` | error, записи нет, БД идентична |
| (c) изменён только `exportedAt` | ошибок нет (хэш `data` не изменился) → импорт разрешён |
| (d) частичный файл без `checksum` | warnings «частичный файл» + «checksum отсутствует», импорт разрешён |
| (e) восстановление: убрать `checksum` у повреждённого файла | warning + импорт прошёл |

**Доказательство.** `art/a2-q4.json` → 7/7 (`B-mismatch-blocks-import`, `B-db-unchanged`, `A-missing-checksum-warns-and-imports`, `D-partial-no-checksum-warns`, `E-recovery-by-removing-checksum`), `a2-q3-scenarios.mjs` (сценарий I).

**Статус: pass.** Оговорка: в продуктовом коде 002a проверки `checksum` ещё нет (план 002a: «`checksum` — карта 002b, в 002a не проверяется»), поэтому «error не трогает БД» подтверждено структурой потока + симуляцией, а не вызовом `importAll` с битым checksum. Это ожидаемо и закрывается в 002b тестом.

---

### Q5. Точные поля экспортёров и что такое `sections`

**Ответ.** Фактические поля сейчас (ревизия `7588241…`, тела совпадают с текущей):

| Поле | `exportAll` | `exportNotes` | `exportLearning` | `exportLogs` |
|---|---|---|---|---|
| `version` | ✓ `alpha-v0.3` | ✓ | ✓ | ✓ |
| `schemaVersion` | ✓ `3` | ✓ `3` | ✓ `3` | ✓ `3` |
| `exportedAt` | ✓ ISO | ✓ | ✓ | ✓ |
| `count` | — | ✓ `notes.length` | **—** | ✓ `logs.length` |
| `tuning` | ✓ `TUNING` | — | — | — |
| `notes` | ✓ | ✓ | — | — |
| `word_evidence` | ✓ | — | ✓ | — |
| `word_meta` | ✓ | — | ✓ | — |
| `training_log` | ✓ | — | — | — |
| `logs` | — | — | — | ✓ |
| **Всего ключей** | **8** | **5** | **5** | **5** |

Ни `format`, ни `formatVersion`, ни `exportId`, ни `mode`, ни `sections`, ни `counts`, ни `checksum` сейчас нет ни в одном экспортёре (grep по `checksum|canonical|formatVersion|exportId` по `www` и `test` — пусто).

`sections` в формате 4: **это не дубль `counts`**. DoD плана 002b (`docs/superpowers/plans/2026-11-23-m2-plan.md:71`) уже решил: «`sections` — карта присутствия (boolean), `counts` — длины». Дизайн §6 (строки 109–110) показывает в обоих одинаковые числа — **пример в дизайне ошибочен**, дизайн нужно привести к плану. Плюс коллизия имён: `validateImport` уже возвращает `sections` = **содержимое** секций (`import.js:59`); манифестный `sections` — другое. Рекомендация: внутри импортёра переименовать результат валидатора в `content` (или добавить отдельное `manifest`), чтобы `validation.sections` не путался с `input.sections`.

Прототип `buildExport` для всех четырёх кнопок (план-форма `sections`, `data` только с присутствующими ключами, `counts` ровно по ним):

| Кнопка | `mode` | `sections` | `counts` | `data` | Размер |
|---|---|---|---|---|---|
| `exportAll` | `full` | notes, word_evidence, word_meta, training_log = true | 5 / 3 / 2 / 12 | 4 секции | 5 958 Б |
| `exportNotes` | `partial` | notes=true, остальные false | notes 5 | notes | 3 754 Б |
| `exportLearning` | `partial` | word_evidence=true, word_meta=true | 3 / 2 | 2 секции | 1 332 Б |
| `exportLogs` | `partial` | training_log=true | 12 | training_log | 1 919 Б |

Все четыре файла: `buildExport` бросает при `counts.length !== data.length`; текущий `validateImport` принимает их без errors и с правильными `counts` (5/3/2/12), но с двумя лишними warnings (`tuning`, `schemaVersion: 4 вместо 3`) — это A-11. Предложенный валидатор (Q2/Q3) даёт **0 errors / 0 warnings** на всех четырёх.

`exportLogs` должен писать `training_log` (план 002b:71, дизайн §6:125), а `count` у частичных не нужен: длина есть в `counts`.

**Доказательство.** Прочитанные функции (`index.html` ревизии `7588241…`: 1151–1166, 1278–1284, 1286–1298, 1300–1306) + вывод текущего файла; `art/out/*-format4-plan-sections.json`; `art/a2-q5-result.json`; `art/a2-q7-result.json`.

**Статус: pass.** A-12 закрывается **решением в плане**, а не новым обсуждением; исправить нужно только текст дизайна §6.

---

### Q6. `logs` vs `training_log`: нужна ли обратная совместимость «вниз»

**Ответ.** Писать **только `training_log`**, ключ `logs` **не дублировать**. Прогон через старый `importAll` (снапшот `.runs/M2/before/AUD-002a/index.html:1182–1198`) даёт однозначный результат:

| Вход | Старый `importAll` (эмуляция 1:1 + реальная IndexedDB) | Текущий `validateImport` |
|---|---|---|
| формат 4 (`data` вложен), было 3 заметки / 2 лога | `clearAll()` → **0/0/0/0**: файл принят как «0 заметок», база стёрта | errors `[]`, counts 2/1/1/2 — корректен |
| старый `exportLogs` (`{logs:[…]}`), было 3 заметки / 2 лога | `clearAll()` → **0/0/0/0**: `logs` старый код **вообще не читает** | errors `[]`, `training_log: 1`, warning «logs → training_log» |

Вывод: дублирование `logs` **не спасает** старую версию — она не понимает ни `data`, ни `logs`; старый файл логов она тоже никогда не импортировала (это подтверждает §2.3 дизайна и объясняет, зачем вообще понадобился алиас). Обратная совместимость «вниз» через дубликат ключа невозможна; единственные меры — версия/предупреждение и откат через резервную копию, а не через файл.

Практически: (1) новый файл всегда `training_log`; (2) импорт по-прежнему принимает legacy `logs` (уже работает, тест `test/import.test.js:223`); (3) в релиз-ноте 002b явно: «файлы формата 4 нельзя импортировать в сборки до 002a — они сотрут базу»; (4) при одновременных `logs` и `training_log` — оставить текущий warning «logs отброшен» (он уже есть, тест :173), данные `logs` теряются осознанно.

**Доказательство.** `art/a2-q6.json` → 8/8 (`legacy-import-format4-result` = `{notes:0,evidence:0,meta:0,logs:0}` при сиде 3/0/0/2; `legacy-import-legacy-logs-result` = то же; `current-validator-*` — корректно); исходный код снапшота 1182–1198.

**Статус: pass.** Дополнительно: это **новая находка F-1 (MAJOR)** — потенциальная полная потеря данных при откате на старую сборку, её нельзя закрыть кодом экспорта.

---

### Q7. Достаточно ли `mode:'partial'` для запрета «заменить всё»

**Ответ.** `mode` — необходимое, но **недостаточное** условие; нужны три уровня:

1. **Схема:** `mode==='replace'` допустим только при `mode==='full'` **и** всех 4 секциях; `mode` обязан соответствовать набору секций (иначе error — проверено: подделка `mode=full` на частичном файле ловится инвариантом).
2. **UI:** для частичного файла кнопка «Заменить всё» **отсутствует/disabled** с текстом «частичный файл: только объединить»; для полного — двойной `confirm` с перечислением удаляемого (§14.1) и обязательная копия (002d).
3. **Пайплайн:** повторная проверка в момент записи (`if (replace && file.mode !== 'full') throw`), потому что UI-гард обходится вызовом функции/скриптом. Тест на уровне `planImport`/`importAll`, а не только на кнопке.

При попытке replace на partial: **блокировка до чтения БД** (error + toast), БД не меняется, событие `IMPORT result:error mode:'replace' details` (по желанию, 002c). «Двойной confirm» вместо ошибки — хуже: пользователь пройдёт два нажатия и потеряет обучение/логи.

Прототип: `canReplace(file) = file.mode === 'full'` → `exportAll:true`, `exportNotes/exportLearning/exportLogs:false`; legacy-файл без `mode` — **только merge** (рекомендация: не разрешать replace без явного `mode:'full'`, даже если все 4 секции на месте: старый файл мог быть усечён). `attempt(partial,{replace:true})` → `blocked:true, errors:["replace запрещён: mode=partial (только full-файл)"]`.

Важно по порядку карт: **002b не должен реализовывать replace вообще** — резервных копий (`backup`, DB v2) ещё нет, они в 002d (план:84–91). В 002b — экспорт + merge-импорт; replace приходит в 002d вместе с `createBackup`.

**Доказательство.** `art/a2-q7-result.json` (`replaceChecks`, `attempts`), `a2-export-proto.mjs` (`validateExportV4`), DoD плана 002b/002d.

**Статус: pass.** Продуктовое поведение «replace» в 002a/002b отсутствует по плану, поэтому проверялся прототип и правила, а не живая кнопка.

---

### Q8. Проверка скачивания в headless без зависимостей

**Ответ.** Работают **оба** варианта на Chrome 158.0.8127.36 (headless=new), CDP на чистом Node:

- **A. `Browser.setDownloadBehavior`** (browser-level, `{behavior:'allow', downloadPath, eventsEnabled:true}`) → клик по `#monExportAll` → файл реально появляется на диске (`livenotepad-full-2026-11-23T20-55-06.json`, 5 808 Б), парсится, поля на месте.
- **B. Перехват на странице** `URL.createObjectURL` + `HTMLAnchorElement.prototype.click` → Blob доступен, `blob.text()` даёт JSON, имя скачивания `livenotepad-full-….json`, страница не навигируется. Нужен только page-сессия (без browser-level WS).

Рекомендация для гейта 002b: **B как основной** (портативно, без записи на диск, без browser-level сессии и без гонки «файл ещё не дописан») + **A как дополнительный** шаг «реальное скачивание» один раз на полный экспорт. Для 002b-файла в B проверять: JSON парсится, `mode/sections/counts/checksum` присутствуют, `counts===lengths`, checksum пересчитывается тем же `canonicalJson` (можно вызвать `import('./js/export-format.js')` прямо в странице), имя `livenotepad-full-…json`.

Зафиксировано: **`stepCount: 11`, `passCount: 11`, `appHash: sha256:758824124e0507a8e30f61f37dc7c902c9e121b3034cb285b0891a3d2d8e390b`** (ревизия 002a). Артефакт: `art/a2-q8-download.json`.

**Доказательство.** `a2-q8-download.mjs` + артефакт (шаги `A-Browser.setDownloadBehavior`, `A-file-appeared`, `A-file-json-parses`, `B-blob-captured`, `B-anchor-click-intercepted`, `B-download-name`, `B-text-parses`, `B-no-page-navigation` — все `pass:true`, `consoleErrors:[]`).

**Статус: pass.** `[UNVERIFIED]`: iOS Safari / WebView — `HTMLAnchorElement.click()` + `download` там ведёт себя иначе; это зона M6.

---

### Q9. Матрица версий и решение по `CURRENT_SCHEMA_VERSION`

**Ответ.** Поднять `CURRENT_SCHEMA_VERSION` **до 4** и принимать **3 и 4**; `formatVersion` валидировать **отдельно**; `note.schemaVersion` **никогда** не сравнивать с версией файла и не переписывать.

Матрица (полный файл формата 4, `note.schemaVersion: 3`; прототип-валидатор; errors во всех клетках — **нет**, версии никогда не блокируют импорт):

| `schemaVersion` | `formatVersion` | warnings (предлагаемые) |
|---|---|---|
| 2 | absent | `formatVersion отсутствует (legacy)`; `schemaVersion 2 (старая схема), проверьте поля заметок` |
| 2 | 4 | `schemaVersion 2 (старая схема)…` |
| 2 | 5 | `formatVersion 5 новее 4`; `schemaVersion 2…` |
| 3 | absent | `formatVersion отсутствует`; `schemaVersion 3 (легаси-схема), данные совместимы` |
| 3 | 4 | `schemaVersion 3 (легаси-схема)…` |
| 3 | 5 | `formatVersion 5 новее 4`; `schemaVersion 3…` |
| 4 | absent | `formatVersion отсутствует` |
| **4** | **4** | **— (тишина)** |
| 4 | 5 | `formatVersion 5 новее 4` |
| absent | absent | `formatVersion отсутствует`; `schemaVersion отсутствует (legacy)` |
| absent | 4 | `schemaVersion отсутствует (legacy)` |
| absent | 5 | `formatVersion 5 новее 4`; `schemaVersion отсутствует` |

Сейчас (002a) картина другая: `formatVersion` **вообще не проверяется** (поле неизвестно коду — grep пуст), а `schemaVersion` сравнивается с 3 (`import.js:7,75–77`), поэтому **каждый** файл 002b получает ложный warning `schemaVersion: 4 вместо 3` (плюс `tuning`). Для файлов без `schemaVersion`/`formatVersion` предупреждений о версии нет вовсе (только `tuning`) — то есть текущий валидатор не различает legacy и «битую версию».

Правила (рекомендация, все проверены в матрице):

- `schemaVersion`: `4` → молча; `3` → warning «легаси-схема, данные совместимы»; `<3` → warning «старая схема, проверьте поля»; `>4` → warning «новее приложения, неизвестные поля игнорируются»; отсутствует → warning «legacy»; не целое → warning.
- `formatVersion`: `4` → молча; отсутствует → warning «legacy-файл»; `>4`/`<4` → warning; не целое → warning; `format !== 'livenotepad-export'` → warning.
- `mode`: соответствует набору секций, иначе **error** (Q7).
- `sections`/`counts`: инварианты Q3, иначе **error**.
- `checksum`: формат/несовпадение → **error**, отсутствие → **warning** (Q4).
- `note.schemaVersion` ∈ {3,4,absent} → молча (это версия записи, не файла); не целое → warning. Проверено: смена 3↔4/удаление не даёт версионных ошибок (и, разумеется, меняет checksum, потому что это `data`).
- DB v1→v2 (002d): **не связано** с `schemaVersion` файла; миграция `onupgradeneeded` создаёт `backup`, данные сохраняются. В импорте версия БД не участвует и ошибок не даёт.

Почему bump сейчас, а не в 002c: дизайн §6/§10 и DoD плана 002b уже фиксируют `schemaVersion: 4`; отклонение от DoD дороже, чем один warning на старых файлах. Смысл поля нужно записать явно: «версия схемы **записей**, которую гарантирует файл; 002c добавляет `eventId`, оставаясь в 4». Тогда `note.schemaVersion: 3` — нормально и не противоречит: запись ещё не получила новых полей, а контейнер уже 4. Если оркестратор предпочтёт «честные 3 в 002b и bump в 002c» — это тоже валидный вариант, но требует правки DoD и design §6; понижения риска он не даёт, только меньше warning'ов.

**Доказательство.** `art/a2-q9-result.json` (матрица 12 клеток + extras), `a2-q9-run.mjs`; текущее поведение — `art/a2-q5-result.json` (`schemaVersion: 4 вместо 3` на всех четырёх файлах) и grep отсутствия `formatVersion`.

**Статус: pass.**

---

## 2. Валидация утверждений аналитика (A-09, A-10, A-11, A-12, A-15, A-16)

| ID | Заявление аналитика | Как проверял | Вердикт | Уточнение |
|---|---|---|---|---|
| **A-09** | `exportAll` читает 4 store четырьмя отдельными `await` → torn snapshot | Чтение `index.html` (rev `7588241…`) 1151–1166; `DB.getAll*` 261–269; fake-IDB тест `a2-a09.test.mjs` | **pass** | Подтверждено: каждый `DB.getAllX()` открывает **свою** `readonly`-транзакцию; между чтениями возможна запись. Демо: 4 транзакции, заметка не попала, а её лог попал (`notes:1, logs:2`) — файл рассогласован. `DB.getSnapshot()` одной `readonly`-транзакцией на 4 store даёт консистентный снимок (2/2 теста). **Поправка:** «внести в DoD» — уже внесено, план 002b:71 содержит `DB.getSnapshot()` дословно; открыт только текст дизайна §6/§7. |
| **A-10** | Контракт checksum недоопределён | Дизайн §6:124 («`JSON.stringify` с сортировкой ключей»); grep `checksum|canonical` по `www`/`test` — пусто; прототип Q2/Q3 | **pass** | Подтверждено: нет глубины сортировки, порядка массивов, чисел, `undefined/NaN`, Unicode, объекта хэширования, процедуры повторной канонизации. Ответы Q2–Q4 закрывают все пункты + known-answer вектор. |
| **A-11** | Три версии смешаны; файл 002b сразу получит warning | `import.js:7` (`CURRENT_SCHEMA_VERSION = 3`), `75–77`; дизайн §6:104, §10:268; `index.html` (rev) 243 (DB v1), 453 (`schemaVersion: 3` в заметке); прогон 4 файлов | **pass** | Подтверждено эмпирически: все четыре файла формата 4 → warning `schemaVersion: 4 вместо 3` (+`tuning`). **Дополнение:** `formatVersion` сейчас не проверяется вообще — файл с `formatVersion: 99` проходит молча (это уже не «недоопределено», а отсутствие проверки). Ответ Q9 даёт правила и матрицу. |
| **A-12** | `sections` и `counts` в §6 идентичны; неясно, что такое `sections` | Дизайн §6:109–110; `import.js:59`; план 002b:71 | **pass, но не блокер** | Пример §6 действительно дублирует `counts`; коллизия с `validation.sections` реальна. **Но решение уже принято планом:** `sections` — boolean-карта присутствия, `counts` — длины. Исправить нужно **дизайн §6**, а не «решать до старта»; блокировки 002b нет, если кодер читает DoD плана. |
| **A-15** | Fallback «нет `crypto.subtle` → нет checksum» делает экспорт непроверяемым; `file://` vs localhost vs WebView не измерено | Q1: CDP на localhost, file://, LAN-http, Node | **pass (усилено)** | Измерено: localhost/file:// — `subtle` есть; **LAN-http с телефона — `subtle` и `randomUUID` отсутствуют**, приложение при этом работает. То есть fallback срабатывает именно в сценарии «проверить с телефона по Wi-Fi». `file://` для приложения нерелевантен (модуль не грузится). WebView/M6 — `[UNVERIFIED]`. Severity: minor → **MEDIUM** (продуктово заметно), лечится JS-fallback SHA-256 (getRandomValues доступен даже в insecure). |
| **A-16** | Событие `IMPORT` без `fileHash`; в 002b хэширование появится | Чтение `index.html` (rev) 1195–1204 (error) и 1235 (ok); дизайн §5.1:86, §7.1:142; план 002b:71 | **pass** | Поля события сейчас: `ts,type:'IMPORT',mode:'merge',source:'ui',result:'ok',counts` (ok) / `…result:'error',details` (error). Нет `fileHash`, `eventId`, `backupId`, `exportId`. **Поправка:** «не покрыт ни одним TD» верно, но покрыт **DoD 002b** («`IMPORT` пишет `fileHash`»), т.е. это не пробел, а задача 002b. Предложение — писать `fileHash` = `sha256:` hex **байтов файла** (не канонического `data`), плюс `exportId` из манифеста, если есть. |

---

## 3. Ledger источников

| # | Утверждение | Первичный источник | Подтверждено первичным? |
|---|---|---|---|
| Q1 | `subtle` есть на localhost/file://, нет на LAN-http; hex = node | CDP-эксперимент, `art/a2-q1-*.json`; `a2-q1-node.mjs` | да (эксперимент) |
| Q1 | `randomUUID` отсутствует в insecure-context, fallback есть | `art/a2-q1-lan.json`; `index.html:531` (текущая), `audit.js:30–34` | да (код + эксперимент) |
| Q1 | `file://` приложение не грузится | `art/a2-q1-appfile.json` | да (эксперимент) |
| Q2 | Алгоритм канонизации, 11 свойств | `a2-canon.mjs`, `a2-q2.test.mjs` (11/11); `art/a2-q2-browser.json` (7/7) | да (код + тесты) |
| Q2 | Browser/Node дают один хэш | `0abaac6f…` в обоих артефактах | да (эксперимент) |
| Q3 | Хэш `data` + 3 инварианта покрывают семантику | `art/a2-q5-result.json`, `a2-q3-scenarios.mjs` | да (прототип) |
| Q3 | Цена канонизации/хэша | `a2-q3-bench.mjs` | да (замер) |
| Q4 | Mismatch → error, БД не меняется; recovery через удаление checksum | `art/a2-q4.json`; поток `index.html:1186–1190` (rev) | да (код + эксперимент) |
| Q4 | Политика «нет — warning, несовпадение — error» | дизайн §7.2:154/160, §14.4:305 | да (спецификация) |
| Q5 | Поля четырёх экспортёров | `index.html:1151–1166,1278–1306` (rev) + текущий файл | да (код) |
| Q5 | `sections` = boolean-карта, `counts` = длины | план 002b:71 | да (план) |
| Q5 | Пример §6 дублирует `counts` | дизайн §6:109–110 | да (спецификация) |
| Q6 | Старый `importAll` стирает БД на формате 4 и не читает `logs` | снапшот `.runs/M2/before/AUD-002a/index.html:1182–1198`; `art/a2-q6.json` | да (код + эксперимент) |
| Q7 | Replace только для `mode:'full'`; 002b без replace | `art/a2-q7-result.json`; план 002b:71 vs 002d:87 | да (прототип + план) |
| Q8 | Скачивание проверяемо двумя способами; 11/11 | `art/a2-q8-download.json`, `a2-q8-download.mjs` | да (эксперимент) |
| Q9 | Матрица версий, решения | `art/a2-q9-result.json`; `import.js:7,75–77`; дизайн §6/§10 | да (код + эксперимент) |
| A-09 | 4 отдельные транзакции → torn | `index.html:1151–1166,261–269` (rev); `a2-a09.test.mjs` (2/2) | да |
| A-16 | Поля `IMPORT` без `fileHash` | `index.html:1195–1204,1235` (rev) | да |

---

## 4. Новые находки

| ID | Sev | Где | Суть | Доказательство | Что делать |
|---|---|---|---|---|---|
| **F-1** | **MAJOR** | экспорт 002b × старая сборка (`importAll` снапшота 1182–1198) | Старая сборка на файле формата 4 делает `clearAll()` и **не пишет ничего** (секции на верхнем уровне отсутствуют) → полная потеря данных. Дублирование `logs` не помогает. | `art/a2-q6.json`: сид 3 заметки/2 лога → после «импорта» `0/0/0/0` | релиз-нота/версионный гейт; откат — только через `backup`/снапшот БД; **не** делать legacy-зеркало секций |
| **F-2** | **MAJOR** | `importAll` 1208–1213 (rev) | Текущее состояние для `planImport` читается **четырьмя** отдельными транзакциями (`Promise.all`) → «рваная» база плана; вместе с записью всех строк (TD-DEV-5) даёт окно lost update и план по несогласованному состоянию | Код 1208–1213 + `DB.getAll*` 261–269; fake-демо A-09 | использовать `DB.getSnapshot()` и в импорте (не только в экспорте); добавить в DoD 002b/002c |
| **F-3** | **MAJOR (продукт)** | LAN-http `http://192.168.1.100:8080` | `isSecureContext=false` → нет `crypto.subtle` и `randomUUID`; fallback §6 означает «файл без checksum» при тестировании с телефона | `art/a2-q1-lan.json`, `art/a2-q1-lan-fallback.json` | JS-fallback SHA-256 в `export-format.js` (getRandomValues доступен) **или** https для M6; иначе DoD «checksum проверен» недостижим на телефоне |
| **F-4** | MEDIUM (док) | дизайн §6:109–110 vs план 002b:71 | `sections` описан как дубль `counts`, план — boolean-карта. Кодер может реализовать по дизайну | чтение обоих | привести §6 к плану до диспатча 002b |
| **F-5** | MEDIUM (док/процесс) | отчёт аналитика A-09/A-16 vs план 002b:71 | Аналитик предлагает «внести в DoD» то, что **уже** в DoD (`getSnapshot`, `fileHash`, `exportLogs→training_log`) | план:71 | не дублировать работу; в отчётах ссылаться на DoD |
| **F-6** | MEDIUM | `import.js` (весь) | Манифест не проверяется: `formatVersion`, `sections`, `counts`, `mode` игнорируются; `formatVersion: 99` проходит молча; `counts` может лгать | grep пуст; `art/a2-q5-result.json`; `art/a2-q9-result.json` (extras) | инварианты Q3/Q9 в 002b |
| **F-7** | LOW | `downloadJSON` 1148 (rev) | `URL.revokeObjectURL(url)` сразу после `a.click()`; в Chrome 158 работает, но на iOS/Safari/WebView отзыв до старта скачивания — известный риск | код + Q8 (Chrome ok) | отзывать через `setTimeout(…, 0)`; M6 проверить |
| **F-8** | LOW | `counts` события `IMPORT` 1235 | В `counts` кладётся весь `plan.stats`, включая `stateChanges: []` и `legacyEvidence` — раздувает журнал и не соответствует §7.6 (`counts` — числа) | код 1235 + §7.6:236 | уже TD-DEV-6/A-03; учесть в 002c |
| **F-9** | LOW (для 002d) | replace-all (002d) | Полный файл с **пустыми** секциями валиден (`{notes:[]…}`) и в режиме replace сотрёт всё без дополнительного сигнала | `test/import.test.js` «пустые массивы валидны»; §7.2 | в 002d: если входящий итог = 0, а в базе > 0 — отдельное предупреждение/доп. подтверждение |
| **F-10** | ПРОЦЕСС | `www/index.html` | Во время аудита файл правился 4 раза (хэш `7588241…` → `2c51b99a…` → `45f9781b…` → `53B7946…` → `d98d16b1…`); номера строк в отчётах «плывут» | `Get-FileHash` в разное время; сдвиг +100 у экспортёров | все отчёты 002b+ — с `appHash`; ссылки — «функция + hash», не «голые» строки |
| **F-11** | LOW (для AUDIT-001) | текущая ревизия `d98d16b1…`, `index.html` ~1552 | На каждом старте приложения в консоли ошибка `[audit] DB addLog failed: Error: DB not initialized` — `Audit.log` пишет `APP_START` до `DB.init()`; DoD AUDIT-001 требует «консоль без ошибок», гейт с `consoleErrors:[]` не пройдёт | `art/a2-boot-localhost.json` (`consoleErrors:[{source:'console',text:'[audit] DB addLog failed…'}]`), воспроизведено на localhost и 127.0.0.1 | вне карты 002a: передать оркестратору AUDIT-001; лечится очередью/отложенным flush до `DB.isReady()` |

---

## 5. Рекомендации для 002b

1. **R1 (Q1/A-15).** `checksumOf(data, digest)` с инъекцией `digest`: в браузере `crypto.subtle` → hex; при отсутствии `subtle` — **чистый JS SHA-256** (без зависимостей, ~1.5 КБ) или явный флаг `digest:'sha256-js'` в артефакте. Без этого экспорт с телефона по LAN не имеет checksum. Проверка: гейт на `http://<LAN-IP>:8080` обязан видеть `checksum` (сейчас там `subtle` нет).
2. **R2 (Q2/A-10).** `canonicalJson` ровно по Q2: рекурсивная сортировка по code unit, массивы как есть, `undefined` в объекте drop / в массиве throw, `NaN/Infinity` throw, `-0`→`0`, без `normalize()`, хэш по UTF-8. Known-answer в тесте: `{"a":2,"b":1}` → `d3626ac3…af7a772`; экспортный вектор → `0abaac6f…`.
3. **R3 (Q3).** `checksum` = SHA-256 канонического `data`; плюс инварианты `counts===lengths`, `mode`⇔набор секций, `sections`⇔ключи `data` — как **errors** при импорте и как assert при сборке. Байты файла не хэшировать.
4. **R4 (Q4).** Отсутствие — warning; несовпадение — error до записи; для несовпадения — кнопка «Импортировать без проверки (только объединить)», restore-путь — удаление `checksum`; в журнал `checksum:'skipped'`.
5. **R5 (Q5/A-12).** Манифест по DoD: `format, formatVersion:4, schemaVersion:4, appVersion, exportedAt, exportId, mode, sections(boolean), counts, checksum, tuning, data`. `data` — только присутствующие секции; отсутствующие не выводить пустыми массивами. В валидаторе не смешивать `input.sections` с `validation.sections` (переименовать внутренний результат в `content`).
6. **R6 (Q6).** Только `training_log`; `logs` не дублировать; в релиз-ноте — предупреждение о несовместимости «вниз»; legacy `logs` принимать (уже).
7. **R7 (Q7).** Replace — только 002d, только `mode==='full'`, двойной confirm + backup, guard в UI **и** в пайплайне; partial → merge-only; legacy без `mode` → merge-only.
8. **R8 (Q8).** Гейт: шаг B (перехват `createObjectURL`/`click`, чтение Blob) + шаг A (`Browser.setDownloadBehavior`) на полном экспорте; артефакт с `stepCount/passCount/appHash`; проверять `counts`, checksum, имя файла.
9. **R9 (Q9/A-11).** `CURRENT_SCHEMA_VERSION = 4`, `SUPPORTED_SCHEMA_VERSIONS = [3,4]`; отдельная валидация `formatVersion`; сообщения по матрице; `note.schemaVersion` не трогать; `schemaVersion` не связывать с DB v1→v2; тест на 12 клеток.
10. **R10 (A-09/F-2).** `DB.getSnapshot()` одной `readonly`-транзакцией; использовать в `exportAll` **и** в `importAll` (вместо `Promise.all` четырёх геттеров); тест на fake-транзакции (образец `test/idb.test.js`) + проверка «4 store, один tx, mode readonly, count последним».
11. **R11 (A-16).** `IMPORT` пишет `fileHash = 'sha256:' + hex(байты файла)` (считать до `JSON.parse`), `exportId` из манифеста при наличии, `mode` фактический; error-событие — то же + `details`.
12. **R12 (F-9).** В 002d — защита от «replace пустым снимком» при непустой базе (доп. confirm или отказ).

Сниппет `DB.getSnapshot()` (прототип, проверен на fake-IDB):

```js
async getSnapshot() {
  if (!db) throw new Error('DB not initialized');
  const names = ['notes', 'word_evidence', 'word_meta', 'training_log'];
  const tx = db.transaction(names, 'readonly');           // ОДНА транзакция
  const reqs = names.map(n => tx.objectStore(n).getAll()); // запросы ставим синхронно
  const out = {};
  reqs.forEach((req, i) => { req.onsuccess = () => { out[names[i]] = req.result; }; });
  return promTx(tx, reqs[reqs.length - 1]).then(() => out);
}
```

Сниппет события `IMPORT` с `fileHash`:

```js
const bytes = new Uint8Array(await file.arrayBuffer());
const fileHash = 'sha256:' + hex(await digestBytes(bytes));   // байты файла, не canonical(data)
const log = { ts: Date.now(), type: 'IMPORT', mode: 'merge', source: 'ui', result: 'ok',
              fileHash, exportId: data?.exportId ?? null, counts: numericCounts(plan.stats) };
```

---

## 6. НАХОДКИ (09, эскап-хэтч)

| Уровень | Что нашёл | Что сделал | Где зафиксировано |
|---|---|---|---|
| 1 | Нет | — | — |
| 2 | F-1: старая сборка на файле формата 4 стирает базу (эмпирически 3/2 → 0/0) | Зафиксировал, предложил релиз-гейт и запрет legacy-зеркала; код не правил | §4, `art/a2-q6.json` |
| 2 | F-2: импорт читает «текущее» состояние 4 транзакциями (torn baseline) | Зафиксировал, предложил `getSnapshot` и в импорте, тест на fake-IDB | §4, `a2-a09.test.mjs` |
| 2 | F-3: в LAN-http нет `crypto.subtle`/`randomUUID` → экспорт с телефона без checksum | Измерил, предложил JS-fallback SHA-256 / https; A-15 поднял до MEDIUM | §4, `art/a2-q1-lan*.json` |
| 2 | F-4/F-5: дизайн §6 расходится с планом 002b (`sections`), а рекомендации A-09/A-16 уже в DoD | Зафиксировал как документарное; дизайн/план не правил | §4, §2 |
| 2 | F-6: манифест (`formatVersion/sections/counts/mode`) не проверяется | Зафиксировал, дал правила и матрицу | §4, Q3/Q9 |
| 3 | WebView/M6 (`crypto`, скачивание) — не проверяемо в этой среде | Пометил `[UNVERIFIED]`, указал, что нужно (сборка M6 / устройство) | §8 |
| 3 | F-10: параллельная правка `www/index.html` во время аудита | Привязал все доказательства к `appHash`, отметил дрейф; чужой код не трогал | §0, §4 |
| 2 | F-11: `[audit] DB addLog failed: DB not initialized` на старте (текущая ревизия, AUDIT-001) | Воспроизвёл на localhost и 127.0.0.1, зафиксировал артефакт; вне карты 002a, код не правил | §4, `art/a2-boot-localhost.json` |

Критических находок уровня 1 нет. Уровень 2 не отменяет APPROVE 002a (речь о 002b/002d), но F-1 и F-3 требуют решения до релиза 002b.

---

## 7. Что осталось непроверенным

1. **WebView/Capacitor (M6):** `crypto.subtle`, `randomUUID`, поведение `a.download`/Blob — нет сборки. Ожидание: `https://localhost`/`capacitor://localhost` → secure context, но нужен замер.
2. **iOS Safari:** скачивание Blob и `revokeObjectURL` до старта — не проверялось (Q8/F-7).
3. **`QuotaExceededError` как transaction failure** — вне этой карты, дизайн §7.5 сам помечает `[UNVERIFIED]`.
4. **Реальный откат IndexedDB** — fake-IDB + эмпирика AUD-001; интеграционный тест — TD-DEV-7 (A-04).
5. **NFC/NFD в реальных пользовательских данных** — алгоритм не нормализует (осознанно); фактическая доля NFD-стем не измерялась (риск только при ручной правке файла нормализующим редактором → error → recovery по Q4).

---

## 8. Итог

- Ответы на **Q1–Q9** даны с первичными доказательствами (код ревизии `7588241…`, спецификация, эксперименты CDP/Node).
- **A-09, A-10, A-11, A-12, A-15, A-16 — все pass**; A-09/A-12/A-16 уточнены: соответствующие решения уже есть в DoD плана 002b, править нужно дизайн §6, а не открывать новые пробелы. A-15 подтверждён и усилен (LAN-http — реальный сценарий), severity minor → MEDIUM.
- Новые находки: **3 MAJOR** (F-1 потеря данных на старой сборке, F-2 torn baseline импорта, F-3 отсутствие `crypto.subtle` на LAN), 3 MEDIUM (F-4…F-6), 4 LOW (F-7…F-9, F-11) и 1 процессная (F-10). F-11 относится к AUDIT-001 (вне карты), но блокирует его критерий «консоль без ошибок».
- До диспатча 002b: зафиксировать контракт канонизации/хэша (R2–R4), привести §6 к плану (R5), решить fallback SHA-256 (R1), включить `getSnapshot` в импорт (R10).
