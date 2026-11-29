import { afterEach, expect, test } from 'vitest';
import themeInit from './theme-init.js?raw';

let frame: HTMLIFrameElement;
afterEach(() => frame?.remove());

function browser(stored: string | null = null, denied = false) {
  frame = document.createElement('iframe');
  document.body.append(frame);
  const win = frame.contentWindow! as Window & typeof globalThis;
  const doc = win.document;
  let dark = true;
  const media = new win.EventTarget();
  Object.defineProperty(media, 'matches', { get: () => dark });
  Object.defineProperty(win, 'matchMedia', { value: () => media });
  win.localStorage.clear();
  if (stored) win.localStorage.setItem('ui-mode', stored);
  const storage = denied
    ? {
        getItem() {
          throw new Error('Denied');
        },
        setItem() {
          throw new Error('Denied');
        },
        removeItem() {
          throw new Error('Denied');
        },
      }
    : win.localStorage;
  const boot = () =>
    new Function(
      'window',
      'document',
      'localStorage',
      'HTMLSelectElement',
      'Event',
      themeInit,
    )(win, doc, storage, win.HTMLSelectElement, win.Event);
  boot();
  // The head bootstrap must already have resolved dark before body content exists.
  const initialMode = doc.documentElement.dataset.mode;
  doc.body.innerHTML =
    '<select data-theme-select><option value="system">System</option><option value="light">Light</option><option value="dark">Dark</option></select>';
  doc.dispatchEvent(new win.Event('DOMContentLoaded'));
  return {
    win,
    doc,
    initialMode,
    select: doc.querySelector('select')!,
    choose(value: string) {
      const select = doc.querySelector('select')!;
      select.value = value;
      select.dispatchEvent(new win.Event('change', { bubbles: true }));
    },
    system(value: boolean) {
      dark = value;
      media.dispatchEvent(new win.Event('change'));
    },
  };
}

test('defaults to system before paint, follows changes, persists overrides and returns to system', () => {
  const b = browser();
  expect(b.initialMode).toBe('dark');
  expect(b.select.value).toBe('system');
  b.system(false);
  expect(b.doc.documentElement.dataset.mode).toBe('light');
  b.choose('dark');
  expect(b.win.localStorage.getItem('ui-mode')).toBe('dark');
  b.system(false);
  expect(b.doc.documentElement.style.colorScheme).toBe('dark');
  b.choose('system');
  expect(b.win.localStorage.getItem('ui-mode')).toBeNull();
  expect(b.doc.documentElement.dataset.mode).toBe('light');
});

test('restores an explicit preference rather than the opposite system appearance', () => {
  const b = browser('light');
  expect(b.initialMode).toBe('light');
  expect(b.select.value).toBe('light');
  b.system(true);
  expect(b.doc.documentElement.dataset.mode).toBe('light');
});

test.each([false, true])(
  'invalid or denied storage falls back to system and keeps session choices (denied=%s)',
  (denied) => {
    const b = browser('invalid', denied);
    expect(b.initialMode).toBe('dark');
    b.choose('light');
    b.system(true);
    expect(b.doc.documentElement.dataset.mode).toBe('light');
    b.choose('system');
    expect(b.doc.documentElement.dataset.mode).toBe('dark');
  },
);

test('synchronizes another tab including storage.clear()', () => {
  const b = browser('light');
  b.win.localStorage.setItem('ui-mode', 'dark');
  b.win.dispatchEvent(new b.win.StorageEvent('storage', { key: 'ui-mode' }));
  expect(b.select.value).toBe('dark');
  b.system(false);
  b.win.localStorage.clear();
  b.win.dispatchEvent(new b.win.StorageEvent('storage', { key: null }));
  expect(b.select.value).toBe('system');
  expect(b.doc.documentElement.dataset.mode).toBe('light');
});
