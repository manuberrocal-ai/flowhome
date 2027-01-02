import { test } from 'node:test';
import assert from 'node:assert/strict';
import { setImmediate as settled } from 'node:timers/promises';
import { prepareStudio } from '../src/lib/studio-entry.ts';

function fixture(t, { hash = '', observer = true } = {}) {
  const element = () => {
    const attributes = new Map();
    return Object.assign(new EventTarget(), {
      setAttribute: (key, value) => attributes.set(key, value),
      removeAttribute: key => attributes.delete(key),
      busy: () => attributes.has('aria-busy'),
      closest: () => null, dataset: {}, hidden: true, isConnected: true,
      label: { textContent: 'Check fit & price' },
      querySelector() { return this.label; },
    });
  };
  const hero = element(), fold = element(), root = element(), first = element(), last = element();
  root.closest = () => fold;
  const calls = [], sheets = [], observed = [];
  let near;
  class Observer {
    constructor(callback) { near = () => callback([{ isIntersecting: true }]); }
    observe(el) { observed.push(el); }
    disconnect() { observed.length = 0; }
  }
  const window = new EventTarget();
  if (observer) window.IntersectionObserver = Observer;
  const document = Object.assign(new EventTarget(), {
    querySelector: () => hero,
    querySelectorAll: () => [first, last],
    createElement: () => ({}),
    head: { append: link => sheets.push(link) },
  });
  for (const [key, value] of Object.entries({ document, window, location: { hash }, IntersectionObserver: Observer })) {
    const prior = Object.getOwnPropertyDescriptor(globalThis, key);
    Object.defineProperty(globalThis, key, { value, configurable: true });
    t.after(() => prior ? Object.defineProperty(globalThis, key, prior) : delete globalThis[key]);
  }
  const script = Promise.withResolvers();
  prepareStudio(root, '/planner.css', () => {
    calls.push('load');
    return script.promise;
  });
  const ready = () => script.resolve({
    initStudio: () => {
      calls.push('init');
      return {
        openFrom: button => calls.push(button === last ? 'last' : 'first'),
        setLamp: value => calls.push(value),
      };
    },
  });
  return { root, first, last, fold, document, window, observed, calls, sheets, ready, near, script };
}

test('planner waits for proximity, then waits for both styles and script exactly once', async t => {
  const { observed, calls, sheets, near, ready, root } = fixture(t);
  assert.equal(observed.length, 2);
  assert.deepEqual(calls, []);
  assert.equal(sheets.length, 0);
  near();
  near();
  assert.equal(observed.length, 0);
  assert.equal(sheets.length, 1);
  assert.equal(sheets[0].href, '/planner.css');
  ready();
  await settled();
  assert.deepEqual(calls, ['load']);
  assert.ok(root.busy());
  sheets[0].onload();
  await settled();
  assert.deepEqual(calls, ['load', 'init']);
  assert.ok(!root.busy());
});

test('rapid taps keep the latest choice and never replay a click', async t => {
  const { first, last, calls, sheets, ready } = fixture(t);
  let clicks = 0;
  last.addEventListener('click', () => clicks++);
  first.dispatchEvent(new Event('click'));
  last.dispatchEvent(new Event('click'));
  assert.ok(!first.busy() && last.busy());
  assert.equal(first.label.textContent, 'Check fit & price');
  assert.equal(last.label.textContent, 'Loading setup…');
  sheets[0].onload();
  ready();
  await settled();
  assert.deepEqual(calls, ['load', 'init', 'last']);
  assert.equal(clicks, 1);
  assert.ok(!last.busy());
  assert.equal(last.label.textContent, 'Check fit & price');
  first.dispatchEvent(new Event('click'));
  assert.equal(calls.at(-1), 'first');
});

test('switching sections while a download is pending cancels the queued action', async t => {
  const { first, calls, sheets, window, ready } = fixture(t, { hash: '#guides' });
  assert.deepEqual(calls, []);
  first.dispatchEvent(new Event('click'));
  window.dispatchEvent(new Event('hashchange'));
  sheets[0].onload();
  ready();
  await settled();
  assert.deepEqual(calls, ['load', 'init']);
  assert.ok(!first.busy());
});

test('lamp choice survives a slow download and is cleared on a change of room', async t => {
  const { document, calls, sheets, ready } = fixture(t);
  const lamp = detail => document.dispatchEvent(new CustomEvent('flowhome:lamp-choice', { detail }));
  lamp('dim');
  document.dispatchEvent(new Event('flowhome:scene-change'));
  lamp('color');
  sheets[0].onload();
  ready();
  await settled();
  assert.deepEqual(calls, ['load', 'init', 'color']);
});

for (const options of [{ hash: '#studio-window-wand' }, { hash: '#room-plan-office' }, { observer: false }]) {
  test('planner starts without scrolling for ' + (options.hash || 'browsers without an observer'), async t => {
    const { calls, sheets, ready } = fixture(t, options);
    assert.deepEqual(calls, ['load']);
    ready();
    sheets[0].onload();
    await settled();
    assert.deepEqual(calls, ['load', 'init']);
  });
}

for (const failed of ['css', 'js']) {
  test('failed ' + failed + ' leaves no misleading planner controls or busy indicators', async t => {
    const { root, first, last, calls, sheets, ready, script } = fixture(t);
    first.dispatchEvent(new Event('click'));
    if (failed === 'css') {
      ready();
      sheets[0].onerror();
    } else {
      sheets[0].onload();
      script.reject(new Error('offline'));
    }
    await settled();
    assert.deepEqual(calls, ['load']);
    assert.ok(!first.busy() && !root.busy());
    assert.ok(first.hidden && last.hidden);
  });
}

test('a failed selection returns focus to its own fallback only when the visitor stayed', async t => {
  const { document, first, script, sheets } = fixture(t);
  const fallback = { focus: options => { assert.ok(options.preventScroll); document.activeElement = fallback; } };
  first.closest = selector => selector === '.selection-action' ? { querySelector: () => fallback } : null;
  document.activeElement = first;
  first.dispatchEvent(new Event('click'));
  sheets[0].onload();
  script.reject(new Error('offline'));
  await settled();
  assert.equal(document.activeElement, fallback);
  assert.equal(first.label.textContent, 'Check fit & price');
});
