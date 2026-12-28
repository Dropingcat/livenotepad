# Как сообщить об ошибке

[Все руководства](README.md) · [Проверка загрузки](PWA.md#если-сайт-долго-открывается)

Для [сообщения об ошибке](https://github.com/Dropingcat/livenotepad/issues) обычно достаточно версии внизу листа, способа запуска (браузер, иконка сайта или APK), устройства и трёх строк.

> **Действия.** Ввожу «Купить молоко завтра в 9», открываю завтрашний Поток.
>
> **Ожидание.** Вижу одно дело на 09:00.
>
> **Результат.** Опишите, что появилось у вас.

Используйте вымышленную запись. Скройте личные заметки, имена, ключи и уведомления на скриншоте. **Не прикладывайте сырой журнал или полную копию блокнота к публичной задаче.** Если страница вообще не загрузилась, укажите текст ошибки браузера и повторяется ли она в другой сети.

## 1. Что пишется

Каждое значимое действие и ошибка:

- `APP_START`, `APP_RESUME`, `APP_HIDDEN`, `MIDNIGHT`;
- `CREATE`, `COMPLETE`, `REOPEN`, `EDIT`, `DELETE`, `RESTORE`, `UNDO_DELETE`, `BRANCH_CHANGE`;
- `IMPORT`, `EXPORT`, `EXPORT_AUDIT`;
- `ERROR` — `window.onerror`, `unhandledrejection`, явные catch (DB, render, import, export, corrections, startup);
- `UI` — открытие монитора, смена вкладки, меню ветки, старт правки.

Событие:

```json
{
  "eventId": "uuid",
  "ts": 1764000000000,
  "sessionId": "uuid",
  "deviceId": "uuid",
  "type": "CREATE",
  "source": "ui",
  "result": "ok",
  "appVersion": "v0.69.2",
  "noteId": "...",
  "branch": "byt",
  "text": "купить молоко",
  "details": {}
}
```

Поле `text` может содержать до 100 символов. Короткая заметка может попасть в журнал целиком. Перед передачей проверьте также поля ошибок, идентификаторы устройства и сессии.

## 2. Как сохранить

1. На сайте 0.69.2 семь раз подряд нажмите на номер версии внизу листа. В локальной 0.67 используйте кнопку монитора в шапке.
2. Откройте **Логи → Скачать аудит** и сохраните `livenotepad-audit-*.json`. Если скачать не удалось, выберите **Копировать** и вставьте содержимое в локальный файл.
3. Включать диагностику на листе не требуется. Если вы включили её вручную, нажмите **Выключить диагностику** внизу листа.

Аудит нужен для разбора сбоя. Для восстановления или переноса записей используйте [полный экспорт](GETTING_STARTED.md#перенос-на-другое-устройство).

Пример файла без событий

```json
{
  "format": "livenotepad-audit",
  "version": 1,
  "exportedAt": "...",
  "appVersion": "v0.69.2",
  "sessionId": "...",
  "deviceId": "...",
  "userAgent": "...",
  "platform": "...",
  "counts": { "events": 0, "errors": 0, "failed": 0 },
  "pending": 0,
  "lost": 0,
  "events": []
}
```

- `errors` — события `type:"ERROR"` **и** `result:"error"`; `failed` — только `result:"error"`.
- `pending` — сколько событий ещё в fallback-очереди (сбои записи); они уже включены в `events` с дедупликацией по `eventId`.
- `lost` — сколько событий не удалось сохранить в fallback (квота/недоступный `localStorage`); в норме `0`.
- Если чтение БД при выгрузке упало, кнопка показывает «Ошибка выгрузки аудита», а не пустой файл с `events:0`.
- На телефоне URL файла отзывается через 1 с после клика, чтобы загрузка успела начаться.

## 3. Быстрый разбор

```bash
# сколько событий и ошибок
jq '.counts' livenotepad-audit-*.json

# все ошибки
jq '.events[] | select(.type=="ERROR") | {ts, context, message, stack}' livenotepad-audit-*.json

# импорт/экспорт
jq '.events[] | select(.type|test("IMPORT|EXPORT")) | {ts, type, mode, result, counts}' livenotepad-audit-*.json

# хронология действий по заметке
jq '.events[] | select(.noteId=="<id>") | {ts, type, branch, text}' livenotepad-audit-*.json
```

Node без jq:

```js
const a = require('./livenotepad-audit-xxx.json');
console.log(a.counts);
console.table(a.events.filter(e => e.type === 'ERROR').map(e => ({ ts: new Date(e.ts).toISOString(), context: e.context, message: e.message })));
```

## 4. На что смотреть

- `counts.events`, `counts.errors`, `counts.failed`, `pending`, `lost`:
  - `errors`/`failed` > 0 — были сбои; смотрите `type:"ERROR"` и `result:"error"`.
  - `pending` > 0 — часть событий пришла из fallback-очереди (запись в БД в этой сессии падала); они включены в файл.
  - `lost` > 0 — события не поместились/не записались даже в fallback; это сигнал о проблеме с хранилищем.
- `ERROR` с `context`: `db`, `render`, `import`, `export`, `window`, `promise`, `corrections`, `startup`.
- `APP_HIDDEN`/`APP_RESUME`: не было ли потери ввода/двойного рендера.
- `IMPORT` с `result:error`: не осталось ли частично применённого импорта (не должно).
- `EXPORT_AUDIT`: сохранился ли сам аудит; `details.pending/lost` — состояние очереди на момент выгрузки.
- `result:error` у действий: где именно упало.

## 5. Приватность

Основной журнал хранится в IndexedDB (`training_log`). Если для разбора нужен фрагмент, оставьте только относящиеся к сбою события. Уберите текст, идентификаторы, адреса, сведения об устройстве и любые секреты, включая вложенные поля. Согласуйте способ передачи с получателем.
