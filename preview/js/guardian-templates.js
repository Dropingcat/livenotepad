// Хранитель: роли, шаблоны со слотами, плюрализация, антиповтор, время суток.
// Чистые функции; RNG и время инжектируются.

import { neyaLines } from './guardian-neya.js';

export const ROLE_STYLES = Object.freeze({
  neya: { name: 'Нея', emoji: '🔮', tone: 'застенчивый, лукавый' },
  listik: { name: 'Листик', emoji: '🌿', tone: 'мягкий' },
  cat: { name: 'Кошка', emoji: '🐱', tone: 'ленивый' },
  crow: { name: 'Ворона', emoji: '🐦', tone: 'сарказм' },
  dog: { name: 'Собака', emoji: '🐶', tone: 'поддержка' },
});

export const TEMPLATES = Object.freeze({
  neya: Object.values(neyaLines).flat(),
  listik: [
    'Тихонько шепчу: {branch} — {count} {plural}, ближайшая — {note}…',
    'Листик принёс новость: {branch} ждёт, {count} {plural}.',
    '{time}. {branch}: {count} {plural}. Начни с «{note}».',
    'Я тут пошуршал: в {branch} {count} {plural}, сроки близко.',
    'Листочек на память: {note} — это {branch}, {count} {plural}.',
    'Пусть будет по-твоему: {branch}, {count} {plural}, {time}.',
    'Зашелестел: «{note}» — {branch}, не потеряй.',
    'Спокойно, {time}: {branch} — {count} {plural}, всё под листиком.',
    'Листик унёс одну, осталось {count} {plural} в {branch}.',
  ],
  cat: [
    'Мур. {branch}: {count} {plural}. Я бы поспал, но «{note}» не отпускает.',
    'Лениво напоминаю: {time}, {branch} — {count} {plural}.',
    'Уношу? Ну ладно. В {branch} осталось {count} {plural}.',
    'Ты опять за «{note}»? Это {branch}, {count} {plural}, между прочим.',
    '{time}. Хвост говорит: {branch}, {count} {plural}, не тяни.',
    'Мяу-дел: {branch} — {count} {plural}. Начни с «{note}».',
    'Кошка одобряет: {count} {plural} в {branch} — уже неплохо.',
    'Слюнки на «{note}»? Это {branch}. Всего {count} {plural}.',
    'Ноль драмы: {branch}, {count} {plural}, {time}. Иди спать потом.',
  ],
  crow: [
    'Кар. {branch}: {count} {plural}. «{note}» само себя не закроет.',
    'Накаркаю: {time}, {branch} — {count} {plural}, а воз и ныне там.',
    'Утащила одну. В {branch} {count} {plural}. Не благодари.',
    '{branch} — {count} {plural}. «{note}» выглядит подозрительно.',
    'Кар-кар: {count} {plural} в {branch}. Смело, но {time}.',
    'Ворона знает: «{note}» — это {branch}, и там ещё {count} {plural}.',
    'Блестящее: {branch}, {count} {plural}, срок — {time}.',
    'Кар. Напоминаю про {branch}: {count} {plural}.',
    'Унесла. Осталось {count} {plural} в {branch}. Кар.',
  ],
  dog: [
    'Гав! {branch}: {count} {plural}, начни с «{note}» — я верю в тебя!',
    'Хвостом виляю: {time}, {branch} — {count} {plural}. Ты справишься!',
    'Принёс тапки: {branch}, {count} {plural}. «{note}» — первая!',
    'Гав-гав! В {branch} {count} {plural}. Я рядом.',
    '{time}. {branch} ждёт: {count} {plural}. Погнали!',
    'Ура, {branch}: {count} {plural}. «{note}» — вперёд!',
    'Собака чует успех: {count} {plural} в {branch}.',
    'Гав! Не грусти: {branch} — {count} {plural}, по одной разберём.',
    'Принёс косточку: {branch}, {count} {plural}. «{note}» — твой шаг.',
  ],
});

const FALLBACK_PHRASE = '…';

export function pluralRu(n, forms = ['заметка', 'заметки', 'заметок']) {
  const num = Math.abs(Math.trunc(Number(n) || 0));
  const mod10 = num % 10;
  const mod100 = num % 100;
  if (mod10 === 1 && mod100 !== 11) return forms[0];
  if (mod10 >= 2 && mod10 <= 4 && (mod100 < 12 || mod100 > 14)) return forms[1];
  return forms[2];
}

export function renderTemplate(template, data = {}) {
  let out = String(template ?? '').replace(/\{(\w+)\}/g, (_, key) => {
    const v = data[key];
    if (v === null || v === undefined) return '';
    if (typeof v === 'number' && !Number.isFinite(v)) return '';
    return String(v);
  });
  out = out.replace(/[ \t]+/g, ' ').replace(/\s+([,.!?…;:])/g, '$1').trim();
  return out;
}

export function timeOfDay(ts = Date.now()) {
  const h = new Date(ts).getHours();
  if (h >= 5 && h < 12) return 'утро';
  if (h >= 12 && h < 18) return 'день';
  if (h >= 18 && h < 23) return 'вечер';
  return 'ночь';
}

// Выбор фразы: запрет 3 одинаковых подряд; избранное имеет приоритет, но уступает антиповтору.
export function pickPhrase({ role = 'listik', rng = Math.random, history = [], pool = null, favorites = [] } = {}) {
  const base = Array.isArray(pool) && pool.length ? pool : (TEMPLATES[role] || TEMPLATES.listik || []);
  if (!base.length) return FALLBACK_PHRASE;
  const last2 = history.slice(-2);
  const blocked = last2.length === 2 && last2[0] === last2[1] ? last2[0] : null;
  let candidates = base.filter(p => p !== blocked);
  if (!candidates.length) candidates = base.slice();
  if (Array.isArray(favorites) && favorites.length) {
    const favCand = candidates.filter(p => favorites.includes(p));
    if (favCand.length) candidates = favCand;
  }
  const r = Number(rng());
  const idx = Math.min(candidates.length - 1, Math.max(0, Math.floor((Number.isFinite(r) ? r : 0) * candidates.length)));
  return candidates[idx];
}

// Обрезка текста в слоте {note}: по code points, по границе слова, без одиночного суррогата.
export function truncateNote(text, limit = 40) {
  const s = String(text ?? '').trim();
  if (s.length <= limit) return s;
  const budget = Math.max(1, limit - 1); // резерв под многоточие: итог ≤ limit
  let out = '';
  let units = 0;
  for (const ch of s) {
    if (units + ch.length > budget) break;
    out += ch;
    units += ch.length;
  }
  if (out.length < s.length) {
    const sp = out.lastIndexOf(' ');
    if (sp > budget * 0.5) out = out.slice(0, sp);
    out = out.trimEnd() + '…';
  }
  return out;
}
