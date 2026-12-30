import { branchLabel } from './branch-label.js'
import { inkText, paint } from './ink.js'
import { escapeHtml } from './render-note-row.js'

const key = 'livenotepad.paper.v1'
export function preferences(value) {
  return {
    theme: ['day','cream','night'].includes(value?.theme) ? value.theme : 'auto',
    dots: value?.dots === true, large: value?.large === true
  }
}

export function paperRow(note, suffix = '') {
  const labels = branchLabel(note)
  return '<span class="ink-copy">'+inkText(String(note.text ?? ''),note.ink)+'</span>'+
    escapeHtml(suffix)+(labels ? '<span class="paper-labels">'+labels+'</span>' : '')
}

function selectedText() {
  const selection = window.getSelection()
  if (!selection?.rangeCount || selection.isCollapsed) return
  const range = selection.getRangeAt(0)
  const el = range.startContainer
  const copy = (el.nodeType === 1 ? el : el.parentElement)?.closest('#list .ink-copy')
  if (!copy?.contains(range.endContainer)) return
  const prefix = document.createRange()
  prefix.selectNodeContents(copy)
  prefix.setEnd(range.startContainer,range.startOffset)
  const start = prefix.toString().length
  return { id:copy.closest('[data-id]').dataset.id, text:copy.textContent, start, end:start+range.toString().length }
}

export function mountPaper({find, save, notify}) {
  const $ = id => document.getElementById(id)
  const root = document.documentElement
  let view = preferences()
  try { view = preferences(JSON.parse(localStorage.getItem(key))) } catch {}
  function apply(next, persist = true) {
    view = preferences(next)
    root.dataset.paper = view.theme
    root.toggleAttribute('data-dots',view.dots)
    root.toggleAttribute('data-large',view.large)
    if (view.theme === 'night') root.dataset.forceDark = 'true'
    else root.removeAttribute('data-force-dark')
    $('paperTheme').value = view.theme
    for (const b of $('paperPrefs').querySelectorAll('[data-theme]')) {
      b.setAttribute('aria-pressed',String(b.dataset.theme === view.theme))
    }
    $('paperDots').checked = view.dots
    $('paperLarge').checked = view.large
    const draft = $('draft')
    if (draft.value) {
      draft.style.height = 'auto'
      draft.style.height = draft.scrollHeight+'px'
    }
    if (persist) {
      try { localStorage.setItem(key,JSON.stringify(view)) }
      catch { notify('Настройки действуют до закрытия страницы') }
    }
  }
  apply(view,false)
  $('paperTheme').onchange = () => apply({...view,theme:$('paperTheme').value})
  $('paperDots').onchange = () => apply({...view,dots:$('paperDots').checked})
  $('paperLarge').onchange = () => apply({...view,large:$('paperLarge').checked})
  const sheet = $('notebookSettings')
  $('openSettings').onclick = () => {
    show(null)
    sheet.showModal()
    sheet.scrollTop = 0
  }
  $('settingsDone').onclick = () => sheet.close()
  sheet.onclose = () => {
    if (!document.querySelector('#monitorBackdrop.visible')) $('viewBtn').focus({preventScroll:true})
  }
  $('paperReset').onclick = () => apply({})
  const history = []
  const bar = $('inkBar')
  function show(panel) {
    for (const [button,id] of [['viewBtn','paperPrefs'],['inkBtn','inkBar']]) {
      $(id).hidden = panel !== id
      $(button).setAttribute('aria-expanded',String(panel === id))
    }
    root.toggleAttribute('data-marking',!bar.hidden)
    if (bar.hidden) window.getSelection()?.removeAllRanges()
  }
  $('viewBtn').onclick = () => show($('paperPrefs').hidden ? 'paperPrefs' : null)
  $('inkBtn').onclick = () => show(bar.hidden ? 'inkBar' : null)
  $('inkDone').onclick = () => show(null)
  document.addEventListener('keydown',e => {
    if (e.key === 'Escape' && (!bar.hidden || !$('paperPrefs').hidden)) show(null)
  })
  for (const type of ['touchstart','touchmove','touchend','mousedown','mouseup','contextmenu','click']) {
    $('list').addEventListener(type,e => { if (!bar.hidden) e.stopPropagation() },true)
  }
  let pending
  bar.onpointerdown = () => { pending = selectedText() }
  bar.onmousedown = e => e.preventDefault()
  let busy = false
  bar.onclick = async e => {
    const button = e.target.closest('[data-ink],#inkUndo')
    if (!button || busy) return
    const undo = button.id === 'inkUndo'
    const sel = undo ? history.at(-1) : selectedText() || (e.detail ? pending : null)
    pending = null
    if (!sel) return notify('Выделите слова внутри одной записи')
    const note = find(sel.id)
    if (!note || note.text !== sel.text || (undo && JSON.stringify(note.ink) !== JSON.stringify(sel.after))) {
      if (undo) history.pop()
      $('inkUndo').disabled = !history.length
      return notify('Запись изменилась. Выберите текст заново')
    }
    const before = note.ink ?? []
    const after = undo ? sel.before : paint(before,sel.start,sel.end,button.dataset.ink)
    if (JSON.stringify(before) === JSON.stringify(after)) return
    busy = true
    try {
      await save(note,after)
      if (undo) history.pop()
      else {
        history.push({id:note.id,text:note.text,before,after})
        if (history.length > 30) history.shift()
      }
      $('inkUndo').disabled = !history.length
      window.getSelection()?.removeAllRanges()
    } catch { notify('Не удалось сохранить выделение. Обновите лист') }
    finally { busy = false }
  }
  return () => apply({...view,theme:view.theme === 'night' ? 'auto' : 'night'})
}
