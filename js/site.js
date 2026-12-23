/* Navigation, reveal on scroll and scene lifecycle. The site works without it. */
(function () {
  'use strict';

  var root = document.documentElement;
  var reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)');
  var MAX_FRAME_SECONDS = 0.05;

  function setupNavigation() {
    var toggle = document.querySelector('.nav-toggle');
    var header = document.querySelector('.site-header');
    if (!toggle || !header) { return; }

    function setOpen(open) {
      header.classList.toggle('nav-open', open);
      root.classList.toggle('nav-locked', open);
      document.querySelectorAll('main, .footer').forEach(function (element) { element.inert = open; });
      toggle.setAttribute('aria-expanded', String(open));
      toggle.setAttribute('aria-label', open ? 'Menü schließen' : 'Menü öffnen');
    }

    toggle.addEventListener('click', function () { setOpen(!header.classList.contains('nav-open')); });
    document.addEventListener('keydown', function (event) {
      if (event.key === 'Escape' && header.classList.contains('nav-open')) { setOpen(false); toggle.focus(); }
    });
    window.matchMedia('(min-width: 900px)').addEventListener('change', function () { setOpen(false); });

    var hero = document.querySelector('.hero');
    if (!hero) { return; }
    new IntersectionObserver(function (entries) {
      header.classList.toggle('is-stuck', !entries[0].isIntersecting);
    }, { rootMargin: '-72px 0px 0px 0px' }).observe(hero);
  }

  /* Illustrations only play while they are visible. */
  function setupIllustrations() {
    var observer = new IntersectionObserver(function (entries) {
      entries.forEach(function (entry) { entry.target.classList.toggle('is-playing', entry.isIntersecting); });
    }, { threshold: 0.2 });
    document.querySelectorAll('.illustration').forEach(function (element) { observer.observe(element); });
  }

  /* Creates scenes shortly before they scroll into view and runs only visible ones. */
  function SceneStage() {
    this.entries = [];
    this.paused = reducedMotion.matches;
    this.frame = 0;
    this.last = 0;
    this.tick = this.tick.bind(this);
  }

  SceneStage.prototype.start = function () {
    var stage = this;
    var canvases = document.querySelectorAll('canvas[data-scene]');
    if (!canvases.length || !window.PaperScene) { return; }

    var visibility = new IntersectionObserver(function (changes) {
      changes.forEach(function (change) { stage.setVisible(change.target, change.isIntersecting); });
    }, { rootMargin: '120px' });
    canvases.forEach(function (canvas) {
      var entry = { canvas: canvas, scene: null, visible: false, failed: false, restored: false };
      stage.entries.push(entry);
      stage.recoverFromContextLoss(entry);
      visibility.observe(canvas);
    });

    var resizing = new ResizeObserver(function (changes) {
      changes.forEach(function (change) {
        var entry = stage.find(change.target);
        if (entry.scene) { entry.scene.resize(); entry.scene.draw(); }
      });
    });
    canvases.forEach(function (canvas) { resizing.observe(canvas); });

    /* Label widths change once the web fonts are in. */
    document.fonts.ready.then(function () {
      stage.entries.forEach(function (entry) {
        if (entry.scene) { entry.scene.resize(); entry.scene.draw(); }
      });
    });

    window.addEventListener('pointermove', function (event) {
      if (event.pointerType !== 'touch') { stage.pointTo(event.clientX, event.clientY); }
    }, { passive: true });
    root.addEventListener('pointerleave', function () { stage.pointTo(-1, -1); });
    reducedMotion.addEventListener('change', function () { stage.setPaused(reducedMotion.matches); });
    this.addToggle();
  };

  SceneStage.prototype.find = function (canvas) {
    return this.entries.filter(function (entry) { return entry.canvas === canvas; })[0];
  };

  SceneStage.prototype.setVisible = function (canvas, visible) {
    var entry = this.find(canvas);
    entry.visible = visible;
    if (visible && !entry.scene && !entry.failed) { this.create(entry); }
    if (visible) { this.wake(); }
  };

  SceneStage.prototype.create = function (entry) {
    try {
      entry.scene = new window.PaperScene(entry.canvas);
    } catch (error) {
      entry.failed = true; /* The plain ground colour remains, copy is unaffected. */
      console.warn('Scene "' + entry.canvas.dataset.scene + '" is not available:', error.message);
      return;
    }
    if (!this.paused && !entry.restored) { entry.scene.intro = 0; }
    entry.scene.draw();
    entry.canvas.classList.add('is-ready');
    if (this.toggle) { this.toggle.hidden = false; }
    this.wake();
  };

  /* Mobile browsers drop WebGL contexts in background tabs and hand them back later. */
  SceneStage.prototype.recoverFromContextLoss = function (entry) {
    var stage = this;
    entry.canvas.addEventListener('webglcontextlost', function (event) {
      event.preventDefault();
      entry.scene = null;
      entry.canvas.classList.remove('is-ready');
    });
    entry.canvas.addEventListener('webglcontextrestored', function () {
      entry.restored = true;
      stage.create(entry);
    });
  };

  SceneStage.prototype.pointTo = function (x, y) {
    this.entries.forEach(function (entry) {
      if (!entry.scene || !entry.visible) { return; }
      var box = entry.canvas.getBoundingClientRect();
      var clipX = ((x - box.left) / box.width) * 2 - 1;
      var clipY = 1 - ((y - box.top) / box.height) * 2;
      var inside = Math.abs(clipX) <= 1 && Math.abs(clipY) <= 1;
      if (inside) { entry.scene.pointTo(clipX, clipY, 1); }
      else { entry.scene.pointTo(entry.scene.pointer.targetX, entry.scene.pointer.targetY, 0); }
    });
  };

  SceneStage.prototype.wake = function () {
    if (this.frame || this.paused) { return; }
    this.last = performance.now();
    this.frame = requestAnimationFrame(this.tick);
  };

  SceneStage.prototype.tick = function (now) {
    var seconds = Math.min((now - this.last) / 1000, MAX_FRAME_SECONDS);
    var active = this.entries.filter(function (entry) { return entry.visible && entry.scene; });
    this.last = now;
    active.forEach(function (entry) { entry.scene.advance(seconds); entry.scene.draw(); });
    this.frame = active.length && !this.paused ? requestAnimationFrame(this.tick) : 0;
  };

  SceneStage.prototype.setPaused = function (paused) {
    this.paused = paused;
    root.classList.toggle('motion-paused', paused);
    if (this.toggle) {
      this.toggle.setAttribute('aria-label', paused ? 'Animation abspielen' : 'Animation anhalten');
      this.toggle.classList.toggle('is-paused', paused);
    }
    if (!paused) { this.wake(); }
  };

  /* Moving content needs a way to stop it (WCAG 2.2.2). */
  SceneStage.prototype.addToggle = function () {
    var stage = this;
    var hero = document.querySelector('.hero');
    if (!hero) { return; }
    this.toggle = document.createElement('button');
    this.toggle.type = 'button';
    this.toggle.className = 'motion-toggle';
    this.toggle.hidden = true;
    this.toggle.addEventListener('click', function () { stage.setPaused(!stage.paused); });
    hero.appendChild(this.toggle);
    this.setPaused(this.paused);
  };

  setupNavigation();
  setupIllustrations();
  new SceneStage().start();
})();
