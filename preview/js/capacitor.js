import { wantsReminder } from './due-parser.js';
// Capacitor native integration (M6).
// Импортируется из index.html при наличии Capacitor.
const { App, SplashScreen, Share, Haptics, LocalNotifications } =
  globalThis.Capacitor?.Plugins ?? {};

let initialized = false;

export function isNative() {
  return !!(globalThis.Capacitor?.isNativePlatform?.());
}

export async function initCapacitor() {
  if (initialized) return;
  initialized = true;
  if (!isNative()) return;

  // Splash: скрыть после загрузки
  await SplashScreen.hide();

  App.addListener('backButton', ({ canGoBack }) => {
    const dialog = document.querySelector('dialog:modal');
    if (dialog) { dialog.close(); return; }
    const menu = document.querySelector('#branchMenu.visible');
    if (menu) { menu.classList.remove('visible'); return; }
    if (canGoBack) window.history.back();
    else App.minimizeApp();
  });
}

// Поделиться заметкой
export async function shareNote(text) {
  if (!isNative()) return false;
  try {
    await Share.share({ text, title: 'Живой блокнот' });
    return true;
  } catch (e) {
    if (e.message !== 'canceled') console.warn('[capacitor] share error:', e);
    return false;
  }
}

// Тактильный отклик
export function hapticLight() {
  if (!isNative()) return;
  try { Haptics.impact({ style: 'Light' }); } catch (e) { /* ignore */ }
}

export function hapticSuccess() {
  if (!isNative()) return;
  try { Haptics.notification({ type: 'Success' }); } catch (e) { /* ignore */ }
}

export function reminderStatus(text, dueAt, now = Date.now()) {
  if (!wantsReminder(text)) return '';
  const d = new Date(dueAt);
  if (!dueAt || (d.getHours() === 23 && d.getMinutes() === 59 && !text.includes('23:59')))
    return 'Для напоминания укажи время, например «в 11»';
  if (dueAt <= now) return 'Срок уже прошёл';
  return 'ready';
}

export async function syncReminders(notes, plugin, now = Date.now()) {
  const wanted = new Map(notes.filter(n => !n.deletedAt && n.completedAt == null &&
    reminderStatus(n.text,n.dueAt,now)==='ready').map(n=>[n.id,n]));
  const {notifications} = await plugin.getPending();
  const cancel = [];
  const used = new Set(notifications.map(n=>n.id));
  for (const {id,extra,body} of notifications) {
    if (!extra?.notebookId) continue;
    const n = wanted.get(extra.notebookId);
    if (n && n.dueAt === extra.dueAt && n.text.slice(0,120) === body) wanted.delete(n.id);
    else cancel.push({id});
  }
  if (cancel.length) await plugin.cancel({notifications:cancel});
  if (!wanted.size) return;
  if ((await plugin.checkPermissions()).display !== 'granted') return;
  let id = 1000;
  const batch = Array.from(wanted.values(),n=>{
    while (used.has(id)) id++;
    return {id:id++, title:'Живой блокнот', body:n.text.slice(0,120),
      extra:{notebookId:n.id,dueAt:n.dueAt},
      schedule:{at:new Date(n.dueAt).toISOString(),allowWhileIdle:true}};
  });
  await plugin.schedule({notifications:batch});
}

let queue = Promise.resolve();
let previous = '';
export function refreshReminders(notes, notify, edited = null) {
  const status = edited && reminderStatus(edited.text,edited.dueAt);
  if (status && status !== 'ready') notify(status);
  if (!isNative()) {
    if (status === 'ready') notify('Срок сохранён. Уведомления доступны в Android.');
    return;
  }
  const active = notes.filter(n=>!n.deletedAt && n.completedAt==null && wantsReminder(n.text));
  const key = JSON.stringify(active.map(n=>[n.id,n.text,n.dueAt]));
  if (!status && key === previous) return;
  previous = key;
  queue = queue.then(async()=>{
    if (status === 'ready' && (await LocalNotifications.requestPermissions()).display !== 'granted') {
      notify('Запись сохранена. Уведомления отключены в Android.');
    }
    await syncReminders(active, LocalNotifications);
  }).catch(()=>{
    previous = '';
    notify('Не удалось обновить напоминания Android');
  });
}
