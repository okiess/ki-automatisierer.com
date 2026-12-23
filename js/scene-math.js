/*
 * Pure math for the paper scenes: camera matrices, projection and seeding.
 * Matrices are column-major Float32Arrays, the layout WebGL expects.
 * No DOM and no WebGL in here, so everything is unit-testable (see tests/).
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) { module.exports = factory(); }
  else { root.SceneMath = factory(); }
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  function subtract(a, b) { return [a[0] - b[0], a[1] - b[1], a[2] - b[2]]; }
  function dot(a, b) { return a[0] * b[0] + a[1] * b[1] + a[2] * b[2]; }
  function cross(a, b) {
    return [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
  }
  function normalize(v) {
    var length = Math.hypot(v[0], v[1], v[2]) || 1;
    return [v[0] / length, v[1] / length, v[2] / length];
  }

  function perspective(fovDegrees, aspect, near, far) {
    var f = 1 / Math.tan((fovDegrees * Math.PI) / 360);
    var range = 1 / (near - far);
    return new Float32Array([
      f / aspect, 0, 0, 0,
      0, f, 0, 0,
      0, 0, (near + far) * range, -1,
      0, 0, 2 * near * far * range, 0
    ]);
  }

  /* Widens the vertical angle on slim canvases, so the framed width stays visible. */
  function fitFov(fovDegrees, aspect, framedAspect) {
    var widening = Math.max(1, framedAspect / aspect);
    return (Math.atan(Math.tan((fovDegrees * Math.PI) / 360) * widening) * 360) / Math.PI;
  }

  function lookAt(eye, target) {
    var z = normalize(subtract(eye, target));
    var x = normalize(cross([0, 1, 0], z));
    var y = cross(z, x);
    return new Float32Array([
      x[0], y[0], z[0], 0,
      x[1], y[1], z[1], 0,
      x[2], y[2], z[2], 0,
      -dot(x, eye), -dot(y, eye), -dot(z, eye), 1
    ]);
  }

  function multiply(a, b) {
    var out = new Float32Array(16);
    for (var column = 0; column < 4; column++) {
      for (var row = 0; row < 4; row++) {
        for (var k = 0; k < 4; k++) { out[column * 4 + row] += a[k * 4 + row] * b[column * 4 + k]; }
      }
    }
    return out;
  }

  /* World point to CSS pixels. `shift` moves the picture in clip space. */
  function projectToPixels(viewProjection, point, shift, width, height) {
    var m = viewProjection;
    var x = m[0] * point[0] + m[4] * point[1] + m[8] * point[2] + m[12];
    var y = m[1] * point[0] + m[5] * point[1] + m[9] * point[2] + m[13];
    var w = m[3] * point[0] + m[7] * point[1] + m[11] * point[2] + m[15];
    return [(((x / w) + shift[0]) * 0.5 + 0.5) * width, (0.5 - ((y / w) + shift[1]) * 0.5) * height];
  }

  /* Direction of the viewing ray through a clip space position. */
  function rayDirection(eye, target, fovDegrees, aspect, clip) {
    var forward = normalize(subtract(target, eye));
    var right = normalize(cross(forward, [0, 1, 0]));
    var up = cross(right, forward);
    var t = Math.tan((fovDegrees * Math.PI) / 360);
    return normalize([0, 1, 2].map(function (i) {
      return forward[i] + right[i] * clip[0] * t * aspect + up[i] * clip[1] * t;
    }));
  }

  /* Deterministic pseudo random numbers, so every visit shows the same picture. */
  function createRandom(seed) {
    var state = seed >>> 0;
    return function () {
      state = (state + 0x6D2B79F5) >>> 0;
      var t = state;
      t = Math.imul(t ^ (t >>> 15), t | 1);
      t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  function hexToRgb(hex) {
    var value = parseInt(hex.trim().replace('#', ''), 16);
    return [((value >> 16) & 255) / 255, ((value >> 8) & 255) / 255, (value & 255) / 255];
  }

  function mix(a, b, amount) { return a + (b - a) * amount; }

  return {
    perspective: perspective,
    fitFov: fitFov,
    lookAt: lookAt,
    multiply: multiply,
    projectToPixels: projectToPixels,
    rayDirection: rayDirection,
    createRandom: createRandom,
    hexToRgb: hexToRgb,
    normalize: normalize,
    mix: mix
  };
});
