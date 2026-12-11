# User story: остатки mojibake на экране + repair не срабатывает на проде

**ID:** fix-retaining-screen-mojibake (change dir openspec/changes/fix-retaining-screen-mojibake/)
**Пакет:** A-extension (extends fix-app-encoding; тот же диспатч class word-gated commit→PR→deploy)
**Дата evidence:** прод-байты после деплоя 0070bb0/c746f57 fetch-проверены 2026-12-11; живой отчёт приватного окна пользователя.

## Роль / потребность / зачем
- **Как** пользователь блокнота (браузер, любой: приватное/обычное окно, сайт github.io) я вижу ломаные надписи на экране после деплоя `0070bb0` (дата-шапка стала читаемой «Сегодня · пятница, 11 декабря» — значит app.js-литералы доехали, остальное — из других отдаваемых байтов).
- **Хочу** чтобы весь видимый текст (вкладки монитора «Обзор/Заметки/…», кнопка «Свернуть в капсулу · N»/«Развернуть», подсказка-плейсхолдер и чип в поле ввода, строка ввода, чип строк «ветка:/срок:») рендерился UTF-8 чистым, и чтобы 5+ легаси-строк данных («позвонить маме до 20», «дочитать отчёт завтра в 11», «подкачай шины», «записаться к зубу в пятницу», «купить молока») после хода repair-потока читались, а не мусор.
- **Чтобы** экран был читаемым во всех окнах/браузерах (одни прод-байты для всех origin'ов), визуальное ревью возможно после reload.

## Evidence (точное, fetch-до и fetch-после)
1. prod `index.html` (после деплоя): aria-label «Листы» чист; **3 mojibake-строки остались** (вкладка монитора: run `РћР±Р·РѕСЂ` присутствует ✓Y) → literal-ущерб index.html ВНЕ скоупа fix-app-encoding (T1 фиксировал «строки index.html → change fix-encoding-enter»). Порог фикс скоупа был app.js (+time.js чист) — остаток на экране = index.html + модули www/js/* (капсула/монитор/подсказка — их строки не в app.js; prod app.js «Сегодня» чист, run-today остут; «Свернуть/Развернуть» plain clean оба n — капсула-текст из другого файла).
2. prod app.js после файла-ск sweep: 1 residual mojibake-LINE — комментарий `// Р—Р°РјРµС‚РєР° СѓР¶Рµ РЅРµ СѓРґР°Р»РµРЅР° …` (смешанный ран, guard no-op'нул per-line predicate → **per-line transform доказательный blind spot: преобразование должно идти по всему файлу per-run, не по строкам guard no-op**).
3. Пользователь, приватное окно (без SW, сетевые байты, пустой лист v0.51, reload после деплоя): «надпись внутри поля ввода тоже с ломаной кодировкой» → плейсхолдер/hint literals вне починенных строк (app.js hint/placeholder строки не в 123 строках карты → модули ИЛИ те же index.html).
4. iDB repair не отработал видимо: легаси-строки «купить молока» и др. остались mojibake после приватного reload (guard mark localStorage origin-scoped github.io никогда не ставился?) → T1 устанавливает почему не сработал на боевом origin (boot guard путь/условие, IDB store пуст github.io, mark ключ), T2 чинит prod-fire + evidence; localStorage счет 5 → данные repair scope тот же change (не отдельная версия).
5. Живой перечень строк экрана пользователя (15 строк, смешанно чистые+mojibake): «помочь маме», «убраться дома», «помочь Оле», «тестовая заметка», «настройка дашборда у приложения блокнот», «приступить к выполнению рабочего процесса завтра», «завтра ко врачу», «доработать рабочий процесс сегодня», mojibake: «позвонить маме до 20», «дочитать отчёт завтра в 11», «подкачай шины», «записаться к зубу в пятницу», «купить молока». New rows программы чистые (write-path ок после fix-модуля), легаси — 12-10 write-time damage.

## Приёмка (Gherkin)
```gherkin
Feature: Экран без mojibake и работающего repair-потока

Scenario: Дата-шапка и чипы читаемые (уже prod деплой fix-app-encoding)
  Given пользователь открыл https://dropingcat.github.io/livenotepad/ (новая вкладка, без SW-контроля старого модуля)
  When рендерится шапка даты и чип подсказки
  Then текст «Сегодня · пятница …», «ветка: …», «срок: …» без mojibake-ранов (Р[А-ЯЁ][а-яё]{2,} отсутствует в экран)

Scenario: Вкладки монитора, капсула, placeholder — известные оставшиеся места
  Given фикс fix-remaining-screen-mojibake задеплоен (prod байты index.html + www/js/*.js без needle-ранов)
  When пользователь смотрит вкладки монитора, кнопку капсулы, подсказку поля ввода
  Then экран не содержит mojibake-ранов по needle-набору T1 (index.html 3 строки + модули: capsule-ui/branches/app hint/monitor labels/placeholder)

Scenario: Repair-поток отрабатывает на боевом origin один раз
  Given github.io origin без mark-ключа и легаси-строк в IDB (14 mixin)
  When модуль загружается на боевом origin после деплоя
  Then repair-прогон один раз (mark guard), 5 легаси-строк читаемы (count 14 distinct 14), чистые не тронуты, audit-запись repair-блока есть, backup-export доступен до rewrite
```

## Related backlog ветки (отдельные change'ы, не этот скоуп)
- **cap8-C1b** «свёрнутая группа видна + действия строк» (макет `.mockups/cap8-surfacing-C1b/*`, /plan-story выбран 2026-12-11): группа рендерит реальные строки при expand (закрыть/перенести/сменить ветку работают), счётчик-точка в полоске листов, toggle (aria-expanded), тот же блок на ветке-листе. Живой user-evidence: «никакого взаимодействия кроме свернуть/развернуть нельзя — закрыть/перенести нельзя», «все в одной ветке».
- **fix-enter-add-note-live** «ввод в приватном окне не добавляет после деплоя guard на проде» (deployed guard не закрыл реальный путь события: IME/композиция ''/'Unidentified', тайминг keydown vs value, фокус #draft, падение addNote — консоль relay). Диспатч по слову; релей `browse firefox`.
- **fix-byt-branch-display** (закрыт: семена prod 2a7527e) — legacy строки EMPTY набраны на v4-модуле 12-10 до фикса; новые классифицируются (byt 5 строк живо). Ссылка на cause-doc.
- **ветка-пикер мышкой** воспроизводство (relay click `[class*="branch"]` свежая вкладка post-reload; investigate-change если мёртв).
- B due-parser fp «8 часов парится как время» (очередь B, `www/js/due-parser.js:83` регион форм), D форма строки ввода (уточнить словами), E branch-picker, F data-repair evidence — включены в T2/T3 этого change (тот же literals+repair скоуп).

## Constraints
- Точный файл:строка мап до кода (T1: полный sweep served-файлов index.html + www/js/*.js + css literal text по needle-набору; per-run whole-textе transform решение из T2b evidence per-line blind spot).
- Преобразование не per-line guard no-op: по всему тексту файла per-run (доказано 1 остаточной line).
- index.html строки — этот change (раньше в fix-encoding-enter чужой dir; unfix возвращается; word-gate), фикс-encoding-enter чужой in-flight dir — ЧИТАТЬ первым, строки index.html теперь наш скоуп (декларация overlap в задаче), не мержить.
- data-repair: ideмпотентность, backup-export, mark guard prod-fire причина установить, count 14→14 distinct.
- Пин аддитивно (test/mojibake-pins.test.js дополнение: index.html+modules needle-раны 0 после фикса, runtime экран-чип/дата/капсула per экран needles на localhost вкладке relay/ручной шаг T3, prod served both files clean post-deploy — pending deploy-merge слово).
- ML-константы/платформа не трогать; jibs комментарии: per-line blind spot — комментарии с mixed-run переписываются (нулевые правила комментария: существующие комментарии пере-кодируются, не добавляются).
- Не коммит/пуш до слова (расширение файрвола word-gate: фикс-кодировка был word-gated; деплой после merge — отдельное слово?).