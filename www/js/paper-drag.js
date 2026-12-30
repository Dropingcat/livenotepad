const THRESHOLD = 7;

export function crossed(dx, dy) {
  return Math.hypot(dx, dy) >= THRESHOLD;
}

export function installDrag(root, { drop, hit }) {
  let state = null;
  let suppressClick = false;

  function cleanup() {
    if (!state) return;
    const s = state;
    state = null;
    document.removeEventListener('keydown', onKey);
    window.removeEventListener('blur', onBlur);
    root.removeEventListener('pointermove', onMove);
    root.removeEventListener('pointerup', onUp);
    s.el.removeEventListener('pointercancel', onCancel);
    s.el.removeEventListener('lostpointercapture', onLost);
    if (s.ghost) {
      s.ghost.remove();
      suppressClick=true;
      setTimeout(()=>{suppressClick=false;},300);
    }
    if (s.el.hasPointerCapture?.(s.pointerId)) s.el.releasePointerCapture(s.pointerId);
    document.querySelector?.(".slip-over")?.classList.remove("slip-over");
  }

  function onKey(e) {
    if (e.key === 'Escape') cleanup();
  }

  function onBlur() {
    cleanup();
  }

  function onCancel() {
    cleanup();
  }

  function onLost() {
    cleanup();
  }

  function makeGhost() {
    const g = document.createElement('div');
    g.className = 'paper-ghost';
    g.style.pointerEvents = 'none';
    g.style.position = 'fixed';
    const source=state.el;
    g.textContent=source.getAttribute('data-paper-label') || source.textContent?.trim() || 'Стикер';
    const color=source.getAttribute('data-paper-color');
    if(color) g.style.backgroundColor=color;
    const dialog=source.closest('dialog');
    if(dialog?.id==='stickerDialog') dialog.close();
    (document.querySelector?.('#historySheet[open]') || document.body).appendChild(g);
    return g;
  }

  function placeGhost(g, x, y) {
    g.style.left = x + 'px';
    g.style.top = y + 'px';
  }

  function onDown(e) {
    if (state || !e.isPrimary || e.button !== 0) return;
    suppressClick=false;
    const el = e.target.closest('[data-lift]');
    if (!el) return;
    suppressClick = false;
    state = {
      el,
      id: el.getAttribute('data-lift'),
      pointerId: e.pointerId,
      startX: e.clientX,
      startY: e.clientY,
      dragging: false,
      ghost: null,
    };
    el.addEventListener('pointercancel', onCancel);
    el.addEventListener('lostpointercapture', onLost);
    el.setPointerCapture(e.pointerId);
    document.addEventListener('keydown', onKey);
    window.addEventListener('blur', onBlur);
    root.addEventListener('pointermove', onMove);
    root.addEventListener('pointerup', onUp);
  }

  function onMove(e) {
    if (!state || e.pointerId !== state.pointerId) return;
    if (!state.dragging) {
      if (!crossed(e.clientX - state.startX, e.clientY - state.startY)) return;
      state.dragging = true;
      state.ghost = makeGhost();
    }
    placeGhost(state.ghost, e.clientX, e.clientY);
    hit(e.clientX, e.clientY);
  }

  function onUp(e) {
    if (!state || e.pointerId !== state.pointerId) return;
    const s = state;
    if (!s.dragging) {
      cleanup();
      return;
    }
    suppressClick = true;
    const key = hit(e.clientX, e.clientY);
    cleanup();
    if (key != null) drop(s.id, key);
  }

  function onClick(e) {
    if (!suppressClick || e.detail===0) return;
    suppressClick = false;
    e.preventDefault();
    e.stopPropagation();
  }

  root.addEventListener('pointerdown', onDown);
  root.addEventListener('click', onClick, true);

  return function destroy() {
    cleanup();
    root.removeEventListener('pointerdown', onDown);
    root.removeEventListener('click', onClick, true);
  };
}
