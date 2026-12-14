import test from 'node:test';
import assert from 'node:assert/strict';
import { applyMask } from '../src/utils/cutout.js';

function alpha(pixels, width, options) {
  const data = new Uint8ClampedArray(pixels.flat());
  applyMask({ data }, width, pixels.length / width, options);
  return [...data.filter((_, i) => i % 4 === 3)];
}
const black = [0, 0, 0, 255];
const white = [255, 255, 255, 255];
for (const [keyHex, pixel] of [['#000000', black], ['#00ff00', [0,255,0,255]], ['#ff0000', [255,0,0,255]]]) {
  test('Exact key ' + keyHex, () => {
    assert.deepEqual(alpha([pixel, white], 2, { mode:'chroma', keyHex, tolerance:0, feather:0 }), [0,255]);
  });
}
test('Feather scales existing opacity', () => {
  assert.deepEqual(alpha([[15,0,0,100]], 1, {mode:'chroma', keyHex:'#000000', tolerance:10, feather:10}), [50]);
});
test('Only global mode clears a disconnected white island', () => {
  const pixels = Array(25).fill(white);
  for (const i of [7,11,13,17]) pixels[i] = black;
  const result = alpha(pixels,5,{mode:'auto'});
  assert.equal(result[0],0);
  assert.equal(result[12],255);
  assert.equal(alpha(pixels,5,{mode:'global'})[12],0);
});
test('Transparent padding does not key out a black subject', () => {
  const pixels = Array(9).fill([0,0,0,0]);
  pixels[4] = black;
  assert.equal(alpha(pixels,3,{mode:'auto'})[4],255);
});
