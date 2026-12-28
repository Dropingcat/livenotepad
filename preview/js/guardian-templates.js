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
    'Я придержу страничку. Можно отойти за чаем.',
    'Я тут облюбовал краешек поля. Отсюда весь день видно.',
    'Давай оставим между делами немного воздуха.',
    'Здесь можно писать с середины мысли. Начало потом найдётся.',
    'Если захочешь начать сначала, я умею тихо переворачивать страницы.',
    'Мне нравится, как шуршит этот лист. Особенно когда ты никуда не спешишь.',
    'Хочешь, побуду закладкой? Остановимся там, где тебе удобно.',
    'У меня на полях как раз есть место для маленького «хочу».',
    'Строчка может быть совсем короткой. Я всё равно её запомню.'
  ],
  cat: [
    'Я легла на список. Теперь у нас законный перерыв.',
    'Лапу с клавиатуры убрала. У тебя примерно минута.',
    'Можно сделать одно дело и очень выразительно потянуться.',
    'Я проверила край стола. Твои планы пока не сбрасывала.',
    'Между «надо» и «хочу» как раз помещается кошка.',
    'Сложное дело лучше подкараулить. Сначала просто подкрадёмся.',
    'Если будешь искать вдохновение, я его грею.',
    'Одну строчку я бы оставила пустой. Для хвоста.',
    'Пожалуй, сегодня разрешу тебе обойтись без подвигов.'
  ],
  crow: [
    'Нашла блестящую идею. Оставим в списке только одно срочное дело.',
    'С высоты видно, что дела не обязаны идти строем.',
    'Если мысль ускользает, хватай за хвост. Одного слова хватит.',
    'Карманов у меня нет. Поэтому всё ценное складываю сюда.',
    'Предлагаю ревизию. Что тут можно с чистой совестью вычеркнуть?',
    'Смотрю с верхней ветки. На полях ещё поместится хитрый план.',
    'Порядок люблю, но одну хорошую неожиданность припрятала бы.',
    'Беру на себя наблюдение. Тебе остаётся первый ход.',
    'Я бы начала с самого любопытного. В конце концов, это твой блокнот.'
  ],
  dog: [
    'Я у двери. С какого дела начнём прогулку?',
    'Пойдём маленькими шагами. Я подстроюсь.',
    'Пока ты думаешь, я посижу рядом. Могу даже тихо.',
    'Один короткий рывок, потом понюхаем цветы.',
    'Я принёс карандаш. Чуть погрыз, но он пишет!',
    'Если собьёмся со следа, вернёмся к последней строчке.',
    'Скажи только, с чего начать. Хвост уже голосует за приключение.',
    'Давай сначала туда, где совсем близко. А там оглядимся.',
    'Мне нравится твой темп. Особенно когда мы идём вместе.'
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
