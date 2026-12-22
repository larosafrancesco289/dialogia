import { test } from 'node:test';
import assert from 'node:assert/strict';
import { placeMenu } from '@/lib/ui/menuPlacement';

const view = { width: 1000, height: 800 };
const menu = { width: 240, height: 200 };
const button = (top: number, left = 100) => ({ top, bottom: top + 24, left });

test('a menu opens under its button, from the button’s left edge', () => {
  assert.deepEqual(placeMenu(button(100), menu, view), { side: 'below', left: 100, top: 132 });
});

test('it opens above when there is no room below', () => {
  assert.deepEqual(placeMenu(button(700), menu, view), { side: 'above', left: 100, top: 492 });
});

test('with room on neither side it takes the larger, and stays inside the window', () => {
  const tall = { width: 240, height: 700 };
  assert.deepEqual(placeMenu(button(300), tall, view), { side: 'below', left: 100, top: 92 });
  assert.deepEqual(placeMenu(button(500), tall, view), { side: 'above', left: 100, top: 8 });
});

test('a button near the right edge does not push the menu out of the window', () => {
  assert.equal(placeMenu(button(100, 950), menu, view).left, 752);
});
