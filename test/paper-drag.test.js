import test from 'node:test';
import assert from 'node:assert/strict';
import { installDrag, crossed } from '../www/js/paper-drag.js';

function makeEl(tag = 'div') {
  const el = {
    tagName: tag.toUpperCase(),
    parentNode: null,
    children: [],
    attrs: {},
    style: {},
    className: '',
    listeners: {},
    pointerId: null,
    getAttribute(name) {
      return Object.prototype.hasOwnProperty.call(this.attrs, name) ? this.attrs[name] : null;
    },
    setPointerCapture(id) {
      this.pointerId = id;
    },
    addEventListener(type, fn) {
      (this.listeners[type] ||= []).push(fn);
    },
    removeEventListener(type, fn) {
      this.listeners[type] = (this.listeners[type] || []).filter((f) => f !== fn);
    },
    appendChild(child) {
      child.parentNode = this;
      this.children.push(child);
    },
    remove() {
      if (!this.parentNode) return;
      this.parentNode.children = this.parentNode.children.filter((c) => c !== this);
      this.parentNode = null;
    },
    closest(sel) {
      let node = this;
      while (node) {
        if (sel === '[data-lift]' && node.getAttribute('data-lift') != null) return node;
        node = node.parentNode;
      }
      return null;
    },
    dispatch(type, props = {}) {
      const event = { defaultPrevented:false, type, target: this, ...props };
      event.preventDefault = () => { event.defaultPrevented = true; };
      event.stopPropagation = () => { event.stopped = true; };
      for (const fn of [...(this.listeners[type] || [])]) fn(event);
      return event;
    },
  };
  return el;
}

function makeEnv() {
  const body = makeEl('body');
  const listeners = { document: {}, window: {} };
  globalThis.document = {
    body,
    createElement: (tag) => makeEl(tag),
    addEventListener(type, fn) { (listeners.document[type] ||= []).push(fn); },
    removeEventListener(type, fn) {
      listeners.document[type] = (listeners.document[type] || []).filter((f) => f !== fn);
    },
  };
  globalThis.window = {
    addEventListener(type, fn) { (listeners.window[type] ||= []).push(fn); },
    removeEventListener(type, fn) {
      listeners.window[type] = (listeners.window[type] || []).filter((f) => f !== fn);
    },
  };
  return { body, listeners };
}

function fire(list, type, props = {}) {
  for (const fn of [...(list[type] || [])]) fn({ type, ...props });
}

function setup(env) {
  const root = makeEl('div');
  const lift = makeEl('div');
  lift.attrs['data-lift'] = 'A';
  root.appendChild(lift);
  return { root, lift };
}

function ghostCount(env) {
  return env.body.children.filter((c) => c.className === 'paper-ghost').length;
}

const pointer = (id, x, y) => ({ pointerId: id, clientX: x, clientY: y, isPrimary: true, button: 0 });

test('crossed reports a 7px Euclidean threshold', () => {
  assert.equal(crossed(6, 0), false);
  assert.equal(crossed(0, 0), false);
  assert.equal(crossed(7, 0), true);
  assert.equal(crossed(0, 7), true);
  assert.equal(crossed(-7, 0), true);
  assert.equal(crossed(3, 4), false);
  assert.equal(crossed(5, 5), true);
  assert.equal(crossed(0, 7.001), true);
  assert.equal(crossed(-8, 0), true);
});

test('drops on a valid drag release and shows/cleans a ghost', () => {
  const env = makeEnv();
  const { root, lift } = setup(env);
  const drops = [];
  let hits = 0;
  installDrag(root, {
    hit: () => { hits += 1; return 'B'; },
    drop: (id, key) => drops.push([id, key]),
  });

  root.dispatch('pointerdown', { ...pointer(1, 10, 10), target: lift });
  root.dispatch('pointermove', { ...pointer(1, 20, 10), target: lift });
  assert.equal(ghostCount(env), 1);
  root.dispatch('pointerup', { ...pointer(1, 20, 10), target: lift });

  assert.deepEqual(drops, [['A', 'B']]);
  assert.equal(ghostCount(env), 0);
  assert.ok(hits >= 2);
});

test('does not drop below threshold or on a null hit', () => {
  const env = makeEnv();
  const { root, lift } = setup(env);
  const drops = [];
  installDrag(root, {
    hit: () => null,
    drop: (id, key) => drops.push([id, key]),
  });

  root.dispatch('pointerdown', { ...pointer(1, 10, 10), target: lift });
  root.dispatch('pointermove', { ...pointer(1, 12, 12), target: lift });
  root.dispatch('pointerup', { ...pointer(1, 12, 12), target: lift });
  assert.deepEqual(drops, []);

  root.dispatch('pointerdown', { ...pointer(2, 10, 10), target: lift });
  root.dispatch('pointermove', { ...pointer(2, 20, 20), target: lift });
  root.dispatch('pointerup', { ...pointer(2, 20, 20), target: lift });
  assert.deepEqual(drops, []);
});

test('ignores secondary buttons and pointers', () => {
  const env = makeEnv();
  const { root, lift } = setup(env);
  const drops = [];
  installDrag(root, {
    hit: () => 'B',
    drop: (id, key) => drops.push([id, key]),
  });

  root.dispatch('pointerdown', { pointerId: 1, clientX: 10, clientY: 10, isPrimary: false, button: 0, target: lift });
  root.dispatch('pointerdown', { pointerId: 2, clientX: 10, clientY: 10, isPrimary: true, button: 2, target: lift });
  root.dispatch('pointermove', { pointerId: 2, clientX: 20, clientY: 20, target: lift });
  root.dispatch('pointerup', { pointerId: 2, clientX: 20, clientY: 20, target: lift });
  assert.deepEqual(drops, []);
  assert.equal(ghostCount(env), 0);
});

test('suppresses click only after a drag', () => {
  const env = makeEnv();
  const { root, lift } = setup(env);
  installDrag(root, { hit: () => 'B', drop: () => {} });

  root.dispatch('pointerdown', { ...pointer(1, 10, 10), target: lift });
  root.dispatch('pointermove', { ...pointer(1, 20, 10), target: lift });
  root.dispatch('pointerup', { ...pointer(1, 20, 10), target: lift });
  assert.equal(root.dispatch('click', { target: lift }).defaultPrevented, true);

  root.dispatch('pointerdown', { ...pointer(2, 10, 10), target: lift });
  root.dispatch('pointerup', { ...pointer(2, 10, 10), target: lift });
  assert.equal(root.dispatch('click', { target: lift }).defaultPrevented, false);
});

test('Escape and blur cancel and clean up', () => {
  const env = makeEnv();
  const { root, lift } = setup(env);
  const drops = [];
  installDrag(root, {
    hit: () => 'B',
    drop: (id, key) => drops.push([id, key]),
  });

  root.dispatch('pointerdown', { ...pointer(1, 10, 10), target: lift });
  root.dispatch('pointermove', { ...pointer(1, 20, 10), target: lift });
  assert.equal(ghostCount(env), 1);
  fire(env.listeners.document, 'keydown', { key: 'Escape' });
  assert.equal(ghostCount(env), 0);
  root.dispatch('pointerup', { ...pointer(1, 20, 10), target: lift });
  assert.deepEqual(drops, []);

  root.dispatch('pointerdown', { ...pointer(2, 10, 10), target: lift });
  root.dispatch('pointermove', { ...pointer(2, 20, 10), target: lift });
  assert.equal(ghostCount(env), 1);
  fire(env.listeners.window, 'blur');
  assert.equal(ghostCount(env), 0);
  root.dispatch('pointerup', { ...pointer(2, 20, 10), target: lift });
  assert.deepEqual(drops, []);
});

test('dragging one sticker shows its own label, not the stack count', () => {
  const env=makeEnv()
  const {root,lift}=setup(env)
  lift.attrs['data-paper-label']='Для блинов'
  lift.textContent='Для блинов ×4'
  const end=installDrag(root,{hit:()=>null,drop:()=>assert.fail('cancelled')})
  root.dispatch('pointerdown',{...pointer(1,10,10),target:lift})
  root.dispatch('pointermove',{...pointer(1,24,10),target:lift})
  assert.equal(env.body.children.find(el=>el.className==='paper-ghost').textContent,'Для блинов')
  end()
  assert.equal(ghostCount(env),0)
})
