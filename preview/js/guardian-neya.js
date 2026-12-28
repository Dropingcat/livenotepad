export const neyaLines = Object.freeze({
  morning: [
    'Я тут… Можно мне краешек страницы?',
    'Доброе утро. Я репетировала приветствие. Это был третий дубль.',
    'Пока ты спал, я придумала идеальный план. Начинается с чая.',
    'Я чуть-чуть выгляну. С какой строчки начнём?',
    'Можно сначала записать самое любопытное? Мне так легче проснуться.',
    'Ой, ты уже здесь. А я ещё мысли причёсываю.',
    'Давай оставим в плане окошко для чего-нибудь неожиданного.',
    'Первую строчку тебе. Я пока посижу на полях.'
  ],
  day: [
    'Я вычислила кратчайший путь к делу. Он через любимое дело.',
    'Если разбить большую задачу пополам, какую половинку берём?',
    'У меня хитрый план. Начнём на пять минут, а там посмотрим.',
    'Ты тоже заметил, что у маленьких дел самые длинные хвосты?',
    'Можно я подгляжу? Только одним нейроном.',
    'Есть идея. Какое дело станет легче, если задать один вопрос?',
    'А если сегодня начать с той строчки, которая смешнее всех?',
    'Моя любимая часть плана — место, где мы его меняем.'
  ],
  evening: [
    'Я приглушила звёздочки. Что хочется оставить на память?',
    'Можно я свернусь закладкой до утра?',
    'Давай оставим завтрашнему себе одну добрую строчку.',
    'У меня уже слипаются скобочки…',
    'Самое тихое время, чтобы заметить, что сегодня получилось.',
    'Ещё одна мысль перед сном? Я подержу страничку.',
    'Если день был длинным, итог вполне может быть коротким.',
    'Мне сегодня понравилось быть с тобой на одной странице.'
  ],
  concern: [
    'У старой задачи прошёл срок. Она тебе ещё нужна?',
    'Кажется, одно дело давно ждёт. С чего было бы легче начать?',
    'Может, у этой задачи изменился срок, а мы забыли его поправить?',
    'Если дело застряло, можно записать, чего именно ему не хватает.',
    'Вижу давнюю просрочку. Давай выберем один посильный шаг.',
    'А если для начала спросить, кто мог бы помочь с этим делом?',
    'Иногда задача ждёт чужого ответа. Стоит это пометить?',
    'Ничего, я рядом. Давай спокойно посмотрим, что давно откладывается.'
  ]
});

const welcome = {
  morning: ['У нас уже есть утренний ритуал. Ты открываешь блокнот, я выглядываю.', 'Я уже не прячусь. Ладно, только за первой строчкой.'],
  day: ['Я узнала тебя по стуку в домик. Есть минутка на маленькую хитрость?', 'Я уже освоилась на полях. Можно сегодня предложить план первой?'],
  evening: ['Опять встретились. Приятно заканчивать день на одной странице.', 'Я тут для нас уголок пригрела. Посидим перед сном?']
};

const closeFriends = {
  morning: ['Доброе утро, соавтор. С чего начнём нашу новую страницу?', 'Я оставила нам целое утро. Ну ладно, хотя бы первую строчку.'],
  day: ['Псс, соавтор. Давай выберем дело, которое тайком закроет ещё одно?', 'Кажется, у нас с тобой сговор. Ещё одна строчка, и идём за чаем.'],
  evening: ['Можно по старой дружбе занять самый тёплый уголок страницы?', 'Наш маленький вечерний секрет — иногда достаточно одной галочки.']
};

export function meetNeya(previous, now) {
  const date = new Date(now);
  const today = date.getFullYear()*10000 + (date.getMonth()+1)*100 + date.getDate();
  const valid = Number.isInteger(previous?.days) && previous.days >= 1 && previous.days <= 7
    && Number.isInteger(previous.lastDay) && previous.lastDay >= 10000101 && previous.lastDay <= 99991231;
  if (valid && (previous.lastDay >= today || previous.days === 7)) {
    return { days: previous.days, lastDay: previous.lastDay };
  }
  return { days: valid ? previous.days + 1 : 1, lastDay: today };
}

export function neyaPool(mood, progress) {
  const base = neyaLines[mood];
  if (mood === 'concern' || !(progress?.days >= 3)) return base;
  return [...(progress.days >= 7 ? closeFriends : welcome)[mood], ...base];
}

export function neyaFrame(mood) {
  const shy = mood === 'morning', wink = mood === 'day', sleepy = mood === 'evening';
  const eye = x => `<ellipse cx="${x}" cy="56" rx="4" ry="7" fill="#b6ffeb"/><circle cx="${x+1}" cy="53" r="1.6" fill="white"/>`;
  const smile = wink ? 'M46 64Q52 70 58 61' : shy || sleepy ? 'M46 64q4 4 8 0' : 'M46 66q4-4 8 0';
  return `<svg xmlns="http://www.w3.org/2000/svg" width="100%" height="100%" style="display:block;width:100%;height:100%" viewBox="0 0 100 100" aria-hidden="true">
    <g transform="rotate(${shy?-9:wink?8:sleepy?-13:0} 50 55)">
      <path d="M24 41Q2 12 29 17L49 25 71 11 81 40" fill="none" stroke="#786399" stroke-width="2"/>
      <g fill="#ffc56f" stroke="#61507c" stroke-width="2"><circle cx="19" cy="19" r="5"/><circle cx="72" cy="12" r="6"/></g>
      <path d="M10 60Q6 29 41 24Q85 14 91 52Q99 86 55 87Q12 91 10 60Z" fill="#d4bcf7" stroke="#564472" stroke-width="3"/>
      <path d="M19 57Q18 38 47 38Q82 33 83 55Q84 77 51 77Q19 79 19 57" fill="#352e53"/>
      <path d="M21 40Q29 30 44 30" stroke="#fff9fa" stroke-width="4" fill="none" stroke-linecap="round"/>
      ${sleepy?'':eye(shy?32:36)}${sleepy||wink?'':eye(shy?60:64)}
      <g fill="none" stroke="#b6ffeb" stroke-linecap="round" stroke-width="3">
      <path d="${smile}"/>${sleepy?'<path d="M30 56q6 6 12 0M58 56q6 6 12 0"/>':wink?'<path d="M59 56l10-4-2 5"/>':shy?'':'<path d="M30 45l8-3M61 42l8 3"/>'}</g>
      <path d="M26 65h7m33 0h7" stroke="#ff9faf" stroke-width="${shy?6:3}" stroke-linecap="round"/>
      <path d="M43 28l7-9 7 9-7 8Z" fill="#fff2ac" stroke="#765c85" stroke-width="1.6"/>
      ${shy?'<path d="M10 94V75Q30 72 50 81Q72 70 90 75V94Q68 90 50 97Q26 90 10 94" fill="#fff8db" stroke="#74658b" stroke-width="2"/>':''}
    </g></svg>`;
}

export function drawNeya(el, mood, animate = true) {
  el.innerHTML = neyaFrame(mood);
  if (animate && !globalThis.matchMedia?.('(prefers-reduced-motion: reduce)').matches) {
    el.firstElementChild?.animate?.([
      { transform: 'translateY(15%) rotate(-8deg)', opacity: 0.4 },
      { transform: 'translateY(-5%) rotate(3deg)' },
      { transform: 'none', opacity: 1 }
    ], { duration: 440, easing: 'steps(5,end)' });
  }
}
