// Run with: node --test "tests/*.test.js"
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const M = require('../js/scene-math.js');

const close = (actual, expected, message) =>
  assert.ok(Math.abs(actual - expected) < 1e-4, `${message || 'value'}: ${actual} is not close to ${expected}`);

const camera = (eye, target, fov, aspect) => M.multiply(M.perspective(fov, aspect, 0.1, 60), M.lookAt(eye, target));

test('multiply by identity keeps the matrix', () => {
  const identity = new Float32Array([1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1]);
  const view = M.lookAt([3, 4, 5], [0, 0, 0]);
  M.multiply(view, identity).forEach((value, i) => close(value, view[i], `right ${i}`));
  M.multiply(identity, view).forEach((value, i) => close(value, view[i], `left ${i}`));
});

test('the camera target is projected to the centre of the canvas', () => {
  const [x, y] = M.projectToPixels(camera([8, 5, 11], [0, -0.5, 0], 37, 1.6), [0, -0.5, 0], [0, 0], 1600, 1000);
  close(x, 800, 'x');
  close(y, 500, 'y');
});

test('shift moves the projection right and up', () => {
  const [x, y] = M.projectToPixels(camera([0, 0, 10], [0, 0, 0], 40, 1), [0, 0, 0], [0.5, 0.5], 100, 100);
  close(x, 75, 'x');
  close(y, 25, 'y');
});

test('a viewing ray hits the point that is projected to the same clip position', () => {
  const eye = [6, 3, 8];
  const target = [0, 0, 0];
  const point = [1.2, -0.7, 0.4];
  const aspect = 1.5;
  const [px, py] = M.projectToPixels(camera(eye, target, 35, aspect), point, [0, 0], 2, 2);
  const ray = M.rayDirection(eye, target, 35, aspect, [px - 1, 1 - py]);
  const expected = M.normalize(point.map((value, i) => value - eye[i]));
  ray.forEach((value, i) => close(value, expected[i], `axis ${i}`));
});

test('fitFov keeps the framed width visible on slim canvases', () => {
  const halfWidth = (fov, aspect) => Math.tan((fov * Math.PI) / 360) * aspect;
  close(halfWidth(M.fitFov(38, 1.1, 1.72), 1.1), halfWidth(38, 1.72), 'half width');
  close(M.fitFov(38, 2.4, 1.72), 38, 'wide canvases stay as framed');
});

test('random numbers are deterministic and stay in [0, 1)', () => {
  const a = M.createRandom(7);
  const b = M.createRandom(7);
  for (let i = 0; i < 1000; i++) {
    const value = a();
    assert.equal(value, b());
    assert.ok(value >= 0 && value < 1);
  }
});

test('hexToRgb parses custom property values including whitespace', () => {
  assert.deepEqual(M.hexToRgb(' #FF0080'), [1, 0, 128 / 255]);
});
