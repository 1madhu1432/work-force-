/*
 * Page loader for the merged landing page.
 *
 * - Puts each section's desktop (>= 1024px) or mobile (< 1024px) layout into
 *   the page from its <template>. Only that layout exists in the DOM, so the
 *   other one loads no images and runs no code. Crossing 1024px swaps them.
 * - Starts a section's animations and timers the first time it scrolls into
 *   view, and fades the section in (off for reduced-motion users).
 * - Scales the fixed 1440px desktop designs down between 1024px and 1440px.
 */
(function () {
  'use strict';

  var root = document.documentElement;
  var desktopMQ = window.matchMedia('(min-width: 1024px)');
  var reducedMQ = window.matchMedia('(prefers-reduced-motion: reduce)');

  function setZoom() {
    root.style.setProperty('--dz', String(Math.min(1, root.clientWidth / 1440)));
  }
  setZoom();
  window.addEventListener('resize', setZoom);

  var bands = Array.prototype.map.call(document.querySelectorAll('.band[data-sec]'), function (el) {
    return { el: el, sec: el.getAttribute('data-sec'), mount: el.querySelector('.mount'), host: null, layout: null, seen: false };
  });

  function layoutFor(band) {
    if (band.el.querySelector('template[data-layout="both"]')) return 'both';
    return desktopMQ.matches ? 'desktop' : 'mobile';
  }

  function stamp(band) {
    var layout = layoutFor(band);
    if (band.host && band.layout === layout) return;
    if (band.host) { band.host.unmount(); band.host = null; }
    var def = window.DC.get(band.sec);
    var spec = def[layout] || def;
    var tpl = band.el.querySelector('template[data-layout="' + layout + '"]');
    var props = Object.assign({}, spec.props, { layout: layout === 'both' ? (desktopMQ.matches ? 'desktop' : 'mobile') : layout });
    band.host = window.DC.mount(band.mount, tpl, spec.Logic, props);
    band.layout = layout;
    if (band.seen) band.host.start();
  }

  function wake(band) {
    if (!band.host) stamp(band);
    if (band.seen) return;
    band.seen = true;
    band.el.classList.remove('asleep');
    if (band.host) band.host.start();
    if (band.el.classList.contains('fade')) {
      band.el.addEventListener('transitionend', function done(e) {
        if (e.target !== band.el || e.propertyName !== 'opacity') return;
        band.el.removeEventListener('transitionend', done);
        band.el.classList.remove('fade', 'in');
      });
      // next frame, so the starting opacity is painted before the transition
      requestAnimationFrame(function () { band.el.classList.add('in'); });
    }
  }

  var hasHash = location.hash.length > 1;
  bands.forEach(function (band, i) {
    band.el.classList.add('asleep');
    if (i > 0 && !reducedMQ.matches) band.el.classList.add('fade');
    if (i === 0 || hasHash) stamp(band);
  });

  if (!hasHash) {
    var nextStamp = 1;
    var stampMore = function () {
      if (nextStamp >= bands.length) return;
      stamp(bands[nextStamp++]);
      if (nextStamp < bands.length) requestAnimationFrame(stampMore);
    };
    requestAnimationFrame(stampMore);
    document.addEventListener('click', function (e) {
      if (e.target instanceof Element && e.target.closest('a[href^="#"]')) {
        bands.forEach(function (b) { if (!b.host) stamp(b); });
      }
    }, true);
  }

  var io = new IntersectionObserver(function (entries) {
    entries.forEach(function (entry) {
      if (!entry.isIntersecting) return;
      for (var i = 0; i < bands.length; i++) {
        if (bands[i].el === entry.target) { wake(bands[i]); io.unobserve(entry.target); }
      }
    });
  }, { rootMargin: '0px 0px -15% 0px' });
  bands.forEach(function (band) { io.observe(band.el); });

  var visIo = new IntersectionObserver(function (entries) {
    entries.forEach(function (entry) {
      for (var i = 0; i < bands.length; i++) {
        if (bands[i].el === entry.target) {
          var vis = entry.isIntersecting;
          bands[i].inView = vis;
          bands[i].el.classList.toggle('offscreen', !vis);
          if (bands[i].host) bands[i].host.visible(vis);
          break;
        }
      }
    });
  }, { rootMargin: '150px 0px' });
  bands.forEach(function (band) { band.inView = true; visIo.observe(band.el); });

  document.addEventListener('visibilitychange', function () {
    var active = !document.hidden;
    bands.forEach(function (band) {
      if (band.host) band.host.visible(active && band.inView);
    });
  });

  // Touch and hold on a section pauses its slides; lifting the finger resumes.
  // A hold (finger kept still for a while) is not treated as a tap, so it
  // doesn't also select a card. Taps, swipes and scrolling work as before.
  var HOLD_MS = 350;
  bands.forEach(function (band) {
    var t0 = 0, x0 = 0, y0 = 0, moved = false, down = false;
    function release() {
      if (!down) return;
      down = false;
      band.el.classList.remove('held');
      if (band.host) band.host.hold(false);
      // after the browser's tap-generated mouse events, undo any hover they set
      setTimeout(window.DC.releaseTouchHover, 500);
      if (!moved && Date.now() - t0 > HOLD_MS) {
        var swallow = function (ev) { ev.stopPropagation(); ev.preventDefault(); };
        band.el.addEventListener('click', swallow, { capture: true, once: true });
        setTimeout(function () { band.el.removeEventListener('click', swallow, true); }, 500);
      }
    }
    band.el.addEventListener('touchstart', function (e) {
      if (e.touches.length > 1) return;
      down = true; moved = false; t0 = Date.now();
      x0 = e.touches[0].clientX; y0 = e.touches[0].clientY;
      band.el.classList.add('held');
      if (band.host) band.host.hold(true);
    }, { passive: true });
    band.el.addEventListener('touchmove', function (e) {
      var t = e.touches[0];
      if (Math.abs(t.clientX - x0) > 10 || Math.abs(t.clientY - y0) > 10) moved = true;
    }, { passive: true });
    band.el.addEventListener('touchend', release, { passive: true });
    band.el.addEventListener('touchcancel', release, { passive: true });
  });

  desktopMQ.addEventListener('change', function () {
    setZoom();
    bands.forEach(stamp);
  });

  // The sections only exist once stamped, so re-apply a #hash from the URL. V3.2: jump straight there
  // (a smooth scroll can be cut short while the page is still loading in Safari), and once more after
  // load in case images above it changed the layout, unless the visitor has scrolled by then.
  if (location.hash.length > 1) {
    var target = document.getElementById(decodeURIComponent(location.hash.slice(1)));
    if (target) {
      var moved = false;
      var jump = function () {
        var behavior = root.style.scrollBehavior;
        root.style.scrollBehavior = 'auto';
        target.scrollIntoView();
        root.style.scrollBehavior = behavior;
      };
      ['wheel', 'touchmove', 'keydown', 'pointerdown'].forEach(function (t) {
        window.addEventListener(t, function () { moved = true; }, { once: true, passive: true });
      });
      jump();
      window.addEventListener('load', function () { if (!moved) jump(); });
    }
  }
})();
