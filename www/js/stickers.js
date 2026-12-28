import { escapeHtml as esc } from './render-note-row.js';
import { BRANCHES } from './constants.js';

import {upgrade,transfer,stackAt} from './sticker-model.js';
const legacyKey = 'livenotepad.stickers.v1';
const storageKey = 'livenotepad.stickers.v2';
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
      if (typeof s?.key !== 'string' || seen.has(s.id??s.key) || typeof s.label !== 'string' ||
        !s.label.trim() || s.label.length>80 || !Number.isInteger(s.color) || !colors[s.color] ||
        typeof s.main !== 'boolean') return false;
      const key = s.key;
      if (key.startsWith('day:') || key.startsWith('month:')) {
        if (dateKey(stampOf(key),key.startsWith('month:'))!==key) return false;
      } else if (!/^note:.+/.test(key) && !(key.startsWith('branch:') && Object.hasOwn(BRANCHES,key.slice(7)))) return false;
      seen.add(s.id??key);
      return true;
    });
  } catch { return []; }
}

export function moveMain(items,fromKey,toKey) {
  const main = items.filter(s=>s.main);
  const from = main.findIndex(s=>(s.id??s.key)===fromKey);
  const to = main.findIndex(s=>(s.id??s.key)===toKey);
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
  const normalized=upgrade(clean);
  return clean.map(({key,color,label,main,id},i)=>{
    if (key.startsWith('note:') && !ids.has(key.slice(5))) throw new Error('Не найдена запись для стикера');
    if(id===undefined) return {key,color,label,main};
    const {origin,scope,stackRank}=normalized[i];
    if(!id || !parseStickers(JSON.stringify([{key:origin.key,color,label,main}])).length) throw Error('Неверный источник');
    return {key,color,label,main,id,scope,stackRank,origin:{key:origin.key,createdAt:origin.createdAt}};
  });
}

function loadPapers() {
  const raw=localStorage.getItem(storageKey);
  const old=raw===null ? localStorage.getItem(legacyKey) : null;
  const list=JSON.parse(raw??old??'[]');
  // Validate each old paper separately so repeated targets survive the upgrade.
  if (!Array.isArray(list) || list.some(s=>!parseStickers(JSON.stringify([s])).length))
    throw Error('Не удалось прочитать стикеры');
  const papers=upgrade(list);
  if(old!==null) localStorage.setItem(storageKey,JSON.stringify(papers));
  return papers;
}

export function stickerSnapshot(notes) {
  const ids = new Set(notes.map(n=>n.id));
  return checkedStickers(loadPapers().filter(s=>!s.key.startsWith('note:')||ids.has(s.key.slice(5))),notes);
}

export async function withStickers(next,write,merge=false) {
  if (next===undefined) return write();
  const current=loadPapers();
  const raw=localStorage.getItem(storageKey);
  const incoming=upgrade(next);
  const ids=new Map(current.map(s=>[s.id,s]));
  const merged=[...current];
  if (merge) for (const paper of incoming) {
    const old=ids.get(paper.id);
    if (!old) merged.push(paper);
    else if (['key','color','label','main','stackRank','scope'].some(k=>old[k]!==paper[k]) ||
      old.origin.key!==paper.origin.key || old.origin.createdAt!==paper.origin.createdAt)
      throw Error('Конфликт стикеров. Сохраните копию перед заменой.');
  }
  const value=JSON.stringify(merge?merged:incoming);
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

export function mountStickers({notes,changed,navigate,inFlow=()=>false}) {
  const el = id=>document.getElementById(id);
  const modal = el('stickerDialog');
  const shelf = el('mainStickers');
  let items = [], damaged=false, revision=null, targets = [], view = [], noteLabels = new Map();
  const stack=key=>stackAt(items,key);
  const get=key=>stack(key)[0];
  const active=()=>notes().filter(n=>n.deletedAt==null && !n.deleted).map(n=>'note:'+n.id);
  function reload() {
    try { items=loadPapers(); revision=localStorage.getItem(storageKey); damaged=false; }
    catch { damaged=true; el('draftWarning').hidden=false; el('draftWarning').textContent='Не удалось прочитать стикеры. Исходные данные сохранены.'; }
  }
  reload();
  function save(next) {
    try {
      if(damaged || revision!==localStorage.getItem(storageKey)) {
        window.alert('Стикеры изменились или недоступны. Скопируйте текст и обновите лист.');
        return false;
      }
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
  function edit(keys,index=0,item=null,scope='archive') {
    keys=[...new Set([...keys,...active(),...targets])];
    if(!keys.length) return;
    const key=keys[index];
    popup(item?'Изменить стикер':'Новый стикер',`<form id="slipForm">
      <label>Прикрепить к<select id="slipTarget">${keys.map((k,i)=>`<option value="${i}" ${i===index?'selected':''}>${esc(caption(k))}${get(k)?' •':''}</option>`).join('')}</select></label>
      <label>Текст стикера<textarea id="slipLabel" rows="3" maxlength="80" required placeholder="Что важно вспомнить?">${esc(item?.label||'')}</textarea></label>
      <div class="slip-colors">${colors.map((color,i)=>`<input type="radio" name="color" value="${i}" aria-label="${['Жёлтый','Мятный','Розовый','Голубой'][i]}" style="--slip:${color}" ${(item?.color??0)===i?'checked':''}>`).join('')}</div>
      <label class="slip-check"><input id="slipMain" type="checkbox" ${item?.main?'checked':''}> В главные стикеры</label>
      <div class="history-head"><button type="submit">Сохранить</button>${item?'<button type="button" id="slipRemove">Снять стикер</button>':''}</div>
    </form>`);
    const label=el('slipLabel');
    label.focus();
    el('slipForm').onsubmit=e=>{
      e.preventDefault();
      if (!label.value.trim() || label.value.length>80) return label.focus();
      const dest=keys[Number(el('slipTarget').value)];
      if (!dest || (dest.startsWith('note:')&&!active().includes(dest))) return;
      const data={label:label.value.trim(),color:Number(e.target.elements.color.value),main:el('slipMain').checked};
      const next=items.map(s=>s===item?{...s,...data}:s);
      if(item) {
        if(dest!==key) transfer(next,item.id,dest);
      } else {
        const id=crypto.randomUUID();
        next.push({...data,id,key:dest,scope:dest.startsWith('note:')?scope:'archive',origin:{key:dest,createdAt:Date.now()}});
        transfer(next,id,dest);
      }
      save(next);
    };
    if (item) el('slipRemove').onclick=()=>save(items.filter(v=>v.id!==item.id));
  }
  function openStack(key,scope='archive') {
    const pile=stack(key);
    if(!pile.length) return edit([key],0,null,scope);
    popup('Стикеры · '+pile.length,'<p>'+esc(caption(key))+'</p><div class="pile">'+pile.map((s,i)=>
      '<button data-pick="'+i+'" style="--slip:'+(scope==='archive'&&s.scope==='flow'?'#ddd':colors[s.color])+'">'+esc(s.label)+'</button>').join('')+
      '<button data-plus>＋ Ещё стикер</button></div>');
    modal.querySelector('[data-plus]').onclick=()=>edit([key],0,null,scope);
    modal.querySelectorAll('[data-pick]').forEach(b=>{
      const paper=pile[Number(b.dataset.pick)];
      b.onclick=()=>edit([key],0,paper,scope);
      if(pile.length<2) return;
      const lift=document.createElement('button');
      lift.textContent='Взять для переноса';
      lift.onclick=()=>{
        modal.close();
        const row=[...document.querySelectorAll('#historySheet[open] [data-history-id],#list [data-id]')]
          .find(r=>'note:'+(r.dataset.historyId||r.dataset.id)===key && r.closest('dialog')===document.querySelector('#historySheet[open]'));
        const slip=row?.querySelector('.paper-slip');
        if(!slip) return edit([key],0,paper,scope);
        slip.dataset.lift=paper.id;
        slip.textContent=paper.label+' ↗';
        slip.scrollIntoView({block:'center'});
      };
      b.after(lift);
    });
  }
  function drop(id,key) {
    if (!active().includes(key)) return;
    if(id==='+') return edit([key],0,null,'flow');
    const source=items.find(v=>v.id===id);
    if (!source || source.key===key) return;
    const next=items.map(v=>({...v}));
    transfer(next,id,key);
    save(next);
  }
  function badge(key,history=false) {
    const pile=stack(key);
    if(!pile.length) return noteSlip(null);
    const s=pile[0];
    const label=s.label+(pile.length>1?' ×'+pile.length:'');
    return noteSlip({...s,label}).replace('class="paper-slip"', 'class="paper-slip" data-lift="'+esc(s.id)+'"')
      .replace('--slip:'+colors[s.color],'--slip:'+(history&&s.scope==='flow'?'#dbd9d3':colors[s.color]));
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
    if (save(moveMain(items,a.id,b.id)) && full) {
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
      if ('add' in d) edit(targets,0,null,inFlow()?'flow':'archive');
      if (!s) return;
      if ('go' in d) { modal.close(); navigate(s.key); }
      if ('edit' in d) edit([s.key],0,s);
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
  el('newSticker').onclick=()=>edit(targets,0,null,inFlow()?'flow':'archive');
  window.addEventListener('storage',e=>{
    if (e.key!==storageKey && e.key!==null) return;
    reload();
    if (modal.open) {
      modal.close();
      window.alert('Стикеры изменены в другой вкладке. Откройте их заново.');
    }
    changed();
  });
  return {get,stack,refresh,pin,reload,badge,drop,openStack,color:s=>colors[s.color],
    fresh:()=>edit([...active(),dateKey(Date.now())],0,null,'flow'),
    editNote:(id,scope='flow')=>openStack('note:'+id,scope),editDay:day=>openStack(dateKey(day))};
}
