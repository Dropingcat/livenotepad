import { escapeHtml as esc } from './render-note-row.js';
import { BRANCHES } from './constants.js';

const storageKey = 'lnPreview.stickers.v1';
const colors = ['#ffe89a','#b6ead6','#ffcddd','#c8dcff'];
const pad = n => String(n).padStart(2,'0');

export function dateKey(ms,month=false) {
  const d = new Date(ms);
  const ym = d.getFullYear()+'-'+pad(d.getMonth()+1);
  return month ? 'month:'+ym : 'day:'+ym+'-'+pad(d.getDate());
}

export function stampOf(key) {
  const [year,month,day=1] = key.split(':')[1].split('-').map(Number);
  return new Date(year,month-1,day).getTime();
}

export function parseStickers(raw) {
  try {
    const list = JSON.parse(raw);
    const seen = new Set();
    if (!Array.isArray(list)) return [];
    return list.filter(s=>{
      if (typeof s?.key !== 'string' || seen.has(s.key) || typeof s.label !== 'string' ||
        !s.label.trim() || s.label.length>80 || !Number.isInteger(s.color) || !colors[s.color] ||
        typeof s.main !== 'boolean') return false;
      const key = s.key;
      if (key.startsWith('day:') || key.startsWith('month:')) {
        if (dateKey(stampOf(key),key.startsWith('month:'))!==key) return false;
      } else if (!/^note:.+/.test(key) && !(key.startsWith('branch:') && Object.hasOwn(BRANCHES,key.slice(7)))) return false;
      seen.add(key);
      return true;
    });
  } catch { return []; }
}

export function moveMain(items,fromKey,toKey) {
  const main = items.filter(s=>s.main);
  const from = main.findIndex(s=>s.key===fromKey);
  const to = main.findIndex(s=>s.key===toKey);
  if (from<0 || to<0 || from===to) return items;
  main.splice(to,0,...main.splice(from,1));
  let index = 0;
  return items.map(s=>s.main ? main[index++] : s);
}

export function noteSlip(s) {
  return s ? `<button type="button" class="paper-slip" style="--slip:${colors[s.color]}" title="Изменить стикер">${esc(s.label)}</button>`
    : '<button type="button" class="attach-slip" aria-label="Приклеить стикер к записи" title="Приклеить стикер"><svg width="16" height="20" viewBox="0 0 16 20" aria-hidden="true"><path d="M3 2h10v15l-5-4-5 4Z" stroke="currentColor" stroke-width="1.4" fill="none"/></svg></button>';
}

export function checkedStickers(value,notes) {
  const clean = parseStickers(JSON.stringify(value));
  if (!Array.isArray(value) || value.length!==clean.length) throw new Error('Повреждённые или повторяющиеся стикеры');
  const ids = new Set(notes.map(n=>n.id));
  return clean.map(({key,color,label,main})=>{
    if (key.startsWith('note:') && !ids.has(key.slice(5))) throw new Error('Не найдена запись для стикера');
    return {key,color,label,main};
  });
}

export function stickerSnapshot(notes) {
  const ids = new Set(notes.map(n=>n.id));
  const raw = localStorage.getItem(storageKey);
  if (raw===null) return [];
  const all = JSON.parse(raw);
  if (!Array.isArray(all) || parseStickers(raw).length!==all.length) throw new Error('Не удалось прочитать стикеры');
  return checkedStickers(all.filter(s=>!s.key.startsWith('note:')||ids.has(s.key.slice(5))),notes);
}

export async function withStickers(next,write,merge=false) {
  if (next===undefined) return write();
  const raw = localStorage.getItem(storageKey);
  const current = parseStickers(raw);
  const keys = new Set(current.map(s=>s.key));
  const value = JSON.stringify(merge ? current.concat(next.filter(s=>!keys.has(s.key))) : next);
  if (value===raw || (raw===null && value==='[]')) return write();
  localStorage.setItem(storageKey,value);
  try {
    return await write();
  } catch (err) {
    if (localStorage.getItem(storageKey)===value) {
      if (raw===null) localStorage.removeItem(storageKey);
      else localStorage.setItem(storageKey,raw);
    }
    throw err;
  }
}

export function mountStickers({notes,changed,navigate}) {
  const el = id=>document.getElementById(id);
  const modal = el('stickerDialog');
  const shelf = el('mainStickers');
  let items = [], lookup = new Map(), targets = [], view = [], noteLabels = new Map();
  const get = key=>lookup.get(key);
  function reload() {
    try { items=parseStickers(localStorage.getItem(storageKey)); }
    catch { items=[]; }
    lookup=new Map(items.map(s=>[s.key,s]));
  }
  reload();
  function save(next) {
    try {
      localStorage.setItem(storageKey,JSON.stringify(next));
    } catch {
      window.alert('Не удалось сохранить стикеры в этом браузере. Проверьте свободное место и доступ к хранилищу.');
      return false;
    }
    reload();
    modal.close();
    changed();
    return true;
  }
  function popup(title,html) {
    modal.innerHTML='<div class="history-head"><h2 id="stickTitle">'+title+'</h2><button type="button" data-close aria-label="Закрыть">✕</button></div>'+html;
    if (!modal.open) modal.showModal();
    modal.scrollTop=0;
  }
  function caption(key) {
    if (key.startsWith('branch:')) return 'Ветка · '+BRANCHES[key.slice(7)].name;
    if (key.startsWith('note:')) return 'Запись · '+String(noteLabels.get(key.slice(5)) ?? notes().find(n=>n.id===key.slice(5))?.text ?? '').slice(0,55);
    const day = key.startsWith('day:');
    return (day?'Лист · ':'Месяц · ')+new Date(stampOf(key)).toLocaleDateString('ru-RU',{day:day?'numeric':undefined,month:'long',year:'numeric'});
  }
  function edit(keys,index=0) {
    const key=keys[index], item=get(key);
    popup(item?'Изменить стикер':'Новый стикер',`<form id="slipForm">
      <label>Прикрепить к<select id="slipTarget">${keys.map((k,i)=>`<option value="${i}" ${i===index?'selected':''}>${esc(caption(k))}${get(k)?' •':''}</option>`).join('')}</select></label>
      <label>Текст стикера<textarea id="slipLabel" rows="3" maxlength="80" required placeholder="Что важно вспомнить?">${esc(item?.label||'')}</textarea></label>
      <div class="slip-colors">${colors.map((color,i)=>`<input type="radio" name="color" value="${i}" aria-label="${['Жёлтый','Мятный','Розовый','Голубой'][i]}" style="--slip:${color}" ${(item?.color??0)===i?'checked':''}>`).join('')}</div>
      <label class="slip-check"><input id="slipMain" type="checkbox" ${item?.main?'checked':''}> В главные стикеры</label>
      <div class="history-head"><button type="submit">Сохранить</button>${item?'<button type="button" id="slipRemove">Снять стикер</button>':''}</div>
    </form>`);
    const label=el('slipLabel');
    label.focus();
    el('slipTarget').onchange=e=>{
      const next=Number(e.target.value);
      const draft=label.value, main=el('slipMain').checked, color=el('slipForm').elements.color.value;
      if (draft!== (item?.label||'') && (item || get(keys[next])) && !confirm('Перейти к другому стикеру без сохранения текста?')) {
        e.target.value=String(index);
        return;
      }
      edit(keys,next);
      if (!item && !get(keys[next])) {
        el('slipLabel').value=draft;
        el('slipMain').checked=main;
        el('slipForm').elements.color.value=color;
      }
    };
    el('slipForm').onsubmit=e=>{
      e.preventDefault();
      if (!label.value.trim()) return label.focus();
      const s={key,label:label.value.trim(),color:Number(e.target.elements.color.value),main:el('slipMain').checked};
      save(item?items.map(v=>v.key===key?s:v):[...items,s]);
    };
    if (item) el('slipRemove').onclick=()=>save(items.filter(v=>v.key!==key));
  }
  function cards(full) {
    const count = view.filter(s=>s.main).length;
    let position = 0;
    return view.map((s,i)=>{
      if (!full && !s.main) return '';
      const at = s.main ? position++ : -1;
    return `<div class="slip-card" data-card="${i}" style="--slip:${colors[s.color]}">
      ${s.main?'<span class="slip-grip" title="Перетащить">⠿</span>':''}
      <button class="slip-open" data-go="${i}"><small>${esc(caption(s.key))}</small>${esc(s.label)}</button>
      ${s.main?`<div class="slip-move"><button aria-label="Поднять" data-shift="-1" ${at===0?'disabled':''}>↑</button><button aria-label="Опустить" data-shift="1" ${at===count-1?'disabled':''}>↓</button></div>`:''}
      ${full?`<button data-main="${i}" aria-label="${s.main?'Убрать из главных':'В главные'}" title="${s.main?'Убрать из главных':'В главные'}">${s.main?'★':'☆'}</button><button data-edit="${i}" aria-label="Изменить стикер">✎</button>`:''}
    </div>`;
    }).join('');
  }
  function list() {
    popup('Все стикеры','<p>★ Главные · перетаскивай за точки</p>'+cards(true)+'<button data-add>＋ Новый стикер</button>');
  }
  function refresh({day,month,branch}) {
    noteLabels=new Map(notes().filter(n=>n.deletedAt==null&&!n.deleted).map(n=>[n.id,n.text]));
    view=items.filter(s=>!s.key.startsWith('note:')||noteLabels.has(s.key.slice(5)));
    targets=[...new Set([day!=null?dateKey(day):null,branch?'branch:'+branch:null,dateKey(month,true),...Object.keys(BRANCHES).map(k=>'branch:'+k)].filter(Boolean))];
    const mains=view.filter(s=>s.main);
    el('allStickers').textContent='Стикеры · '+view.length;
    shelf.innerHTML='<div class="archive-line"><strong>Главные</strong><button data-all>Все · '+view.length+'</button></div>'+
      (mains.length?cards(false):'<p>Добавьте сюда стикеры, к которым часто возвращаетесь.</p>');
  }
  function pin(key) {
    const s=get(key);
    return s?`<span class="slip-pin" style="--slip:${colors[s.color]}" title="${esc(s.label)}"></span>`:'';
  }
  function reorder(a,b,full) {
    if (!a || !b || a===b) return;
    const scroll=modal.scrollTop;
    const active=new Set(notes().filter(n=>n.deletedAt==null&&!n.deleted).map(n=>n.id));
    if ([a,b].some(s=>s.key.startsWith('note:')&&!active.has(s.key.slice(5)))) {
      modal.close();
      changed();
      return;
    }
    if (save(moveMain(items,a.key,b.key)) && full) {
      list();
      modal.scrollTop=scroll;
    }
  }
  for (const root of [modal,shelf]) {
    root.addEventListener('click',e=>{
      const b=e.target.closest('button');
      if (!b) return;
      const d=b.dataset;
      const s=view[b.closest('[data-card]')?.dataset.card];
      if ('close' in d) modal.close();
      if ('all' in d) list();
      if ('add' in d) edit(targets);
      if (!s) return;
      if ('go' in d) { modal.close(); navigate(s.key); }
      if ('edit' in d) edit([s.key]);
      if ('main' in d && save(items.map(v=>v===s?{...s,main:!s.main}:v))) list();
      if ('shift' in d) {
        const main=view.filter(v=>v.main);
        reorder(s,main[main.indexOf(s)+Number(d.shift)],root===modal);
      }
    });
    root.addEventListener('pointerdown',e=>{
      const grip=e.target.closest('.slip-grip');
      if (!grip || e.button!==0 || !e.isPrimary) return;
      const tile=grip.closest('[data-card]');
      const candidates=[...root.querySelectorAll('.slip-grip')].map(g=>g.closest('[data-card]'));
      let target=tile;
      grip.setPointerCapture(e.pointerId);
      tile.classList.add('lifting');
      grip.onpointermove=p=>{
        tile.style.translate='0 '+(p.clientY-e.clientY)+'px';
        const next=candidates.find(t=>{
          if (t===tile) return false;
          const r=t.getBoundingClientRect();
          return p.clientY>=r.top && p.clientY<=r.bottom;
        });
        target.classList.remove('landing');
        target=next||tile;
        if (next) next.classList.add('landing');
      };
      grip.onpointerup=grip.onlostpointercapture=grip.onpointercancel=p=>{
        grip.onpointermove=grip.onpointerup=grip.onlostpointercapture=grip.onpointercancel=null;
        tile.classList.remove('lifting');
        tile.style.translate='';
        target.classList.remove('landing');
        if (p.type==='pointerup') reorder(view[tile.dataset.card],view[target.dataset.card],root===modal);
      };
    });
  }
  el('allStickers').onclick=list;
  el('newSticker').onclick=()=>edit(targets);
  window.addEventListener('storage',e=>{
    if (e.key!==storageKey && e.key!==null) return;
    reload();
    if (modal.open) {
      modal.close();
      window.alert('Стикеры изменены в другой вкладке. Откройте их заново.');
    }
    changed();
  });
  return {get,refresh,pin,reload,color:s=>colors[s.color],editNote:id=>edit(['note:'+id]),editDay:day=>edit([dateKey(day)])};
}

