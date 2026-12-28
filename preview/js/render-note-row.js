// www/js/render-note-row.js
// Чистый рендер строки заметки. Без DOM, без IDB.
// Контракт: default-опции дают ровно тот HTML, что был в render() до DL-001
// (sheet-строка с бейджами/обёртками эмулируется опциями — не наоборот).

export function escapeHtml(text) {
  return String(text ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

export function renderNoteRow(note, opts = {}) {
  if (!note || typeof note !== 'object') return '';

  const {
    variant = 'sheet',
    now = Date.now(),
    classes = {},
    formatDue = null,
    branchName = null,
    branchStyle = null,
    showBranch = true,
    showDue = true,
    showPin = true,
    showCompleted = true,
    showMove = false,
    // DL-001 compat: воспроизводят текущий sheet-шаблон renderNote() побайтово.
    swipeBg = false,
    swipeBgText = null,
    branch = false,
    branchStyleFn = null,
    bodyWrap = false,
    dueHtml = null,
    diagHtml = null,
    marker = '',
  } = opts;

  const id = note.id != null ? String(note.id) : '';
  const text = opts.paperRow ? opts.paperRow(note, opts.suffix) : escapeHtml(note.text);
  const closed = note.completedAt != null;
  const isCompleted = closed && showCompleted;

  const baseClass = classes.base ?? (variant === 'overdue' ? 'overdue-item' : 'note');
  const variantClass = classes[variant] ?? (variant === 'sheet' || variant === 'overdue' ? '' : `note--${variant}`);
  const completedClass = isCompleted ? (classes.completed ?? 'completed') : '';

  const cls = [baseClass, variantClass, completedClass].filter(Boolean).join(' ');

  let badges = '';
  if (showBranch && typeof branchName === 'function') {
    const name = branchName(note);
    if (name) {
      const style = typeof branchStyle === 'function' ? (branchStyle(note) ?? '') : '';
      const styleAttr = style ? ` style="${escapeHtml(style)}"` : '';
      badges += `<span class="note-branch"${styleAttr}>${escapeHtml(name)}</span>`;
    }
  }
  if (showDue && variant !== 'overdue' && typeof formatDue === 'function') {
    const due = formatDue(note, now);
    if (due) {
      badges += `<span class="note-due">${escapeHtml(due)}</span>`;
    }
  }
  // Просрочка: срок идёт отдельной меткой .due-label (контракт строки блока «Просрочено»).
  if (variant === 'overdue' && typeof formatDue === 'function') {
    const due = formatDue(note, now);
    badges += `<span class="due-label">${escapeHtml(due || '')}</span>`;
  }
  if (showPin && note.pinned) {
    badges += `<span class="note-pin" aria-label="Закреплено">📌</span>`;
  }

  let moveBtn = '';
  if (variant === 'capsule' && showMove) {
    moveBtn = '<button class="capsule-move" type="button" data-action="capsule-move" aria-label="перенести"></button>';
  }

  let pre = '';
  if (marker) pre += marker;
  if (swipeBg) {
    const label = typeof swipeBgText === 'function' ? swipeBgText(note)
      : (closed ? 'снять' : 'выполнено');
    pre += `<div class="swipe-bg">${label}</div>`;
  }
  if (branch && typeof branchStyleFn === 'function') {
    pre += `<div class="note-branch" style="${escapeHtml(branchStyleFn(note.branch) ?? '')}"></div>`;
  }

  const hint = '<span class="note-hint" aria-hidden="true">⋮</span>';
  const core = `<div class="note-text">${text}</div>${badges}${moveBtn}${typeof dueHtml === 'function' ? dueHtml(note, now) : ''}${typeof diagHtml === 'function' ? diagHtml(note, now) : ''}${hint}`;
  const body = bodyWrap ? `<div class="note-body">${core}</div>` : core;

  return `<div class="${cls}" data-id="${escapeHtml(id)}">${pre}${body}</div>`;
}
