import test from 'node:test';
import assert from 'node:assert/strict';
import { ITEMS, SLOTS, SPRITES, drawPlacedItems, roomItemPlacement } from '../src/shop-catalog.js';

function pixels(id) {
  const { x, y } = roomItemPlacement(id);
  const runs = SPRITES[id].runs;
  return {
    left: x + 2 * Math.min(...runs.map((r) => r.x)),
    right: x + 2 * Math.max(...runs.map((r) => r.x + r.n)),
    top: y + 2 * Math.min(...runs.map((r) => r.y)),
    bottom: y + 2 * (1 + Math.max(...runs.map((r) => r.y))),
  };
}

const intersects = (a, b) => a.left < b.right && a.right > b.left && a.top < b.bottom && a.bottom > b.top;

test('window decor hangs from new trim and all sill items rest on the ledge', () => {
  const curtain = pixels('teal-curtain');
  const { mirrorAxis } = roomItemPlacement('teal-curtain');
  assert.equal(mirrorAxis, 96);
  assert.deepEqual(curtain, { left: 52, right: 80, top: 18, bottom: 38 });
  assert.deepEqual([2 * mirrorAxis - curtain.right, 2 * mirrorAxis - curtain.left], [112, 140]);
  for (const id of ['sun-mobile', 'star-garland']) {
    const { left, right, top } = pixels(id);
    assert.equal(top, 16);
    assert.ok(Math.abs((left + right) / 2 - 96) <= 2);
  }
  for (const { id } of ITEMS.filter((item) => item.slot === 'sill')) {
    const { left, right, bottom } = pixels(id);
    assert.ok(left >= 52 && right <= 72);
    assert.equal(bottom, 62);
  }
});

test('all 18 room props fit without clipping or crossing other slots, the pet, or souvenirs', () => {
  const reserved = [
    { left: 64, top: 62, right: 128, bottom: 134 }, // pet, including a lifted pose
    { left: 128, top: 78, right: 142, bottom: 92 }, // reaction bubble
    { left: 24, top: 65, right: 40, bottom: 75 },
    { left: 147, top: 103, right: 161, bottom: 117 },
    { left: 151, top: 42, right: 165, bottom: 56 },
  ];
  const props = ITEMS.map(({ id, slot }) => {
    const sprite = pixels(id);
    const { shadow, mirrorAxis } = roomItemPlacement(id);
    if (mirrorAxis !== undefined) sprite.right = 2 * mirrorAxis - sprite.left;
    const bounds = shadow ? {
      left: Math.min(sprite.left, shadow.x),
      right: Math.max(sprite.right, shadow.x + shadow.w),
      top: sprite.top,
      bottom: Math.max(sprite.bottom, shadow.y + 2),
    } : sprite;
    assert.ok(bounds.left >= 0 && bounds.top >= 0 && bounds.right <= 192 && bounds.bottom <= 144, id);
    assert.ok(reserved.every((area) => !intersects(bounds, area)), id);
    if (slot === 'corner') assert.ok(bounds.left >= 14, id);
    if (slot === 'nook') assert.equal(sprite.bottom, 117, id);
    return { id, slot, bounds };
  });
  assert.equal(props.length, 18);
  for (const a of props) {
    for (const b of props.filter((other) => other.slot !== a.slot)) {
      assert.ok(!intersects(a.bounds, b.bounds), a.id + ' / ' + b.id);
    }
  }
});

test('only floor props draw two translucent contact rows before their unchanged glyph', () => {
  for (const { id, slot } of ITEMS) {
    const rects = [];
    const ctx = {
      fillStyle: 'original',
      fillRect(x, y, w, h) { rects.push([x, y, w, h, this.fillStyle]); },
    };
    drawPlacedItems(ctx, { [slot]: id });
    const { x, y, shadow, mirrorAxis } = roomItemPlacement(id);
    if (['nook', 'corner', 'mat'].includes(slot)) {
      assert.equal(shadow.y + 1, pixels(id).bottom);
      assert.deepEqual(rects.splice(0, 2), [
        [shadow.x, shadow.y, shadow.w, 1, '#704d3928'],
        [shadow.x + 1, shadow.y + 1, shadow.w - 2, 1, '#704d391a'],
      ]);
    } else assert.equal(shadow, null);
    if (mirrorAxis !== undefined) {
      assert.equal(rects.length, SPRITES[id].runs.length * 2);
      for (let i = 0; i < rects.length; i += 2) {
        const [left, top, width, height, ink] = rects[i];
        assert.deepEqual(rects[i + 1], [2 * mirrorAxis - left - width, top, width, height, ink]);
      }
    } else assert.equal(rects.length, SPRITES[id].runs.length);
    assert.equal(rects[0][0], x + 2 * SPRITES[id].runs[0].x);
    assert.equal(rects[0][1], y);
    assert.equal(rects[0][3], 2);
    assert.equal(ctx.fillStyle, 'original');
  }
  assert.deepEqual(Object.keys(SLOTS), ['rail', 'sill', 'wall', 'nook', 'corner', 'mat']);
});
