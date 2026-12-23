/*
 * Paper scenes: instanced sheets of paper in plain WebGL2, no libraries.
 *
 * Every sheet's position is a pure function of (sheet index, time), evaluated in
 * the vertex shader. There is no simulation state, so any moment can be drawn on
 * its own. Reduced motion simply draws one well chosen moment.
 *
 * Usage: <canvas data-scene="sort"></canvas>, started by site.js.
 */
(function () {
  'use strict';

  var M = window.SceneMath;
  var GRID_X = 6;
  var GRID_Z = 8;
  var MAX_PIXEL_RATIO = 2;
  var GATE_BARS = 4;
  var LABEL_MARGIN = 12;
  /* Canvas proportions the cameras are framed for. */
  var WIDE_ASPECT = 1.72;
  var COMPACT_ASPECT = 1;
  var WIDE_LAYOUT = 900; /* matches the breakpoint in styles.css */

  /* Formation ids are shared with the vertex shader. */
  var FORMATION = { sort: 0, rolodex: 1, ribbon: 2, wall: 3, towers: 4, gate: 9 };

  /*
   * wide / narrow / panel: camera per layout. `shift` moves the picture in clip
   * space, so copy and scene can share one canvas. `clear` keeps the copy free:
   * sheets shrink away where dot(clip, axis) drops from `to` to `from`.
   */
  var KEEP_ALL = { axis: [0, 0], from: -2, to: -1 };
  function clearLeft(from, to) { return { axis: [1, 0], from: from, to: to }; }
  function clearTop(from, to) { return { axis: [0, -1], from: -from, to: -to }; }

  var SCENES = {
    sort: {
      formation: FORMATION.sort, count: 522, still: 21, gate: true,
      wide: { eye: [8.4, 5.4, 11.2], target: [0, -0.5, 0], fov: 38, shift: [0.46, 0.08], clear: clearLeft(0, 0.1) },
      narrow: { eye: [8.4, 5.8, 11.2], target: [0, -0.3, 0], fov: 38, shift: [0, 0.02], clear: clearTop(0.96, 0.84), aspect: 0.78 },
      anchors: { task: [-0.6, 2.5, 1.6], tools: [2.2, 1.7, -0.6], agent: [2.5, 0, 3.2], result: [2.3, -2.5, -1.2] }
    },
    rolodex: {
      formation: FORMATION.rolodex, count: 58, still: 1.4,
      wide: { eye: [6.4, 3.2, 8.6], target: [0, 0, 0], fov: 33, shift: [0.46, -0.02] },
      narrow: { eye: [6.4, 3.2, 8.6], target: [0, 0, 0], fov: 32, shift: [0, 0] },
      panel: { eye: [6.4, 3.2, 8.6], target: [0, 0, 0], fov: 37, shift: [0.16, 0] }
    },
    ribbon: {
      formation: FORMATION.ribbon, count: 92, still: 3,
      wide: { eye: [2.6, 3.4, 10.4], target: [0, 0, 0], fov: 49, shift: [0.5, -0.02] },
      narrow: { eye: [2.6, 3.4, 10.4], target: [0, 0, 0], fov: 38, shift: [0, 0] }
    },
    wall: {
      formation: FORMATION.wall, count: 240, still: 6.2,
      wide: { eye: [-4.6, 7.2, 8.4], target: [0.2, 0, 0.4], fov: 40, shift: [0.46, -0.04], clear: clearLeft(0.2, 0.28) },
      narrow: { eye: [-4.6, 7.2, 8.4], target: [0, 0, 0], fov: 38, shift: [0, 0], clear: clearTop(0.95, 0.6) },
      panel: { eye: [-4.6, 7.2, 8.4], target: [0, 0, 0], fov: 42, shift: [0, 0], clear: clearLeft(-0.8, -0.68) }
    },
    towers: {
      formation: FORMATION.towers, count: 132, towers: 3, still: 2,
      wide: { eye: [2.4, 3.6, 12], target: [0, 0, 0], fov: 43, shift: [0.57, -0.02] },
      narrow: { eye: [2.4, 3.6, 12], target: [0, 0, 0], fov: 35, shift: [0, 0] }
    },
    tower: {
      formation: FORMATION.towers, count: 60, towers: 1, still: 2,
      wide: { eye: [2.4, 4.4, 9], target: [0, 0, 0], fov: 38, shift: [0.52, 0] },
      narrow: { eye: [2.4, 4.4, 9], target: [0, 0.6, 0], fov: 36, shift: [0, 0] }
    }
  };

  var VERTEX_SHADER = `#version 300 es
  precision highp float;
  precision highp int;
  layout(location = 0) in vec2 aCorner;
  layout(location = 1) in float aIndex;
  layout(location = 2) in vec4 aSeed;

  uniform mat4 uViewProjection;
  uniform vec2 uShift;
  uniform float uTime;
  uniform float uCount;
  uniform float uTowers;
  uniform int uFormation;
  uniform vec3 uPalette[5];
  uniform vec3 uEye;
  uniform vec3 uRay;
  uniform float uPointerForce;
  uniform float uIntro;
  uniform vec2 uClearAxis;
  uniform vec2 uClearRange;

  out vec2 vUv;
  out vec3 vNormal;
  out vec3 vWorld;
  out float vDistance;
  flat out vec3 vPaper;
  flat out vec4 vSeed;
  flat out float vDone;

  const float PI = 3.14159265;
  const float A4 = 1.414;

  struct Sheet {
    vec3 position;
    mat3 basis;      // columns: width, normal, height
    vec2 size;
    float bend;
    float done;      // 1 when the agent has processed the sheet
    float loose;     // how strongly the pointer can push it
    float paper;     // palette slot
  };

  vec4 axisAngle(vec3 axis, float angle) { return vec4(normalize(axis) * sin(angle * .5), cos(angle * .5)); }

  mat3 toMatrix(vec4 q) {
    vec3 d = q.xyz + q.xyz;
    vec3 xx = q.x * d; vec3 yy = q.y * d; vec3 zz = q.z * d; vec3 w = q.w * d;
    return mat3(
      1. - yy.y - zz.z, xx.y + w.z, xx.z - w.y,
      xx.y - w.z, 1. - xx.x - zz.z, yy.z + w.x,
      xx.z + w.y, yy.z - w.x, 1. - xx.x - yy.y);
  }

  mat3 yaw(float a) { return mat3(cos(a), 0., -sin(a), 0., 1., 0., sin(a), 0., cos(a)); }
  mat3 pitch(float a) { return mat3(1., 0., 0., 0., cos(a), sin(a), 0., -sin(a), cos(a)); }

  /* Loose paper falls through the agent's gate at y = 0 and leaves it sorted. */
  Sheet sortStream() {
    const float COLUMNS = 9.;
    const float GATE = .42;
    const float FALL = 6.6;
    const float SINK = 8.4;
    float column = mod(aIndex, COLUMNS);
    float row = floor(aIndex / COLUMNS);
    float phase = fract((row + fract(column * .618)) * COLUMNS / uCount + uTime * .02);
    float above = (GATE - phase) / GATE;
    float chaos = smoothstep(-.015, .42, above);

    vec2 cell = vec2(mod(column, 3.) - 1., floor(column / 3.) - 1.);
    vec3 sorted = vec3(cell.x * 1.42, 0., cell.y * 1.86);
    vec3 loose = vec3((aSeed.x - .42) * 10., 0., (aSeed.y - .58) * 8.);
    loose.x += sin(uTime * .5 + aSeed.z * 20.) * .7;
    loose.z += cos(uTime * .4 + aSeed.w * 20.) * .7;

    Sheet s;
    s.position = mix(sorted, loose, chaos);
    s.position.y = above > 0. ? above * FALL : -(phase - GATE) / (1. - GATE) * SINK;
    s.position.y += chaos * sin(uTime * .8 + aSeed.x * 30.) * .35;
    vec4 tumble = axisAngle(aSeed.xyz - vec3(.5, .45, .5), aSeed.w * 6.28 + uTime * (.35 + aSeed.y * .5));
    vec4 flat_ = vec4(0., 0., 0., 1.);
    if (tumble.w < 0.) tumble = -tumble;
    s.basis = toMatrix(normalize(mix(flat_, tumble, chaos)));
    s.size = vec2(1., A4) * .92 * smoothstep(0., .07, phase) * smoothstep(1., .97, phase);
    s.bend = chaos * (.3 + aSeed.z * .5);
    s.done = step(above, 0.);
    s.loose = mix(.12, 1., chaos);
    s.paper = mod(cell.x + 1. + (cell.y + 1.) * 2., 5.);
    return s;
  }

  /* Index cards on a turning wheel, advancing card by card. */
  Sheet rolodex() {
    float beat = uTime * .8;
    float turn = floor(beat) + smoothstep(.25, .8, fract(beat));
    float angle = (aIndex - turn) / uCount * 2. * PI;
    angle += .34 * sin(angle - .9);
    Sheet s;
    s.size = vec2(2.7, 1.62);
    s.position = vec3(0., cos(angle), sin(angle)) * (.62 + s.size.y * .5);
    s.basis = pitch(angle - PI * .5);
    s.bend = .03;
    s.done = step(.5, fract(aIndex * .5 + .25));
    s.loose = .1;
    s.paper = mod(floor(aIndex / 6.), 5.);
    return s;
  }

  vec3 track(float t) { return vec3(3.5 * sin(t), 1.55 * sin(2. * t), 1.5 * cos(t)); }

  /* One endless line of sheets that links both ends of the loop. */
  Sheet ribbon() {
    float t = aIndex / uCount * 2. * PI + uTime * .16;
    vec3 along = normalize(track(t + .01) - track(t - .01));
    vec3 across = normalize(cross(along, vec3(0., .35, 1.)));
    vec3 normal = cross(along, across);
    float twist = sin(t + uTime * .2) * .5;
    vec3 width = across * cos(twist) + normal * sin(twist);
    Sheet s;
    s.position = track(t);
    s.basis = mat3(width, cross(along, width), along) * pitch(-.3);
    s.size = vec2(1.12, .62);
    s.bend = .0;
    s.done = 0.;
    s.loose = .5;
    s.paper = mod(floor(aIndex / 4.), 5.);
    return s;
  }

  /* A supervised grid: a check runs across it, exceptions are lifted out. */
  Sheet wall() {
    const float COLUMNS = 20.;
    const float SPAN = 34.;
    vec2 cell = vec2(mod(aIndex, COLUMNS), floor(aIndex / COLUMNS));
    vec2 grid = vec2((cell.x - 9.5) * 1.02, (cell.y - 5.5) * 1.42);
    float sweep = (uTime * 1.9 - grid.x - grid.y * .25) / SPAN + .35;
    float progress = fract(sweep) * SPAN;
    float flip = smoothstep(0., 2.2, progress);
    float exception = step(.945, aSeed.w);
    float lifted = exception * smoothstep(1.5, 3.2, progress) * smoothstep(17., 14., progress);
    Sheet s;
    s.position = vec3(grid.x, sin(flip * PI) * .75 + lifted * 1.25, grid.y);
    s.position.y += sin(grid.x * .5 + uTime * .7) * cos(grid.y * .5 + uTime * .5) * .1;
    s.basis = yaw(lifted * .5) * pitch(PI * flip + lifted * .35);
    s.size = vec2(.9, .9 * A4);
    s.bend = 0.;
    s.done = (1. - exception) * step(.5, flip) * step(progress, SPAN * .8);
    s.loose = .22;
    s.paper = exception > .5 ? 2. : mod(floor(aSeed.x * 9.), 5.) == 1. ? 4. : 0.;
    return s;
  }

  /* Finished work, stacked as slowly turning towers. */
  Sheet towers() {
    float tower = mod(aIndex, uTowers);
    float level = floor(aIndex / uTowers);
    float levels = uCount / uTowers;
    float direction = mod(tower, 2.) * 2. - 1.;
    float breath = sin(uTime * .45 + level * .06 + tower * 2.);
    Sheet s;
    s.position = vec3((tower - (uTowers - 1.) * .5) * 2.5, (level / (levels - 1.) - .5) * (uTowers > 1. ? 5.4 : 7.4), 0.);
    s.position.y += (tower - (uTowers - 1.) * .5) * .35;
    s.basis = yaw(direction * (level * (.05 + breath * .018) + uTime * .16));
    s.size = vec2(1.15, 1.15 * A4) * (uTowers > 1. ? 1. : 1.5);
    s.bend = 0.;
    s.done = 1.;
    s.loose = .2;
    s.paper = uTowers > 1. ? (mod(level, 11.) > 9.5 ? 0. : tower + 1.) : mod(floor(level / 4.), 5.);
    return s;
  }

  /* The agent itself: four bars forming the frame every sheet passes. */
  Sheet gateBar() {
    float alongX = step(aIndex, 1.5);
    float side = mod(aIndex, 2.) * 2. - 1.;
    vec2 half_ = vec2(2.35, 3.05);
    Sheet s;
    s.position = alongX > .5 ? vec3(0., 0., side * half_.y) : vec3(side * half_.x, 0., 0.);
    s.basis = mat3(1.);
    s.size = alongX > .5 ? vec2(half_.x * 2. + .09, .09) : vec2(.09, half_.y * 2. + .09);
    s.bend = 0.; s.done = 0.; s.loose = 0.; s.paper = 0.;
    return s;
  }

  void main() {
    Sheet s;
    if (uFormation == 0) s = sortStream();
    else if (uFormation == 1) s = rolodex();
    else if (uFormation == 2) s = ribbon();
    else if (uFormation == 3) s = wall();
    else if (uFormation == 4) s = towers();
    else s = gateBar();

    /* The pointer works like a draught of air. */
    vec3 fromEye = s.position - uEye;
    vec3 away = fromEye - uRay * dot(fromEye, uRay);
    float push = exp(-dot(away, away) / 1.5) * uPointerForce * s.loose;
    s.position += normalize(away + vec3(0., .001, 0.)) * push * 1.5;
    s.basis = toMatrix(axisAngle(vec3(away.z, .2, -away.x) + .001, push * 1.2)) * s.basis;

    /* Arrival on page load. */
    float arrival = clamp(uIntro * 1.6 - aSeed.y * .6, 0., 1.);
    arrival = 1. - pow(1. - arrival, 3.);
    if (uFormation != 9) s.position += (aSeed.xyz - .5) * vec3(5., 9., 5.) * (1. - arrival);
    s.size *= arrival;

    /* Keep the copy next to the scene readable. */
    vec4 centre = uViewProjection * vec4(s.position, 1.);
    if (uFormation != 9) s.size *= smoothstep(uClearRange.x, uClearRange.y, dot(centre.xy / centre.w + uShift, uClearAxis));

    float curve = s.bend * (aCorner.x * aCorner.x * 1.2 + aCorner.x * aCorner.y);
    vec3 local = vec3(aCorner.x * s.size.x, curve, aCorner.y * s.size.y);
    vec3 localNormal = normalize(vec3(-s.bend * (2.4 * aCorner.x + aCorner.y), 1., -s.bend * aCorner.x));
    vec3 world = s.position + s.basis * local;

    vUv = aCorner + .5;
    vNormal = s.basis * localNormal;
    vWorld = world;
    vDistance = distance(world, uEye);
    vPaper = uPalette[int(s.paper + .5)];
    vSeed = aSeed;
    vDone = s.done;
    gl_Position = uViewProjection * vec4(world, 1.);
    gl_Position.xy += uShift * gl_Position.w;
  }`;

  var FRAGMENT_SHADER = `#version 300 es
  precision highp float;
  precision highp int;
  in vec2 vUv;
  in vec3 vNormal;
  in vec3 vWorld;
  in float vDistance;
  flat in vec3 vPaper;
  flat in vec4 vSeed;
  flat in float vDone;

  uniform vec3 uGround;
  uniform vec3 uInk;
  uniform vec3 uMark;
  uniform vec2 uFog;
  uniform int uFormation;
  out vec4 outColor;

  float hash(vec2 p) { return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }

  float box(vec2 p, vec2 from, vec2 to, vec2 blur) {
    vec2 inside = smoothstep(from - blur, from + blur, p) * (1. - smoothstep(to - blur, to + blur, p));
    return inside.x * inside.y;
  }

  float segment(vec2 p, vec2 a, vec2 b) {
    vec2 pa = p - a; vec2 ba = b - a;
    return length(pa - ba * clamp(dot(pa, ba) / dot(ba, ba), 0., 1.));
  }

  /* A generic office form: heading, ruled lines, tick boxes, signature field. */
  float form(vec2 p, vec2 blur) {
    float print = box(p, vec2(.1, .08), vec2(.34 + vSeed.x * .2, .125), blur);
    print = max(print, box(p, vec2(.74, .08), vec2(.9, .17), blur) * .55);
    float row = floor((p.y - .24) / .068);
    if (row >= 0. && row < 7.) {
      float top = .24 + row * .068;
      float reach = .5 + .4 * hash(vec2(row, vSeed.y));
      print = max(print, box(p, vec2(.2, top + .012), vec2(reach, top + .03), blur) * .75);
      print = max(print, box(p, vec2(.1, top), vec2(.145, top + .034), blur));
    }
    print = max(print, box(p, vec2(.1, .885), vec2(.46, .893), blur) * .8);
    return print;
  }

  void main() {
    if (uFormation == 9) { outColor = vec4(1.); return; }

    vec2 uv = gl_FrontFacing ? vUv : vec2(vUv.x, 1. - vUv.y);
    vec2 blur = max(fwidth(vUv) * .7, vec2(.0005));
    float detail = 1. - smoothstep(.012, .05, max(blur.x, blur.y));

    vec3 normal = normalize(vNormal) * (gl_FrontFacing ? 1. : -1.);
    float light = max(dot(normal, normalize(vec3(.35, 1., .55))), 0.);
    float lit = smoothstep(-.1, .8, light);
    /* Cool shadows: warm ones would push yellow and pink towards orange. */
    vec3 color = vPaper * mix(vec3(.80, .84, .97), vec3(1.), lit);

    color = mix(color, uInk, form(uv, blur) * .62 * detail);
    vec2 q = vec2(uv.x, uv.y * 1.414);
    float check = min(segment(q, vec2(.58, 1.12), vec2(.68, 1.22)), segment(q, vec2(.68, 1.22), vec2(.88, .96)));
    color = mix(color, uMark, (1. - smoothstep(.03 - blur.x, .03 + blur.x, check)) * vDone * mix(.6, 1., detail));

    /* Bright scan line where a sheet crosses the gate. */
    if (uFormation == 0) color = mix(color, vec3(1.), exp(-pow(vWorld.y / .07, 2.)));

    float fog = smoothstep(uFog.x, uFog.y, vDistance);
    if (uFormation == 0) fog = max(fog, smoothstep(-3.6, -8.2, vWorld.y) * .85);
    outColor = vec4(mix(color, uGround, fog), 1.);
  }`;

  function compile(gl, type, source) {
    var shader = gl.createShader(type);
    gl.shaderSource(shader, source);
    gl.compileShader(shader);
    if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) { throw new Error(gl.getShaderInfoLog(shader)); }
    return shader;
  }

  function createProgram(gl) {
    var program = gl.createProgram();
    gl.attachShader(program, compile(gl, gl.VERTEX_SHADER, VERTEX_SHADER));
    gl.attachShader(program, compile(gl, gl.FRAGMENT_SHADER, FRAGMENT_SHADER));
    gl.linkProgram(program);
    if (!gl.getProgramParameter(program, gl.LINK_STATUS)) { throw new Error(gl.getProgramInfoLog(program)); }
    return program;
  }

  function createSheetGeometry() {
    var corners = [];
    var indices = [];
    for (var z = 0; z <= GRID_Z; z++) {
      for (var x = 0; x <= GRID_X; x++) { corners.push(x / GRID_X - 0.5, z / GRID_Z - 0.5); }
    }
    for (var row = 0; row < GRID_Z; row++) {
      for (var column = 0; column < GRID_X; column++) {
        var a = row * (GRID_X + 1) + column;
        var b = a + GRID_X + 1;
        indices.push(a, b, a + 1, a + 1, b, b + 1);
      }
    }
    return { corners: new Float32Array(corners), indices: new Uint16Array(indices) };
  }

  function createInstances(count) {
    var random = M.createRandom(7);
    var data = new Float32Array(count * 5);
    for (var i = 0; i < count; i++) {
      data[i * 5] = i;
      for (var k = 1; k < 5; k++) { data[i * 5 + k] = random(); }
    }
    return data;
  }

  function PaperScene(canvas) {
    var gl = canvas.getContext('webgl2', { antialias: true, alpha: false, powerPreference: 'high-performance' });
    if (!gl) { throw new Error('WebGL2 is not available'); }
    this.canvas = canvas;
    this.gl = gl;
    this.config = SCENES[canvas.dataset.scene];
    this.placement = canvas.dataset.placement;
    this.time = this.config.still;
    this.intro = 1;
    this.pointer = { x: 0, y: 0, force: 0, targetX: 0, targetY: 0, targetForce: 0 };
    this.labels = Array.prototype.map.call(
      canvas.parentNode.querySelectorAll('[data-anchor]'),
      function (element) { return { element: element, point: this.config.anchors[element.dataset.anchor] }; }, this);
    this.program = createProgram(gl);
    this.uniforms = this.lookupUniforms();
    this.upload();
    this.readColors();
    this.resize();
  }

  PaperScene.prototype.lookupUniforms = function () {
    var gl = this.gl;
    var uniforms = {};
    for (var i = 0; i < gl.getProgramParameter(this.program, gl.ACTIVE_UNIFORMS); i++) {
      var name = gl.getActiveUniform(this.program, i).name.replace('[0]', '');
      uniforms[name] = gl.getUniformLocation(this.program, name);
    }
    return uniforms;
  };

  PaperScene.prototype.upload = function () {
    var gl = this.gl;
    var geometry = createSheetGeometry();
    this.indexCount = geometry.indices.length;

    gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
    gl.bufferData(gl.ARRAY_BUFFER, geometry.corners, gl.STATIC_DRAW);
    gl.enableVertexAttribArray(0);
    gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);

    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, gl.createBuffer());
    gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, geometry.indices, gl.STATIC_DRAW);

    gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
    gl.bufferData(gl.ARRAY_BUFFER, createInstances(this.config.count), gl.STATIC_DRAW);
    gl.enableVertexAttribArray(1);
    gl.vertexAttribPointer(1, 1, gl.FLOAT, false, 20, 0);
    gl.vertexAttribDivisor(1, 1);
    gl.enableVertexAttribArray(2);
    gl.vertexAttribPointer(2, 4, gl.FLOAT, false, 20, 4);
    gl.vertexAttribDivisor(2, 1);
  };

  /* Colours come from CSS custom properties, so the stylesheet stays in charge. */
  PaperScene.prototype.readColors = function () {
    var style = getComputedStyle(this.canvas);
    var read = function (name) { return M.hexToRgb(style.getPropertyValue(name)); };
    this.ground = read('--scene-ground');
    this.ink = read('--ink');
    this.mark = read('--blue');
    this.palette = new Float32Array([].concat(
      read('--sheet-0'), read('--sheet-1'), read('--sheet-2'), read('--sheet-3'), read('--sheet-4')));
  };

  PaperScene.prototype.resize = function () {
    var ratio = Math.min(window.devicePixelRatio || 1, MAX_PIXEL_RATIO);
    this.width = this.canvas.clientWidth;
    this.height = this.canvas.clientHeight;
    this.labels.forEach(function (label) { label.width = label.element.firstElementChild.offsetWidth; });
    this.canvas.width = Math.max(1, Math.round(this.width * ratio));
    this.canvas.height = Math.max(1, Math.round(this.height * ratio));
    this.view = (this.placement === 'panel' ? this.config.panel || this.config.narrow : null) || (window.innerWidth >= WIDE_LAYOUT ? this.config.wide : this.config.narrow);
  };

  PaperScene.prototype.pointTo = function (clipX, clipY, force) {
    this.pointer.targetX = clipX;
    this.pointer.targetY = clipY;
    this.pointer.targetForce = force;
  };

  PaperScene.prototype.advance = function (seconds) {
    var p = this.pointer;
    var ease = 1 - Math.exp(-seconds * 6);
    p.x = M.mix(p.x, p.targetX, ease);
    p.y = M.mix(p.y, p.targetY, ease);
    p.force = M.mix(p.force, p.targetForce, ease * 0.6);
    this.time += seconds;
    this.intro = Math.min(1, this.intro + seconds / 1.8);
  };

  PaperScene.prototype.draw = function () {
    if (!this.width || !this.height) { return; }
    var gl = this.gl;
    var u = this.uniforms;
    var view = this.view;
    var p = this.pointer;
    var clear = view.clear || KEEP_ALL;
    var aspect = this.width / this.height;
    var framedAspect = view.aspect || (view === this.config.wide ? WIDE_ASPECT : COMPACT_ASPECT);
    var fov = M.fitFov(view.fov, aspect, framedAspect);
    var eye = [view.eye[0] + p.x * 0.7, view.eye[1] + p.y * 0.4, view.eye[2]];
    var viewProjection = M.multiply(M.perspective(fov, aspect, 0.1, 60), M.lookAt(eye, view.target));
    var distance = Math.hypot(eye[0] - view.target[0], eye[1] - view.target[1], eye[2] - view.target[2]);

    gl.viewport(0, 0, this.canvas.width, this.canvas.height);
    gl.clearColor(this.ground[0], this.ground[1], this.ground[2], 1);
    gl.enable(gl.DEPTH_TEST);
    gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
    gl.useProgram(this.program);
    gl.uniformMatrix4fv(u.uViewProjection, false, viewProjection);
    gl.uniform2fv(u.uShift, view.shift);
    gl.uniform1f(u.uTime, this.time);
    gl.uniform1f(u.uCount, this.config.count);
    gl.uniform1f(u.uTowers, this.config.towers || 1);
    gl.uniform3fv(u.uPalette, this.palette);
    gl.uniform3fv(u.uGround, this.ground);
    gl.uniform3fv(u.uInk, this.ink);
    gl.uniform3fv(u.uMark, this.mark);
    gl.uniform2f(u.uFog, distance * 1.05, distance * 1.9);
    gl.uniform3fv(u.uEye, eye);
    gl.uniform3fv(u.uRay, M.rayDirection(eye, view.target, fov, aspect, [p.x - view.shift[0], p.y - view.shift[1]]));
    gl.uniform1f(u.uPointerForce, p.force);
    gl.uniform1f(u.uIntro, this.intro);
    gl.uniform2fv(u.uClearAxis, clear.axis);
    gl.uniform2f(u.uClearRange, clear.from, clear.to);

    gl.uniform1i(u.uFormation, this.config.formation);
    gl.drawElementsInstanced(gl.TRIANGLES, this.indexCount, gl.UNSIGNED_SHORT, 0, this.config.count);
    if (this.config.gate) {
      gl.uniform1i(u.uFormation, FORMATION.gate);
      gl.drawElementsInstanced(gl.TRIANGLES, this.indexCount, gl.UNSIGNED_SHORT, 0, GATE_BARS);
    }
    this.placeLabels(viewProjection);
  };

  PaperScene.prototype.placeLabels = function (viewProjection) {
    this.labels.forEach(function (label) {
      var at = M.projectToPixels(viewProjection, label.point, this.view.shift, this.width, this.height);
      var x = Math.min(at[0], this.width - label.width - LABEL_MARGIN);
      label.element.style.transform = 'translate(' + x.toFixed(1) + 'px,' + at[1].toFixed(1) + 'px)';
    }, this);
  };

  window.PaperScene = PaperScene;
})();
