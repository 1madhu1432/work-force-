/* dc-lite.js */
/*
 * dc-lite — a small plain-JS renderer for the exported Claude Design sections.
 *
 * Each section's markup lives in a <template> in index.html, written with the
 * same {{ bindings }}, <sc-if> and <sc-for> blocks as the Claude Design files.
 * Each section's logic class (js/sections/*.js) is the original class from the
 * export. This file turns template + logic into DOM and keeps it up to date
 * when the logic calls setState(), the way the Claude Design runtime did.
 */
(function () {
  'use strict';

  var Fragment = { fragment: true };
  var SVG_NS = 'http://www.w3.org/2000/svg';

  // ---------------------------------------------------------------- vnodes

  // Same unitless list React uses when a style value is a plain number.
  var UNITLESS = {};
  ('animationIterationCount aspectRatio borderImageOutset borderImageSlice borderImageWidth ' +
    'boxFlex boxFlexGroup boxOrdinalGroup columnCount columns flex flexGrow flexPositive ' +
    'flexShrink flexNegative flexOrder gridArea gridRow gridRowEnd gridRowSpan gridRowStart ' +
    'gridColumn gridColumnEnd gridColumnSpan gridColumnStart fontWeight lineClamp lineHeight ' +
    'opacity order orphans scale tabSize widows zIndex zoom fillOpacity floodOpacity stopOpacity ' +
    'strokeDasharray strokeDashoffset strokeMiterlimit strokeOpacity strokeWidth')
    .split(' ').forEach(function (k) { UNITLESS[k] = true; });

  // SVG props React writes in kebab case.
  var SVG_ATTR = {
    strokeOpacity: 'stroke-opacity', strokeWidth: 'stroke-width', strokeDasharray: 'stroke-dasharray',
    strokeDashoffset: 'stroke-dashoffset', strokeLinecap: 'stroke-linecap', strokeLinejoin: 'stroke-linejoin',
    strokeMiterlimit: 'stroke-miterlimit', fillOpacity: 'fill-opacity', fillRule: 'fill-rule',
    clipRule: 'clip-rule', clipPath: 'clip-path', stopColor: 'stop-color', stopOpacity: 'stop-opacity',
    vectorEffect: 'vector-effect', textAnchor: 'text-anchor', dominantBaseline: 'dominant-baseline'
  };

  function hyphenate(name) {
    return name.replace(/[A-Z]/g, function (c) { return '-' + c.toLowerCase(); }).replace(/^ms-/, '-ms-');
  }

  function styleFromObject(o) {
    var out = {};
    for (var k in o) {
      var v = o[k];
      if (v == null || v === '' || typeof v === 'boolean') continue;
      var prop = k.indexOf('--') === 0 ? k : hyphenate(k);
      out[prop] = (typeof v === 'number' && v !== 0 && !UNITLESS[k]) ? v + 'px' : String(v).trim();
    }
    return out;
  }

  // Mirrors the Claude Design runtime: split on ';', then on the first ':'.
  function styleFromString(s) {
    var out = {};
    var decls = String(s).split(';');
    for (var i = 0; i < decls.length; i++) {
      var d = decls[i], c = d.indexOf(':');
      if (c < 0) continue;
      var p = d.slice(0, c).trim();
      var v = d.slice(c + 1).trim();
      if (!p || !v) continue;
      out[p.indexOf('--') === 0 ? p : p.toLowerCase()] = v;
    }
    return out;
  }

  function emptyProps() {
    return { attrs: {}, style: null, on: {}, ref: null, value: undefined, defaultValue: undefined };
  }

  // React.createElement stand-in used by the section logic classes.
  function h(type, props) {
    var children = Array.prototype.slice.call(arguments, 2);
    props = props || {};
    if (type === Fragment) {
      return { type: Fragment, key: props.key != null ? String(props.key) : null, children: children };
    }
    var n = emptyProps();
    for (var k in props) {
      var v = props[k];
      if (k === 'key' || k === 'children') continue;
      if (k === 'style') { n.style = typeof v === 'string' ? styleFromString(v) : styleFromObject(v || {}); continue; }
      if (k === 'ref') { n.ref = v; continue; }
      if (k === 'value') { n.value = v; continue; }
      if (k === 'defaultValue') { n.defaultValue = v; continue; }
      if (/^on[A-Z]/.test(k)) { if (v) n.on[k.slice(2).toLowerCase()] = v; continue; }
      if (k === 'className') { n.attrs['class'] = v; continue; }
      if (k === 'htmlFor') { n.attrs['for'] = v; continue; }
      n.attrs[SVG_ATTR[k] || k] = v;
    }
    if (!children.length && props.children !== undefined) children = [props.children];
    return { type: type, key: props.key != null ? String(props.key) : null, props: n, children: children };
  }

  function isVNode(v) { return !!v && typeof v === 'object' && 'type' in v && 'children' in v; }

  // ------------------------------------------------------------ expressions
  // Same expression rules as the Claude Design runtime: paths, literals,
  // !, and (in)equality.

  var IDENT_RE = /^[A-Za-z_$][A-Za-z0-9_$]*/;
  var NUMBER_RE = /^-?\d+(\.\d+)?$/;

  function resolve(vals, src) {
    var expr = String(src).trim();
    if (!expr) return undefined;
    if (expr[0] === '(' && expr[expr.length - 1] === ')' && parensWrapWhole(expr)) return resolve(vals, expr.slice(1, -1));
    var eq = findTopLevelEquality(expr);
    if (eq) {
      var lv = resolve(vals, expr.slice(0, eq.index));
      var rv = resolve(vals, expr.slice(eq.index + eq.op.length));
      switch (eq.op) {
        case '===': return lv === rv;
        case '!==': return lv !== rv;
        case '==': return lv == rv; // eslint-disable-line eqeqeq
        default: return lv != rv; // eslint-disable-line eqeqeq
      }
    }
    if (expr[0] === '!') return !resolve(vals, expr.slice(1));
    if (expr === 'true') return true;
    if (expr === 'false') return false;
    if (expr === 'null') return null;
    if (expr === 'undefined') return undefined;
    if (NUMBER_RE.test(expr)) return Number(expr);
    if (expr.length >= 2 && (expr[0] === '"' || expr[0] === "'") && expr[expr.length - 1] === expr[0]) return expr.slice(1, -1);
    return resolvePath(vals, expr);
  }

  function parensWrapWhole(expr) {
    var depth = 0;
    for (var i = 0; i < expr.length - 1; i++) {
      if (expr[i] === '(') depth++;
      else if (expr[i] === ')') { depth--; if (depth === 0) return false; }
    }
    return true;
  }

  function findTopLevelEquality(expr) {
    var depth = 0;
    for (var i = 0; i < expr.length; i++) {
      var c = expr[i];
      if (c === '[' || c === '(') depth++;
      else if (c === ']' || c === ')') depth--;
      else if (depth === 0 && (c === '=' || c === '!') && expr[i + 1] === '=') {
        if (i > 0 && (expr[i - 1] === '=' || expr[i - 1] === '!')) continue;
        if (!expr.slice(0, i).trim()) continue;
        return { index: i, op: expr[i + 2] === '=' ? c + '==' : c + '=' };
      }
    }
    return null;
  }

  function resolvePath(vals, expr) {
    var head = expr.match(IDENT_RE);
    if (!head) return undefined;
    var cur = vals == null ? undefined : vals[head[0]];
    var i = head[0].length;
    while (i < expr.length) {
      if (expr[i] === '.') {
        var m = expr.slice(i + 1).match(IDENT_RE) || expr.slice(i + 1).match(/^\d+/);
        if (!m) return undefined;
        cur = cur == null ? undefined : cur[m[0]];
        i += 1 + m[0].length;
      } else if (expr[i] === '[') {
        var depth = 1, j = i + 1;
        while (j < expr.length && depth > 0) {
          if (expr[j] === '[') depth++;
          else if (expr[j] === ']') { depth--; if (depth === 0) break; }
          j++;
        }
        if (depth !== 0) return undefined;
        var key = resolve(vals, expr.slice(i + 1, j));
        cur = cur == null ? undefined : cur[key];
        i = j + 1;
      } else {
        return undefined;
      }
    }
    return cur;
  }

  function compileAttr(raw) {
    var whole = raw.match(/^\s*\{\{([\s\S]+?)\}\}\s*$/);
    if (whole) return function (vals) { return resolve(vals, whole[1]); };
    if (raw.indexOf('{{') >= 0) {
      var parts = raw.split(/\{\{([\s\S]+?)\}\}/g);
      return function (vals) {
        var s = '';
        for (var i = 0; i < parts.length; i++) {
          if (i & 1) { var v = resolve(vals, parts[i]); s += v == null ? '' : v; } else s += parts[i];
        }
        return s;
      };
    }
    return function () { return raw; };
  }

  // -------------------------------------------------------------- templates

  function frag(key, children) { return { type: Fragment, key: key, children: children }; }

  function compileChildren(parent) {
    var out = [];
    var nodes = parent.childNodes;
    for (var i = 0; i < nodes.length; i++) {
      var b = compileNode(nodes[i]);
      if (b) out.push(b);
    }
    return out;
  }

  function runKids(kids, vals) {
    var out = new Array(kids.length);
    for (var j = 0; j < kids.length; j++) out[j] = kids[j](vals, j);
    return out;
  }

  function eventName(attr, tag) {
    var n = attr.slice(2);
    if (n === 'change') return tag === 'select' ? 'change' : 'input'; // React onChange semantics
    return n;
  }

  function compileNode(node) {
    if (node.nodeType === 3) {
      var txt = node.nodeValue;
      if (txt.indexOf('{{') < 0) {
        // The Claude Design runtime drops whitespace-only text that has no space in it.
        if (!txt.trim() && txt.indexOf(' ') < 0) return null;
        return function () { return txt; };
      }
      var parts = txt.split(/\{\{([\s\S]+?)\}\}/g);
      return function (vals, key) {
        var out = [];
        for (var i = 0; i < parts.length; i++) {
          if (!(i & 1)) { if (parts[i]) out.push(parts[i]); else out.push(null); continue; }
          var v = resolve(vals, parts[i]);
          if (v === undefined || v === null || typeof v === 'boolean') { out.push(null); continue; }
          if (isVNode(v) || Array.isArray(v)) { out.push(frag(String(i), [v])); continue; }
          out.push({ type: 'span', key: String(i), props: emptyProps(), children: [String(v)] });
        }
        return frag(String(key), out);
      };
    }
    if (node.nodeType !== 1) return null;

    var tag = node.localName;

    if (tag === 'sc-for') {
      var listGet = compileAttr(node.getAttribute('list') || '');
      var asName = node.getAttribute('as') || 'item';
      var forKids = compileChildren(node);
      return function (vals, key) {
        var list = listGet(vals);
        if (!Array.isArray(list)) list = [];
        var items = new Array(list.length);
        for (var i = 0; i < list.length; i++) {
          var sub = Object.assign({}, vals);
          sub[asName] = list[i];
          sub.$index = i;
          items[i] = frag(String(i), runKids(forKids, sub));
        }
        return frag(String(key), items);
      };
    }

    if (tag === 'sc-if') {
      var valGet = compileAttr(node.getAttribute('value') || '');
      var ifKids = compileChildren(node);
      return function (vals, key) {
        return valGet(vals) ? frag(String(key), runKids(ifKids, vals)) : null;
      };
    }

    var ns = node.namespaceURI === SVG_NS ? SVG_NS : null;
    var statics = {}, dyn = [], events = [];
    var styleGet = null, staticStyle = null, refGet = null, valueGet = null, defaultValue;
    var attrs = node.attributes;
    for (var a = 0; a < attrs.length; a++) {
      var name = attrs[a].name, value = attrs[a].value;
      var bound = value.indexOf('{{') >= 0;
      if (name.indexOf('hint-') === 0) continue;
      if (name === 'ref') { refGet = compileAttr(value); continue; }
      if (name === 'style') { if (bound) styleGet = compileAttr(value); else staticStyle = styleFromString(value); continue; }
      if (name === 'defaultvalue') { defaultValue = value; continue; }
      if (name === 'value' && bound) { valueGet = compileAttr(value); continue; }
      if (bound && name.indexOf('on') === 0) { events.push([eventName(name, tag), compileAttr(value)]); continue; }
      if (bound) dyn.push([name, compileAttr(value)]); else statics[name] = value;
    }
    var elKids = compileChildren(node);

    return function (vals, key) {
      var p = emptyProps();
      for (var s in statics) p.attrs[s] = statics[s];
      for (var d = 0; d < dyn.length; d++) {
        var v = dyn[d][1](vals);
        if (v !== undefined) p.attrs[dyn[d][0]] = v;
      }
      if (styleGet) { var sv = styleGet(vals); p.style = typeof sv === 'string' ? styleFromString(sv) : styleFromObject(sv || {}); }
      else p.style = staticStyle;
      for (var e = 0; e < events.length; e++) {
        var fn = events[e][1](vals);
        if (fn) p.on[events[e][0]] = fn;
      }
      if (refGet) p.ref = refGet(vals);
      if (valueGet) { var val = valueGet(vals); p.value = val === undefined ? '' : val; }
      p.defaultValue = defaultValue;
      return { type: tag, ns: ns, key: String(key), props: p, children: runKids(elKids, vals) };
    };
  }

  var compiled = new WeakMap();
  function compileTemplate(tpl) {
    var c = compiled.get(tpl);
    if (!c) { c = compileChildren(tpl.content); compiled.set(tpl, c); }
    return c;
  }

  // ----------------------------------------------------------- reconciling

  var EMPTY = emptyProps();

  // Flatten fragments/arrays into one keyed list. A child's key is its path,
  // so items keep their identity the way React matches them by position/key.
  function flatten(children, prefix, out) {
    for (var i = 0; i < children.length; i++) {
      var c = children[i];
      if (c == null || typeof c === 'boolean') continue;
      if (Array.isArray(c)) { flatten(c, prefix + i + '[', out); continue; }
      if (typeof c === 'string' || typeof c === 'number') { out.push({ key: prefix + i + '#', text: String(c) }); continue; }
      if (c.type === Fragment) { flatten(c.children, prefix + (c.key != null ? 'k' + c.key : i) + '/', out); continue; }
      out.push({ key: prefix + (c.key != null ? 'k' + c.key : i) + ':' + c.type, v: c });
    }
    return out;
  }

  function setRef(ref, el) {
    if (!ref) return;
    if (typeof ref === 'function') ref(el);
    else if (typeof ref === 'object') ref.current = el;
  }

  function setAttr(el, k, v) {
    var stringy = /^(aria|data)-/.test(k);
    if (v == null || (v === false && !stringy)) el.removeAttribute(k);
    else el.setAttribute(k, v === true && !stringy ? '' : String(v));
  }

  // Touch screens fire a "mouseenter" after a tap but never the matching
  // "mouseleave", so hover-to-pause would stay paused for good. Remember those
  // elements and release them shortly after the finger lifts (js/site.js).
  var lastTouch = 0;
  var touchHovered = [];
  ['touchstart', 'touchend'].forEach(function (t) {
    document.addEventListener(t, function () { lastTouch = Date.now(); }, { capture: true, passive: true });
  });
  function releaseTouchHover() {
    var els = touchHovered;
    touchHovered = [];
    for (var i = els.length - 1; i >= 0; i--) {
      var f = els[i].__on && els[i].__on.mouseleave;
      if (f) f({ type: 'mouseleave', target: els[i], currentTarget: els[i] });
    }
  }

  function listen(el, name) {
    var opts = /^touch/.test(name) ? { passive: true } : false;
    el.addEventListener(name, function (ev) {
      var f = el.__on && el.__on[name];
      if (name === 'mouseenter' && Date.now() - lastTouch < 1000) {
        // the element and any ancestor that un-hovers on mouseleave
        for (var n = el; n && n.nodeType === 1; n = n.parentNode) {
          if (n.__on && n.__on.mouseleave && touchHovered.indexOf(n) < 0) touchHovered.push(n);
        }
      }
      if (f) f(ev);
    }, opts);
  }

  function applyProps(el, o, n) {
    var k;
    for (k in n.attrs) if (o.attrs[k] !== n.attrs[k]) setAttr(el, k, n.attrs[k]);
    for (k in o.attrs) if (!(k in n.attrs)) el.removeAttribute(k);

    var os = o.style || {}, nsy = n.style || {};
    if (os !== nsy) {
      for (k in nsy) if (os[k] !== nsy[k]) el.style.setProperty(k, nsy[k]);
      for (k in os) if (!(k in nsy)) el.style.removeProperty(k);
    }

    if (!el.__on) el.__on = {};
    for (k in n.on) {
      if (!(k in el.__on)) listen(el, k);
      el.__on[k] = n.on[k];
    }
    for (k in el.__on) if (!(k in n.on)) el.__on[k] = null;
  }

  function create(item, parentNs, refs) {
    if (item.text != null) return document.createTextNode(item.text);
    var v = item.v;
    var ns = v.ns || (v.type === 'svg' || (parentNs === SVG_NS && v.type !== 'foreignObject') ? SVG_NS : null);
    var el = ns ? document.createElementNS(SVG_NS, v.type) : document.createElement(v.type);
    applyProps(el, EMPTY, v.props);
    el.__kids = reconcile(el, [], v.children, ns, refs);
    if (v.props.value !== undefined) el.value = v.props.value;
    else if (v.props.defaultValue !== undefined) el.value = v.props.defaultValue;
    if (v.props.ref) refs.push([v.props.ref, el]);
    el.__v = v;
    return el;
  }

  function patch(el, nv, ns, refs) {
    var ov = el.__v;
    if (ov === nv) return;
    applyProps(el, ov.props, nv.props);
    el.__kids = reconcile(el, el.__kids, nv.children, ns, refs);
    if (nv.props.value !== undefined && el.value !== String(nv.props.value)) el.value = nv.props.value;
    if (ov.props.ref !== nv.props.ref) { setRef(ov.props.ref, null); if (nv.props.ref) refs.push([nv.props.ref, el]); }
    el.__v = nv;
  }

  function release(node) {
    if (node.__kids) for (var i = 0; i < node.__kids.length; i++) release(node.__kids[i].dom);
    if (node.__v && node.__v.props.ref) setRef(node.__v.props.ref, null);
  }

  function reconcile(parent, oldKids, children, ns, refs) {
    var items = flatten(children, '', []);
    var old = new Map();
    for (var i = 0; i < oldKids.length; i++) old.set(oldKids[i].key, oldKids[i]);
    var next = new Array(items.length);
    for (var j = 0; j < items.length; j++) {
      var it = items[j], o = old.get(it.key);
      if (o) {
        old.delete(it.key);
        if (it.text != null) { if (o.dom.nodeValue !== it.text) o.dom.nodeValue = it.text; }
        else patch(o.dom, it.v, o.dom.namespaceURI === SVG_NS ? SVG_NS : null, refs);
        next[j] = { key: it.key, dom: o.dom };
      } else {
        next[j] = { key: it.key, dom: create(it, ns, refs) };
      }
    }
    old.forEach(function (o) { release(o.dom); if (o.dom.parentNode === parent) parent.removeChild(o.dom); });
    for (var k = 0; k < next.length; k++) {
      var want = next[k].dom, at = parent.childNodes[k];
      if (at !== want) parent.insertBefore(want, at || null);
    }
    return next;
  }

  // ------------------------------------------------------------ components

  function DCLogic(props) {
    this.props = props || {};
    this.state = {};
    this.__host = null;
  }
  DCLogic.prototype.setState = function (update, cb) { if (this.__host) this.__host.set(update, cb); };
  DCLogic.prototype.forceUpdate = function () { if (this.__host) this.__host.schedule(); };
  DCLogic.prototype.componentDidMount = function () {};
  DCLogic.prototype.componentDidUpdate = function () {};
  DCLogic.prototype.componentWillUnmount = function () {};
  DCLogic.prototype.renderVals = function () { return {}; };

  function safe(fn, self, args) {
    try { return fn.apply(self, args || []); } catch (e) { console.error(e); }
  }

  // One mounted section layout: template + logic instance + DOM.
  function Host(container, tpl, Logic, props) {
    this.container = container;
    this.builders = compileTemplate(tpl);
    this.props = props;
    this.kids = [];
    this.callbacks = [];
    this.pending = false;
    this.started = false;
    this.dead = false;
    this.logic = new Logic(props);
    this.logic.__host = this;
    this.render();
    // Runs at stamp time; componentDidMount waits until the section is in view.
    if (this.logic.componentDidStamp) safe(this.logic.componentDidStamp, this.logic);
  }

  Host.prototype.render = function () {
    var vals = Object.assign({}, this.props, this.logic.renderVals() || {});
    var vnodes = new Array(this.builders.length);
    for (var i = 0; i < this.builders.length; i++) vnodes[i] = this.builders[i](vals, i);
    var refs = [];
    this.kids = reconcile(this.container, this.kids, vnodes, null, refs);
    for (var r = 0; r < refs.length; r++) setRef(refs[r][0], refs[r][1]);
  };

  // Like the Claude Design runtime, state is merged right away; the DOM
  // update follows in a microtask so several setState calls batch together.
  Host.prototype.set = function (update, cb) {
    var prev = this.logic.state;
    var patchObj = typeof update === 'function' ? update(prev) : update;
    this.logic.state = Object.assign({}, prev, patchObj);
    if (cb) this.callbacks.push(cb);
    this.schedule();
  };

  Host.prototype.schedule = function () {
    if (this.pending || this.dead) return;
    this.pending = true;
    var self = this;
    queueMicrotask(function () { self.flush(); });
  };

  Host.prototype.flush = function () {
    this.pending = false;
    if (this.dead) return;
    this.render();
    if (this.started) safe(this.logic.componentDidUpdate, this.logic, [this.props]);
    var cbs = this.callbacks;
    this.callbacks = [];
    for (var i = 0; i < cbs.length; i++) safe(cbs[i], this.logic);
  };

  Host.prototype.start = function () {
    if (this.started || this.dead) return;
    this.started = true;
    safe(this.logic.componentDidMount, this.logic);
  };

  // Touch-and-hold pause (see js/site.js). CSS-driven progress bars are paused
  // by the band's .held class; logic with its own timers implements onHold().
  Host.prototype.hold = function (on) {
    if (this.started && !this.dead && this.logic.onHold) safe(this.logic.onHold, this.logic, [on]);
  };

  // Pause/resume JS timers when a band leaves or enters the viewport (see js/site.js).
  Host.prototype.visible = function (on) {
    if (this.started && !this.dead && this.logic.onVisible) safe(this.logic.onVisible, this.logic, [on]);
  };

  Host.prototype.unmount = function () {
    if (this.dead) return;
    this.dead = true;
    safe(this.logic.componentWillUnmount, this.logic);
    for (var i = 0; i < this.kids.length; i++) {
      release(this.kids[i].dom);
      if (this.kids[i].dom.parentNode === this.container) this.container.removeChild(this.kids[i].dom);
    }
    this.kids = [];
  };

  // --------------------------------------------------------------- exports

  var React = {
    createElement: h,
    Fragment: Fragment,
    createRef: function () { return { current: null }; },
    isValidElement: isVNode
  };

  var sections = {};

  window.DC = {
    React: React,
    DCLogic: DCLogic,
    // def: { props, logic } or { desktop: { props, logic }, mobile: { props, logic } }
    section: function (name, def) {
      ['desktop', 'mobile'].forEach(function (k) {
        if (def[k]) def[k].Logic = def[k].logic(DCLogic, React);
      });
      if (def.logic) def.Logic = def.logic(DCLogic, React);
      sections[name] = def;
    },
    get: function (name) { return sections[name]; },
    mount: function (container, tpl, Logic, props) { return new Host(container, tpl, Logic, props); },
    releaseTouchHover: releaseTouchHover
  };
})();;
/* sections/s01.js */
/*
 * Section 01: Hero
 * Source: P01/HydroSense Hero.dc.html
 * The logic class is the export's own; lines marked "merge:" were added or changed for the merged page.
 */
DC.section('s01', {
  props: {"headlineAccent":"Heat gradient","liveData":true,"heatGlow":true},
  logic: function (DCLogic, React) {
    class Component extends DCLogic {
      state = { score: 41, secs: 12, menu: false }; // merge: menu
      visible = true;
      componentDidMount() {
        this.boot();
        // merge: Escape closes the mobile menu
        this.onKey = e => { if (e.key === 'Escape' && this.state.menu) this.setState({ menu: false }); };
        document.addEventListener('keydown', this.onKey);
      }
      componentDidUpdate(prev) { if ((prev.liveData ?? true) !== (this.props.liveData ?? true)) { this.stop(); this.boot(); } }
      componentWillUnmount() { this.stop(); document.removeEventListener('keydown', this.onKey); } // merge: keydown
      onVisible(vis) {
        this.visible = vis;
        if (!(this.props.liveData ?? true)) return;
        if (vis) this.startClock();
        else { clearInterval(this.iv); this.iv = null; }
      }
      startClock() {
        if (this.iv || !this.visible) return;
        this.iv = setInterval(() => {
          if (this.visible && !document.hidden) this.setState(s => ({ secs: (s.secs + 1) % 60 }));
        }, 1000);
      }
      boot() {
        if (!(this.props.liveData ?? true)) { this.setState({ score: 41 }); return; }
        this.setState({ score: 41 });
        if (typeof document !== 'undefined' && document.visibilityState === 'visible') {
          this.setState({ score: 63 });
          this.t = setTimeout(() => {
            const t0 = Date.now(), dur = 1700;
            this.tw = setInterval(() => {
              const p = Math.min(1, (Date.now() - t0) / dur), e = 1 - Math.pow(1 - p, 3);
              this.setState({ score: Math.round(63 - 22 * e) });
              if (p >= 1) { clearInterval(this.tw); this.tw = null; }
            }, 40);
          }, 800);
        }
        this.startClock();
      }
      stop() { clearTimeout(this.t); clearInterval(this.iv); clearInterval(this.tw); this.iv = null; this.tw = null; }
      renderVals() {
        const live = this.props.liveData ?? true;
        const glowOn = this.props.heatGlow ?? true;
        const accent = this.props.headlineAccent ?? 'Heat gradient';
        const { score, secs } = this.state;
        const h = React.createElement;
        if (!this._cached || this._cachedLive !== live || this._cachedGlow !== glowOn) {
          this._cachedLive = live;
          this._cachedGlow = glowOn;
          const glow = (st) => glowOn ? h('div', { 'aria-hidden': true, style: Object.assign({ position: 'absolute', borderRadius: '50%', pointerEvents: 'none', background: 'radial-gradient(closest-side, rgba(242,107,45,.38), rgba(242,107,45,.11) 58%, rgba(242,107,45,0))', animation: live ? 's01-hsBreathe 6s ease-in-out infinite' : 'none' }, st) }) : null;
          this._cached = {
            pulse: h('span', { style: { width: 7, height: 7, borderRadius: '50%', background: '#2ec5e8', display: 'inline-block', flex: 'none', animation: live ? 's01-hsPulse 1.8s ease-out infinite' : 'none' } }),
            glowDesktop: glow({ width: 620, height: 520, right: -120, top: -70 }),
            glowMobile: glow({ width: 420, height: 380, left: -40, bottom: -80 }),
          };
        }
        return {
          score,
          delta: 63 - score,
          scorePct: score + '%',
          clock: '06:45:' + String(secs).padStart(2, '0'),
          pulse: this._cached.pulse,
          glowDesktop: this._cached.glowDesktop,
          glowMobile: this._cached.glowMobile,
          // merge: mobile menu, opened by the menu button in the mobile header
          menuDisp: this.state.menu ? 'block' : 'none',
          menuExpanded: this.state.menu ? 'true' : 'false',
          toggleMenu: e => { e.preventDefault(); this.setState(s => ({ menu: !s.menu })); },
          closeMenu: () => this.setState({ menu: false }),
          isGradient: accent === 'Heat gradient',
          isSerif: accent === 'Cyan serif',
          isBlock: accent === 'Highlight block',
        };
      }
    }
    return Component;
  }
});;
/* sections/s02.js */
/*
 * Section 02: The problem (field gallery)
 * Source: P02_Section redesign directions/Field Gallery.dc.html
 * The logic class is the export's own; lines marked "merge:" were added or changed for the merged page.
 */
DC.section('s02', {
  props: {"platform":"auto","autoplay":true,"interval":2.5},
  logic: function (DCLogic, React) {
    class Component extends DCLogic {
      state = { b: 0, w: 1248 };
      bars = [];
      barRefs = [0, 1, 2, 3].map(i => el => { this.bars[i] = el; });
      rootRef = el => { this.root = el; };
      trackMove = e => { this.lp = [e.clientX, e.clientY]; };
      // merge: measuring runs as soon as the section is in the page, so its
      // layout is right before it scrolls into view; autoplay still starts in
      // componentDidMount, when the section first comes into view.
      componentDidStamp() {
        if (this.root) {
          const w = this.root.getBoundingClientRect().width;
          if (w) this.setState({ w });
          if (window.ResizeObserver) {
            this.ro = new ResizeObserver(es => {
              const w = es[0].contentRect.width;
              if (w && Math.abs(w - this.state.w) > 1) this.setState({ w });
            });
            this.ro.observe(this.root);
          }
        }
      }
      componentDidMount() {
        this.reduced = !!(window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches);
        this.go(0);
      }
      componentDidUpdate(p) {
        if (p.autoplay !== this.props.autoplay || p.interval !== this.props.interval) this.go(this.state.b);
      }
      // merge: touch-and-hold pause (see js/site.js): freeze the progress bar and
      // the auto-advance timer; on release, finish the remaining time.
      onHold(on) {
        const el = this.bars[this.state.b];
        const a = el && el.getAnimations ? el.getAnimations()[0] : null;
        if (on) {
          this.held = true;
          clearTimeout(this.t);
          if (a) a.pause();
          return;
        }
        this.held = false;
        if (a) a.play();
        if (this.auto() && !this.hovering && a) {
          const i = this.state.b;
          const left = Math.max(0, (a.effect.getComputedTiming().duration || 0) - (a.currentTime || 0));
          this.t = setTimeout(() => this.go((i + 1) % 4), left);
        }
      }
      componentWillUnmount() {
        clearTimeout(this.t);
        if (this.ro) this.ro.disconnect();
      }
      platform() {
        const p = this.props.platform || 'auto';
        if (p !== 'auto') return p;
        const ua = (typeof navigator !== 'undefined' && navigator.userAgent) || '';
        if (/iPhone|iPad|iPod/.test(ua) || (/Macintosh/.test(ua) && navigator.maxTouchPoints > 1)) return 'ios';
        if (/Android/.test(ua)) return 'android';
        return 'web';
      }
      auto() { return (this.props.autoplay ?? true) && !this.reduced; }
      ms() { const s = Number(this.props.interval ?? 2.5) || 2.5; return Math.max(0.6, s) * 1000; }
      go(i) {
        clearTimeout(this.t);
        const run = this.auto() && !this.hovering, ms = this.ms();
        this.setState({ b: i }, () => this.playBar(i, run ? ms : 300));
        if (run) this.t = setTimeout(() => this.go((i + 1) % 4), ms);
      }
      playBar(i, d) {
        this.bars.forEach(el => { if (el && el.getAnimations) el.getAnimations().forEach(a => a.cancel()); });
        const el = this.bars[i];
        if (el && el.animate) el.animate([{ transform: 'scaleX(0)' }, { transform: 'scaleX(1)' }], { duration: d, easing: 'linear', fill: 'forwards' });
      }
      // Desktop: hover selects and holds. Touch platforms: tap only.
      hoverable(e) { return this.platform() === 'web' && !(e && e.pointerType && e.pointerType !== 'mouse'); }
      enter(i, e) {
        if (!this.hoverable(e)) return;
        const lp = this.lp;
        if (lp && e && lp[0] === e.clientX && lp[1] === e.clientY) return; // panel resized under a still cursor
        const was = this.hovering;
        this.hovering = true;
        if (i !== this.state.b || !was) this.go(i);
      }
      leave = e => {
        if (!this.hoverable(e) || !this.hovering) return;
        this.hovering = false;
        this.go(this.state.b);
      };
      renderVals() {
        const s = this.state, CY = 'oklch(0.80 0.14 205)', pf = this.platform();
        const narrow = s.w < 600;
        const compact = !narrow && s.w < 940;
        const flexA = narrow ? 4 : compact ? 2.2 : Math.min(2.6, Math.max(1.6, (s.w - 636) / 200));
        const B = [0, 1, 2, 3].map(i => {
          const on = s.b === i;
          return {
            enter: e => this.enter(i, e),
            tap: () => this.go(i),
            barRef: this.barRefs[i],
            flex: narrow ? (on ? '1 1 0%' : '0 0 88px') : (on ? flexA + ' 1 0%' : '1 1 0%'),
            ts: on ? (narrow || compact ? '30px' : '40px') : (narrow ? '22px' : compact ? '18px' : '26px'),
            op: on ? 1 : 0,
            mh: on ? '120px' : '0px',
            dm: on ? '12px' : '0px',
            dl: on ? '.2s' : '0s',
            bm: narrow && !on ? '0px' : '20px',
            barOp: narrow && !on ? 0 : 1,
            chip: on ? CY : 'rgba(8,9,11,0.55)',
            chipC: on ? '#08090B' : '#F3F4F6',
            chipD: (narrow || compact) && !on ? 'none' : 'inline-block',
            zoom: on ? 'scale(1)' : 'scale(1.08)',
            filt: on ? 'saturate(1) brightness(1)' : 'saturate(0.55) brightness(0.72)'
          };
        });
        return {
          rootRef: this.rootRef,
          trackMove: this.trackMove,
          leave: this.leave,
          b0: B[0], b1: B[1], b2: B[2], b3: B[3],
          bIdx: '0' + (s.b + 1),
          dir: narrow ? 'column' : 'row',
          gap: narrow ? '10px' : '12px',
          // fits one screen (svh = visible viewport with mobile browser bars), so the active card is never cut off
          galH: narrow ? 'clamp(620px, calc(100svh - 40px), 720px)' : 'clamp(480px, calc(100svh - 96px), 600px)',
          pad: narrow || compact ? '20px' : '24px',
          rad: pf === 'ios' ? '22px' : pf === 'android' ? '16px' : (narrow ? '16px' : '20px'),
          dfs: narrow ? (pf === 'ios' ? '17px' : '16px') : compact ? '15px' : '17px'
        };
      }
    }
    return Component;
  }
});;
/* sections/s03.js */
/*
 * Section 03: Escalation
 * Source: P03_Section redesign concepts/Escalation Section Desktop.dc.html + Escalation Section - Mobile Compact.dc.html (iOS 390 frame)
 * The logic class is the export's own; lines marked "merge:" were added or changed for the merged page.
 */
DC.section('s03', {
  desktop: {
    props: {"motion":true},
    logic: function (DCLogic, React) {
      class Component extends DCLogic {
        renderVals() {
          const motion = this.props.motion ?? true;
          return {
            heat: React.createElement('div', { style: { position: 'absolute', left: '-40%', top: '-18%', width: '180%', height: '60%', background: 'radial-gradient(closest-side, rgba(255,220,160,.6), transparent)', mixBlendMode: 'screen', pointerEvents: 'none', animation: motion ? 's03-dcBreath 4.5s ease-in-out infinite' : 'none' } }),
          };
        }
      }
      return Component;
    }
  },
  mobile: {
    props: {"autoplay":true,"stepSeconds":4,"motion":true},
    logic: function (DCLogic, React) {
      const COLORS = ['#9CCBFF', '#8BD46A', '#F5B13D', '#FFF4EC'];
      class Component extends DCLogic {
        state = { ios: { i: 0, auto: true, open: 0, cycle: 0 }, and: { i: 0, auto: true, open: 0, cycle: 0 } };
        onHold(on) { this.held = on; } // merge: touch-and-hold pause (see js/site.js)
        upd(k, patch) { this.setState(s => ({ [k]: { ...s[k], ...patch } })); }
        go(k, j) { this.setState(s => ({ [k]: { ...s[k], i: j, auto: false, cycle: s[k].cycle + 1 } })); }
        advance(k) {
          this.setState(s => {
            const d = s[k];
            if (!d.auto) return null;
            return { [k]: { ...d, i: (d.i + 1) % 4, cycle: d.cycle + 1 } };
          });
        }
        bar(k, j, d, autoOn, sec) {
          const base = { height: '100%', width: '100%', background: COLORS[j], transformOrigin: 'left center' };
          if (j < d.i) return React.createElement('div', { key: 'done-' + j, style: base });
          if (j > d.i) return null;
          if (!autoOn) return React.createElement('div', { key: 'static-' + j, style: base });
          return React.createElement('div', {
            key: k + '-' + d.cycle + '-' + j,
            onAnimationEnd: () => this.advance(k),
            style: { ...base, animation: `s03-barFill ${sec}s linear forwards` },
          });
        }
        dev(k) {
          const d = this.state[k];
          const autoOn = d.auto && (this.props.autoplay ?? true);
          const sec = this.props.stepSeconds ?? 4;
          const o = { n: '0' + (d.i + 1) };
          for (let j = 0; j < 4; j++) {
            const on = j === d.i;
            o['s' + j] = {
              op: on ? 1 : 0.42,
              lift: on ? 'translateY(-6px)' : 'translateY(0px)',
              bar: this.bar(k, j, d, autoOn, sec),
              cop: on ? 1 : 0,
              cx: on ? 'translateX(0px)' : j < d.i ? 'translateX(-32px)' : 'translateX(32px)',
              tap: () => this.go(k, j),
            };
          }
          for (let j = 0; j < 3; j++) {
            const on = d.open === j;
            o['a' + j] = {
              rows: on ? '1fr' : '0fr', dop: on ? 1 : 0,
              rot: on ? 'rotate(45deg)' : 'rotate(0deg)',
              bg: on ? '#EF7438' : 'rgba(0,0,0,0)', bd: on ? '#EF7438' : 'rgba(255,255,255,.22)', ink: on ? '#0A0A0B' : '#F4F2EE',
              toggle: () => this.upd(k, { open: on ? -1 : j }),
            };
          }
          o.down = e => { this['x0' + k] = e.clientX; };
          o.up = e => {
            const dx = e.clientX - (this['x0' + k] ?? e.clientX);
            this.go(k, (d.i + (dx > 36 ? 3 : 1)) % 4);
          };
          return o;
        }
        renderVals() {
          const motion = this.props.motion ?? true;
          return {
            ios: this.dev('ios'),
            and: this.dev('and'),
            heat: React.createElement('div', { style: { position: 'absolute', left: '-40%', top: '-18%', width: '180%', height: '60%', background: 'radial-gradient(closest-side, rgba(255,220,160,.6), transparent)', mixBlendMode: 'screen', pointerEvents: 'none', animation: motion ? 's03-dcBreath 4.5s ease-in-out infinite' : 'none' } }),
          };
        }
      }
      return Component;
    }
  }
});;
/* sections/s04.js */
/*
 * Section 04: The platform
 * Source: P04_The platform/Platform Section v2.dc.html
 * The logic class is the export's own; lines marked "merge:" were added or changed for the merged page.
 */
DC.section('s04', {
  props: {"animate":true,"cycleSeconds":5.5},
  logic: function (DCLogic, React) {
    class Component extends DCLogic {
      state = { d: 0, m: 0, dt: 0, mt: 0, dPause: false }; // merge: dPause
      componentDidMount() { this.schedule(this.props.layout === 'mobile' ? 'm' : 'd'); /* merge: only the visible layout's timer */ }
      componentDidUpdate(pp) {
        if (pp.animate !== this.props.animate || pp.cycleSeconds !== this.props.cycleSeconds) {
          this.setState(s => ({ dt: s.dt + 1, mt: s.mt + 1 }));
          this.schedule(this.props.layout === 'mobile' ? 'm' : 'd'); /* merge: only the visible layout's timer */
        }
      }
      componentWillUnmount() { clearTimeout(this.td); clearTimeout(this.tm); }
      sec() { return this.props.cycleSeconds ?? 5.5; }
      on() { return (this.props.animate ?? true) !== false; }
      schedule(k) {
        clearTimeout(this['t' + k]);
        if (!this.on() || k === 'd' || k === 'm') return; // merge: both layouts advance on the bar's animationend, so hover / touch-and-hold pause it
        this['t' + k] = setTimeout(() => {
          this.setState(s => ({ [k]: (s[k] + 1) % 4, [k + 't']: s[k + 't'] + 1 }), () => this.schedule(k));
        }, this.sec() * 1000);
      }
      select(k, i) {
        this.setState(s => ({ [k]: i, [k + 't']: s[k + 't'] + 1 }), () => this.schedule(k));
      }
      bar(k, i) {
        const base = { position: 'absolute', left: 0, top: 0, bottom: 0, borderRadius: 2, background: '#1FC8E3', boxShadow: '0 0 10px rgba(31,200,227,0.6)' };
        if (!this.on()) return React.createElement('div', { key: k + i + 's', style: { ...base, width: '100%' } });
        return React.createElement('div', {
          key: k + i + '-' + this.state[k + 't'],
          // merge: desktop bar drives the cycle and pauses while a card is hovered
          onAnimationEnd: () => this.setState(s => ({ [k]: (s[k] + 1) % 4, [k + 't']: s[k + 't'] + 1 })),
          style: { ...base, width: 0, animation: `s04-pfill ${this.sec()}s linear forwards`, animationPlayState: k === 'd' && this.state.dPause ? 'paused' : 'running' },
        });
      }
      renderVals() {
        const cyan = '#1FC8E3';
        const common = (on) => ({
          show: on ? 1 : 0,
          hide: on ? 0 : 1,
          dim: on ? 0 : 0.5,
          delay: on ? '.3s' : '0s',
          shift: on ? 'translateY(0)' : 'translateY(10px)',
          border: on ? 'rgba(31,200,227,0.32)' : 'rgba(255,255,255,0.07)',
          pillBg: on ? cyan : 'rgba(10,11,14,0.55)',
          pillInk: on ? '#04141A' : '#E5E7EB',
          pillBorder: on ? cyan : 'rgba(255,255,255,0.2)',
        });
        const D = (i) => {
          const on = this.state.d === i;
          return {
            ...common(on),
            grow: on ? 2.9 : 1,
            zoom: on ? 'scale(1)' : 'scale(1.08)',
            title: on ? '34px' : '22px',
            descMax: on ? '200px' : '0px',
            bar: on ? this.bar('d', i) : null,
            enter: () => {
              this.hoverD = true;
              this.setState({ dPause: true }); // merge: pause the bar while hovering
              if (this.state.d !== i) this.select('d', i); else clearTimeout(this.td);
            },
          };
        };
        const M = (i) => {
          const on = this.state.m === i;
          return {
            ...common(on),
            dim: on ? 0 : 0.35,
            h: on ? '460px' : '72px',
            title: on ? '26px' : '19px',
            descMax: on ? '220px' : '0px',
            bar: on ? this.bar('m', i) : null,
            tap: () => this.select('m', i),
          };
        };
        const pad = (n) => String(n + 1).padStart(2, '0');
        return {
          d0: D(0), d1: D(1), d2: D(2), d3: D(3),
          m0: M(0), m1: M(1), m2: M(2), m3: M(3),
          dNum: pad(this.state.d), mNum: pad(this.state.m),
          dLeave: () => { this.hoverD = false; this.setState({ dPause: false }); }, // merge: resume the bar where it paused
        };
      }
    }
    return Component;
  }
});;
/* sections/s05.js */
/*
 * Section 05: Inside the platform
 * Source: P05 Inside the platform/Platform Section.dc.html
 * The logic class is the export's own; lines marked "merge:" were added or changed for the merged page.
 */
DC.section('s05', {
  props: {"autoplay":true,"interval":7,"headlineAccent":"Serif italic","ambientGlow":true},
  logic: function (DCLogic, React) {
    const CY = '#2bc8e8', AM = '#f2b632', OR = '#f26a2e';
    const TABS = [
      { n: '01', title: 'Crew readiness', who: 'OFFICER', glow: '#1fb6d6', target: 78 },
      { n: '02', title: 'Risk flags', who: 'OFFICER', glow: '#ef5a3c', target: 2 },
      { n: '03', title: 'Recovery trends', who: 'OFFICER', glow: '#f0903a', target: 62 },
      { n: '04', title: 'Sweat & electrolytes', who: 'OFFICER', glow: '#f26a2e', target: 1480 },
      { n: '05', title: 'Firefighter app', who: 'FIREFIGHTER', glow: '#2bc8e8', target: 4 },
    ];
    const CREW = [
      { id: 'FF-0142', unit: 'Engine 12', score: 41, d: -22, sleep: '4.6', hyd: 'Low', st: 'r' },
      { id: 'FF-0087', unit: 'Ladder 12', score: 52, d: -18, sleep: '5.1', hyd: 'Low', st: 'r' },
      { id: 'FF-0211', unit: 'Engine 12', score: 63, d: -8, sleep: '6.0', hyd: 'Fair', st: 'w' },
      { id: 'FF-0176', unit: 'Medic 12', score: 68, d: -6, sleep: '6.4', hyd: 'Fair', st: 'w' },
      { id: 'FF-0093', unit: 'Ladder 12', score: 86, d: 2, sleep: '7.5', hyd: 'Good', st: 'n' },
      { id: 'FF-0158', unit: 'Engine 12', score: 91, d: 3, sleep: '7.9', hyd: 'Good', st: 'n' },
    ];
    const ST = {
      r: { label: 'At risk', cbg: 'rgba(239,90,60,.16)', cc: '#ff7a57', hc: '#ff7a57', bd: 'rgba(239,90,60,.28)', gc: 'linear-gradient(90deg,#b93d27,#ef5a3c)' },
      w: { label: 'Watch', cbg: 'rgba(242,182,50,.14)', cc: '#f5c04a', hc: '#f5c04a', bd: 'rgba(255,255,255,.07)', gc: 'linear-gradient(90deg,#a87a1c,#f2b632)' },
      n: { label: 'Ready', cbg: 'rgba(43,200,232,.12)', cc: '#3fd3f0', hc: '#c9c8c4', bd: 'rgba(255,255,255,.07)', gc: 'none' },
    };
    const FLAGS = [
      { id: 'FF-0142', unit: 'Engine 12', title: 'Fluid loss 41% above own baseline', bars: [.34,.30,.37,.58,.66,.96], st: 'nnnwwr' },
      { id: 'FF-0087', unit: 'Ladder 12', title: 'Sodium loss up 28% on last session', bars: [.30,.36,.33,.40,.60,.84], st: 'nnnnwr' },
    ];
    const BAR = { n: 'rgba(255,255,255,.09)', w: 'linear-gradient(180deg,rgba(242,182,50,.95),rgba(242,182,50,.3))', r: 'linear-gradient(180deg,#ff8a4c,#d9442a)' };
    const DATES = ['Aug 25','Sep 01','Sep 08','Sep 15','Sep 22','Sep 29','Oct 06','Oct 13'];
    const VALS = [41,43,45,42,48.5,52,55,62];
    const NAMED = [['FF-0142',83,807,OR],['FF-0087',76,760,OR],['FF-0211',68,790,AM],['FF-0176',64,640,AM],['FF-0093',60,600,CY],['FF-0158',55,520,CY]];
    const GREY = [[44,560],[47,700],[50,610],[52,470],[53,740],[55,640],[57,690],[58,500],[59,560],[61,450],[64,560],[66,705],[69,530],[71,610],[74,480],[78,580],[48,520],[56,430]];
    const r1 = n => Math.round(n * 10) / 10;
    const pct = n => r1(n) + '%';
    const ease = t => 1 - Math.pow(1 - t, 3);
    const LATE = '0s linear .35s';

    function chartGeo(W, H, py, px) {
      const lo = 34, hi = 66, n = VALS.length - 1;
      const xs = VALS.map((v, i) => px + i * (W - 2 * px) / n);
      const Y = v => py + (hi - v) / (hi - lo) * (H - 2 * py);
      const ys = VALS.map(Y);
      const f = v => v.toFixed(1);
      let d = `M${f(xs[0])},${f(ys[0])}`, len = 0;
      for (let i = 0; i < n; i++) {
        const a = Math.max(i - 1, 0), c = Math.min(i + 2, n);
        const c1x = xs[i] + (xs[i + 1] - xs[a]) / 6, c1y = ys[i] + (ys[i + 1] - ys[a]) / 6;
        const c2x = xs[i + 1] - (xs[c] - xs[i]) / 6, c2y = ys[i + 1] - (ys[c] - ys[i]) / 6;
        d += ` C${f(c1x)},${f(c1y)} ${f(c2x)},${f(c2y)} ${f(xs[i + 1])},${f(ys[i + 1])}`;
        len += Math.hypot(xs[i + 1] - xs[i], ys[i + 1] - ys[i]);
      }
      const area = d + ` L${f(xs[n])},${H} L${f(xs[0])},${H} Z`;
      return { W, H, xs, ys, line: d, area, len: Math.ceil(len * 1.08), by: r1(Y(48)), bb: r1(Y(40)), bh: r1(Y(40) - Y(48)), px: pct(xs[n] / W * 100), py: pct(ys[n] / H * 100) };
    }
    const GEO = { d: chartGeo(780, 400, 24, 26), m: chartGeo(310, 190, 14, 22) };

    class Component extends DCLogic {
      state = { d: 0, m: 0, dCycle: 0, mCycle: 0, dT: 0, mT: 0, dT0: 0, mT0: 0, ready: false, dHov: -1, dPause: false };
      visible = true;

      componentDidMount() {
        this.t = setTimeout(() => {
          const now = performance.now();
          this.setState({ ready: true, dT0: now, mT0: now });
          this.kick();
        }, 150);
      }
      componentWillUnmount() { clearTimeout(this.t); if (this.raf) { cancelAnimationFrame(this.raf); this.raf = null; } }
      onVisible(vis) {
        this.visible = vis;
        if (!vis && this.raf) { cancelAnimationFrame(this.raf); this.raf = null; }
      }

      kick() {
        if (this.raf) return;
        let last = 0;
        const loop = now => {
          this.raf = null;
          if (!this.visible || document.hidden) {
            if (this.state.dT < 1 || this.state.mT < 1) this.setState({ dT: 1, mT: 1 });
            return;
          }
          const dT = Math.min(1, Math.max(0, (now - this.state.dT0) / 1000));
          const mT = Math.min(1, Math.max(0, (now - this.state.mT0) / 1000));
          const done = dT >= 1 && mT >= 1;
          if (done || now - last >= 50) {
            last = now;
            this.setState({ dT, mT });
          }
          if (!done) this.raf = requestAnimationFrame(loop);
        };
        this.raf = requestAnimationFrame(loop);
      }

      go(w, i) {
        const now = performance.now();
        this.setState(s => ({ [w]: i, [w + 'Cycle']: s[w + 'Cycle'] + 1, [w + 'T0']: now, [w + 'T']: 0 }));
        this.kick();
      }

      bar(w, i) {
        const s = this.state;
        if (s[w] !== i || !s.ready) return null;
        const auto = this.props.autoplay ?? true, dur = this.props.interval ?? 7;
        const base = { display: 'block', height: '100%', width: '100%', background: CY, transformOrigin: 'left center' };
        if (!auto) return React.createElement('span', { key: 'static', style: base });
        return React.createElement('span', {
          key: w + i + '-' + s[w + 'Cycle'],
          onAnimationEnd: () => this.go(w, (i + 1) % 5),
          style: { ...base, animation: `s05-hsFill ${dur}s linear both`, animationPlayState: (w === 'd' && s.dPause) ? 'paused' : 'running' },
        });
      }

      pulse(c, sz) {
        return React.createElement('span', { style: { position: 'absolute', left: -sz, top: -sz, width: sz * 2, height: sz * 2, borderRadius: '50%', border: `2px solid ${c}`, boxSizing: 'border-box', animation: 's05-hsPulse 2s cubic-bezier(.2,.6,.3,1) infinite', pointerEvents: 'none' } });
      }

      side(w) {
        const s = this.state, act = s[w], T = s[w + 'T'], big = w === 'd', G = GEO[w];
        const on = i => s.ready && act === i;
        const v = TABS.map((t, i) => {
          const a = act === i;
          return {
            op: a ? 1 : 0, pe: a ? 'auto' : 'none',
            tf: a ? 'translateY(0px)' : 'translateY(16px)',
            tr: a ? 'opacity .6s ease .12s, transform .8s cubic-bezier(.2,.7,.2,1) .12s' : 'opacity .3s ease, transform .3s ease',
            hero: (a ? Math.round(t.target * ease(T)) : t.target).toLocaleString('en-US'),
          };
        });

        const o0 = on(0);
        Object.assign(v[0], { wR: o0 ? '74%' : '0%', wW: o0 ? '16%' : '0%', wX: o0 ? '8%' : '0%', btr: o0 ? 'width 1s cubic-bezier(.2,.7,.2,1) .2s' : 'width ' + LATE });
        const crew = CREW.map((c, i) => {
          const k = ST[c.st], base = c.score - c.d, below = base > c.score, dl = 150 + i * 70;
          return { ...k, id: c.id, unit: c.unit, score: c.score, sleep: c.sleep, hyd: c.hyd,
            delta: (c.d < 0 ? '−' : '+') + Math.abs(c.d), dc: c.st === 'n' ? '#8d8d93' : k.cc,
            base: base + '%', gl: c.score + '%',
            w: o0 ? c.score + '%' : '0%', gw: (o0 && below) ? (base - c.score) + '%' : '0%',
            op: o0 ? 1 : 0, tf: o0 ? 'translateY(0px)' : 'translateY(10px)', top: o0 ? 1 : 0,
            tr: o0 ? `opacity .5s ease ${dl}ms, transform .7s cubic-bezier(.2,.7,.2,1) ${dl}ms` : `opacity ${LATE}, transform ${LATE}`,
            wtr: o0 ? `width .9s cubic-bezier(.2,.7,.2,1) ${dl + 150}ms` : 'width ' + LATE,
            gtr: o0 ? `width .6s cubic-bezier(.2,.7,.2,1) ${dl + 950}ms` : 'width ' + LATE,
            ttr: o0 ? `opacity .3s ease ${dl + 700}ms` : 'opacity ' + LATE };
        });

        const o1 = on(1);
        const flags = FLAGS.map((f, fi) => ({ ...f, view: () => this.go(w, 2),
          bars: f.bars.map((h, j) => ({ h: o1 ? pct(h * 100) : '0%', bg: BAR[f.st[j]],
            tr: o1 ? `height .8s cubic-bezier(.2,.7,.2,1) ${250 + fi * 140 + j * 60}ms` : 'height ' + LATE })) }));

        const o2 = on(2);
        Object.assign(v[2], { dash: o2 ? 0 : G.len, dtr: o2 ? 'stroke-dashoffset 1.6s cubic-bezier(.45,0,.2,1) .2s' : 'stroke-dashoffset ' + LATE,
          aop: o2 ? 1 : 0, atr: o2 ? 'opacity 1s ease 1.2s' : 'opacity .2s ease' });
        const pts = G.xs.map((x, i) => {
          const last = i === 7, sz = (big ? 12 : 9) + (last ? (big ? 6 : 4) : 0), dl = Math.round(220 + i / 7 * 1450);
          return { x: pct(x / G.W * 100), y: pct(G.ys[i] / G.H * 100), s: sz + 'px', m: (-sz / 2) + 'px', c: i < 5 ? CY : i < 7 ? AM : OR,
            op: o2 ? 1 : 0, tf: o2 ? 'scale(1)' : 'scale(0)',
            tr: o2 ? `opacity .3s ease ${dl}ms, transform .5s cubic-bezier(.3,1.6,.5,1) ${dl}ms` : `opacity ${LATE}, transform ${LATE}` };
        });
        const labels = DATES.map((t, i) => ({ t, i, x: pct(G.xs[i] / G.W * 100), c: i === 7 ? '#f3f2ef' : '#6d6d73', w: i === 7 ? 600 : 400 }))
          .filter(l => big || l.i === 0 || l.i === 4 || l.i === 7);

        const o3 = on(3);
        const all = [...GREY.map(g => ({ sr: g[0], na: g[1], c: '#3a3a41', s: big ? 8 : 6 })),
          ...NAMED.map(n => ({ sr: n[1], na: n[2], c: n[3], s: n[0] === 'FF-0142' ? (big ? 18 : 14) : (big ? 13 : 10), focus: n[0] === 'FF-0142' }))];
        const dots = all.sort((a, b) => a.sr - b.sr).map((p, i) => {
          const dl = 150 + i * 28;
          return { x: pct((p.sr - 40) / 50 * 100), y: pct((900 - p.na) / 500 * 100), s: p.s + 'px', m: (-p.s / 2) + 'px', c: p.c,
            sh: p.focus ? '0 0 0 4px rgba(242,106,46,.25), 0 0 24px rgba(242,106,46,.6)' : 'none',
            op: o3 ? 1 : 0, tf: o3 ? 'scale(1)' : 'scale(0)',
            tr: o3 ? `opacity .3s ease ${dl}ms, transform .6s cubic-bezier(.3,1.5,.5,1) ${dl}ms` : `opacity ${LATE}, transform ${LATE}` };
        });
        const sLabels = NAMED.filter(n => n[0] === 'FF-0142' || (big && n[0] === 'FF-0087')).map(n => {
          const focus = n[0] === 'FF-0142';
          return { t: n[0], x: pct((n[1] - 40) / 50 * 100), y: pct((900 - n[2]) / 500 * 100), c: focus ? '#f3f2ef' : '#c9c8c4', fw: focus ? 600 : 500,
            bg: focus ? 'rgba(10,10,11,.85)' : 'rgba(10,10,11,.6)', op: o3 ? 1 : 0, tr: o3 ? 'opacity .4s ease 1s' : 'opacity ' + LATE };
        });

        const o4 = on(4);
        Object.assign(v[4], {
          knob: o4 ? '80%' : '40%', ktr: o4 ? 'left 1.2s cubic-bezier(.2,.7,.2,1) .6s' : 'left ' + LATE,
          line: o4 ? '100%' : '0%', ltr: o4 ? 'height 1.6s cubic-bezier(.45,0,.2,1) .3s' : 'height ' + LATE,
          ptf: o4 ? 'translateY(0px)' : 'translateY(48px)', ptr: o4 ? 'transform 1s cubic-bezier(.2,.7,.2,1) .1s' : 'transform ' + LATE,
          nbg: o4 ? CY : '#0f0f11', nsh: o4 ? '0 0 0 5px rgba(43,200,232,.18), 0 0 18px rgba(43,200,232,.6)' : 'none',
          ntr: o4 ? 'background-color .3s ease 1.8s, box-shadow .4s ease 1.8s' : `background-color ${LATE}, box-shadow ${LATE}`,
        });

        const tabs = TABS.map((t, i) => ({ ...t,
          op: (act === i || (big && s.dHov === i)) ? 1 : .42, numCol: act === i ? CY : '#8d8d93',
          bar: this.bar(w, i), click: () => this.go(w, i),
          enter: () => this.setState({ dHov: i }), leave: () => this.setState({ dHov: -1 }) }));

        return { v, crew, flags, pts, labels, dots, sLabels, tabs,
          chartPulse: o2 ? this.pulse(OR, big ? 18 : 13) : null,
          scatterPulse: o3 ? this.pulse(OR, big ? 20 : 15) : null,
          hdr: { num: TABS[act].n, title: TABS[act].title, upper: TABS[act].title.toUpperCase(), glow: TABS[act].glow } };
      }

      renderVals() {
        const s = this.state, P = this.props;
        const accent = P.headlineAccent ?? 'Serif italic';
        const glow = P.ambientGlow ?? true;
        const isMob = P.layout === 'mobile';
        const emptySide = { hdr: {}, v: [{}, {}, {}, {}, {}], tabs: [], crew: [], flags: [], pts: [], labels: [], dots: [], sLabels: [], chartPulse: null, scatterPulse: null };
        const D = isMob ? emptySide : this.side('d');
        const M = isMob ? this.side('m') : emptySide;
        const geo = g => ({ line: g.line, area: g.area, len: g.len, by: g.by, bb: g.bb, bh: g.bh, px: g.px, py: g.py });
        return {
          acc: { serif: accent === 'Serif italic', hl: accent === 'Highlight', grad: accent === 'Gradient', notGrad: accent !== 'Gradient' },
          d: { ...D.hdr, glowOp: glow ? .22 : 0, innerOp: glow ? .14 : 0 },
          m: { ...M.hdr, glowOp: glow ? .2 : 0 },
          dv1: D.v[0], dv2: D.v[1], dv3: D.v[2], dv4: D.v[3], dv5: D.v[4],
          mv1: M.v[0], mv2: M.v[1], mv3: M.v[2], mv4: M.v[3], mv5: M.v[4],
          dTabs: D.tabs, dCrew: D.crew, dFlags: D.flags, dPts: D.pts, dLabels: D.labels, dDots: D.dots, dSLabels: D.sLabels,
          mTabs: M.tabs, mCrew: M.crew, mFlags: M.flags, mPts: M.pts, mLabels: M.labels, mDots: M.dots, mSLabels: M.sLabels,
          dChartPulse: D.chartPulse, dScatterPulse: D.scatterPulse, mChartPulse: M.chartPulse, mScatterPulse: M.scatterPulse,
          dc: geo(GEO.d), mc: geo(GEO.m),
          dStageEnter: () => this.setState({ dPause: true }),
          dStageLeave: () => this.setState({ dPause: false, dHov: -1 }),
          mPrev: () => this.go('m', (s.m + 4) % 5),
          mNext: () => this.go('m', (s.m + 1) % 5),
          mDown: e => { this.px = e.clientX; },
          mUp: e => {
            if (this.px == null) return;
            const dx = e.clientX - this.px; this.px = null;
            if (Math.abs(dx) > 40) this.go('m', (s.m + (dx < 0 ? 1 : 4)) % 5);
          },
        };
      }
    }
    return Component;
  }
});;
/* sections/s06.js */
/*
 * Section 06: Two ways to start
 * Source: P06_Two ways to start/Two Ways to Start.dc.html
 * The logic class is the export's own; lines marked "merge:" were added or changed for the merged page.
 */
DC.section('s06', {
  props: {"defaultPath":"baseline","headlineAccent":"serif","showMeters":true},
  logic: function (DCLogic, React) {
    class Component extends DCLogic {
      state = { d: null, m: null };

      pulse(c) {
        const h = React.createElement;
        return h('span', { style: { position: 'relative', width: 7, height: 7, display: 'inline-block', flexShrink: 0 } },
          h('span', { style: { position: 'absolute', inset: 0, borderRadius: '50%', background: c, animation: 's06-hsPing 1.8s cubic-bezier(0,0,.2,1) infinite' } }),
          h('span', { style: { position: 'absolute', inset: 0, borderRadius: '50%', background: c } }));
      }

      connectors(H, ys, end, c) {
        const h = React.createElement;
        return h('svg', { viewBox: `0 0 100 ${H}`, preserveAspectRatio: 'none', width: '100%', height: '100%', style: { display: 'block', overflow: 'visible' } },
          ys.map((y, i) => h('path', {
            key: i, d: `M0 ${y} C 55 ${y}, 45 ${end}, 100 ${end}`, fill: 'none', stroke: c, strokeOpacity: 0.75,
            strokeWidth: 1.25, strokeDasharray: '2 5', vectorEffect: 'non-scaling-stroke',
            style: { animation: 's06-hsFlow 1.1s linear infinite' }
          })));
      }

      wave(c) {
        const h = React.createElement;
        const d = 'M0 24 C 12.5 4, 37.5 4, 50 24 S 87.5 44, 100 24 S 137.5 4, 150 24 S 187.5 44, 200 24';
        return h('svg', { viewBox: '0 0 200 48', preserveAspectRatio: 'none', width: '100%', height: '100%', style: { display: 'block', overflow: 'visible' } },
          h('path', { d, fill: 'none', stroke: c, strokeOpacity: 0.25, strokeWidth: 2 }),
          h('path', { d, fill: 'none', stroke: c, strokeWidth: 2.5, strokeLinecap: 'round', pathLength: 300, strokeDasharray: '70 230', style: { animation: 's06-hsTravel 2.6s linear infinite' } }));
      }

      renderVals() {
        const def = (this.props.defaultPath ?? 'baseline') === 'enhanced' ? 2 : 1;
        const d = this.state.d ?? def;
        const m = this.state.m ?? def;
        const C = '#2cc6ea', A = '#f2b13a', line = 'rgba(255,255,255,0.08)';
        const accent = this.props.headlineAccent ?? 'serif';
        const none = '0 0 0 0 rgba(0,0,0,0)';
        if (!this._els) {
          this._els = {
            pulseC: this.pulse(C), pulseA: this.pulse(A),
            connD: this.connectors(216, [32, 108, 184], 108, C),
            connM: this.connectors(154, [23, 77, 131], 77, C),
            waveC: this.wave(C),
          };
        }
        const circle = (open, c) => ({
          bg: open ? c : 'rgba(0,0,0,0)', fg: open ? '#0a0b0d' : '#f3f2ee',
          border: open ? c : 'rgba(255,255,255,0.22)', rot: open ? '45deg' : '0deg',
        });
        const c1 = circle(m === 1, C), c2 = circle(m === 2, A);
        return {
          ...this._els,
          serif: accent !== 'gradient', gradient: accent === 'gradient',
          meters: this.props.showMeters ?? true,
          setD1: () => { if (d !== 1) this.setState({ d: 1 }); },
          setD2: () => { if (d !== 2) this.setState({ d: 2 }); },
          dIdx: d === 1 ? '01' : '02',
          d1Flex: d === 1 ? 1.55 : 1, d2Flex: d === 2 ? 1.55 : 1,
          d1Border: d === 1 ? 'rgba(44,198,234,0.5)' : line,
          d2Border: d === 2 ? 'rgba(242,177,58,0.5)' : line,
          d1Shadow: d === 1 ? '0 40px 90px -40px rgba(44,198,234,0.45)' : none,
          d2Shadow: d === 2 ? '0 40px 90px -40px rgba(242,177,58,0.4)' : none,
          d1Rows: d === 1 ? '1fr' : '0fr', d2Rows: d === 2 ? '1fr' : '0fr',
          d1Op: d === 1 ? 1 : 0, d2Op: d === 2 ? 1 : 0,
          d1Dim: d === 1 ? 1 : 0.45, d2Dim: d === 2 ? 1 : 0.5,
          d1Live: d === 1 ? 1 : 0, d2Live: d === 2 ? 1 : 0,
          toggleM1: () => this.setState({ m: m === 1 ? 0 : 1 }),
          toggleM2: () => this.setState({ m: m === 2 ? 0 : 2 }),
          mIdx: m === 0 ? '00' : m === 1 ? '01' : '02',
          m1Rows: m === 1 ? '1fr' : '0fr', m2Rows: m === 2 ? '1fr' : '0fr',
          m1Border: m === 1 ? 'rgba(44,198,234,0.5)' : line,
          m2Border: m === 2 ? 'rgba(242,177,58,0.5)' : line,
          m1CircleBg: c1.bg, m1CircleFg: c1.fg, m1CircleBorder: c1.border, m1Rot: c1.rot,
          m2CircleBg: c2.bg, m2CircleFg: c2.fg, m2CircleBorder: c2.border, m2Rot: c2.rot,
        };
      }
    }
    return Component;
  }
});;
/* sections/s07.js */
/*
 * Section 07: How it starts
 * Source: P07_How it starts/Baseline Programme.dc.html
 * The logic class is the export's own; lines marked "merge:" were added or changed for the merged page.
 */
DC.section('s07', {
  props: {"autoAdvance":true,"cycleSeconds":8,"headlineAccent":"Serif italic"},
  logic: function (DCLogic, React) {
    class Component extends DCLogic {
      state = { dA: 0, mA: 0, dPause: false, mPause: false, dCycle: 0, mCycle: 0, dAct: [0, 0, 0], mAct: [0, 0, 0] };
      COL = ['#2EC5E8', '#F5B13D', '#F26B2C'];
      MONO = "'Geist Mono', ui-monospace, monospace";
      SANS = "'Geist', system-ui, sans-serif";

      rgba(hex, a) { const n = parseInt(hex.slice(1), 16); return `rgba(${(n >> 16) & 255},${(n >> 8) & 255},${n & 255},${a})`; }
      rnd(s) { const x = Math.sin(s * 12.9898 + 78.233) * 43758.5453; return x - Math.floor(x); }
      anim(name, dur, delay) { return { animationName: name, animationDuration: dur, animationDelay: delay + 'ms', animationFillMode: 'both', animationTimingFunction: 'cubic-bezier(.2,.8,.2,1)' }; }

      select(sc, i) {
        this.setState(s => {
          const act = [...s[sc + 'Act']];
          if (s[sc + 'A'] !== i) act[i]++;
          return { [sc + 'A']: i, [sc + 'Cycle']: s[sc + 'Cycle'] + 1, [sc + 'Act']: act };
        });
      }
      next(sc) {
        this.setState(s => {
          const i = (s[sc + 'A'] + 1) % 3, act = [...s[sc + 'Act']];
          act[i]++;
          return { [sc + 'A']: i, [sc + 'Cycle']: s[sc + 'Cycle'] + 1, [sc + 'Act']: act };
        });
      }

      bar(sc, i) {
        const h = React.createElement, st = this.state;
        const auto = this.props.autoAdvance ?? true, secs = this.props.cycleSeconds ?? 8;
        const base = { position: 'absolute', inset: 0, background: this.COL[i], transformOrigin: 'left center' };
        if (!auto) return h('div', { style: base });
        return h('div', {
          key: sc + 'bar' + st[sc + 'Cycle'],
          onAnimationEnd: () => this.next(sc),
          style: { ...base, animationName: 's07-hsFill', animationDuration: secs + 's', animationTimingFunction: 'linear', animationFillMode: 'both', animationPlayState: st[sc + 'Pause'] ? 'paused' : 'running' }
        });
      }

      heatmap(c, key) {
        const h = React.createElement, CY = this.COL[0];
        const labels = ['Hydration', 'Sleep', 'Recovery', c ? 'Load' : 'Training load', 'Soreness', 'Cognitive', 'Wearables'];
        const cell = c ? 9 : 21, gap = c ? 2 : 4, wg = c ? 6 : 12, lw = c ? 64 : 104;
        const head = h('div', { style: { display: 'flex', gap: wg, paddingLeft: lw, marginBottom: c ? 6 : 10 } },
          [0, 1, 2].map(w => h('div', { key: w, style: { width: cell * 7 + gap * 6, boxSizing: 'border-box', paddingLeft: 6, borderLeft: '1px solid rgba(255,255,255,0.16)', fontFamily: this.MONO, fontSize: c ? 9 : 10.5, letterSpacing: '0.1em', color: '#7D8088' } }, 'WK 0' + (w + 1))));
        const rows = labels.map((lab, r) => h('div', { key: r, style: { display: 'flex', alignItems: 'center', marginTop: r ? gap : 0 } },
          h('div', { style: { width: lw, flex: 'none', fontFamily: this.MONO, fontSize: c ? 9 : 11, letterSpacing: '0.04em', textTransform: 'uppercase', color: '#A9ABB1', whiteSpace: 'nowrap', overflow: 'hidden' } }, lab),
          [0, 1, 2].map(w => h('div', { key: w, style: { display: 'flex', gap, marginRight: w < 2 ? wg : 0, ...(c ? { minWidth: 0 } : {}) } }, // merge: compact heatmap can shrink on phones under 390px
            Array.from({ length: 7 }, (_, d) => {
              const i = w * 7 + d, v = this.rnd(r * 31 + i * 7 + 3), miss = v < 0.07;
              const val = Math.min(1, 0.18 + v * 0.55 + i * 0.018);
              return h('div', { key: d, style: { width: cell, height: cell, ...(c ? { height: 'auto', aspectRatio: '1 / 1', minWidth: 0 } : {}), boxSizing: 'border-box', borderRadius: c ? 2 : 4, background: miss ? 'transparent' : this.rgba(CY, val.toFixed(2)), border: miss ? '1px dashed rgba(255,255,255,0.2)' : 'none', ...this.anim('s07-hsPop', '.5s', i * 28 + r * 16) } });
            })))));
        return h('div', { key }, head, rows);
      }

      sessions(c, key) {
        const h = React.createElement, AM = this.COL[1];
        const S = [[c ? 'Hot process' : 'Hot process', '1.8', 0.95], ['Heavy lift', '1.3', 0.72], ['Confined space', '0.9', 0.5]];
        const n = c ? 12 : 18, bh = c ? 54 : 96;
        return h('div', { key, style: { display: 'grid', gridTemplateColumns: 'repeat(3, minmax(0,1fr))', gap: c ? 6 : 12 } },
          S.map(([name, val, amp], s) => h('div', { key: s, style: { minWidth: 0, display: 'flex', flexDirection: 'column', gap: c ? 6 : 10, padding: c ? '10px' : '14px 14px 12px', borderRadius: c ? 10 : 12, background: 'rgba(255,255,255,0.03)', border: '1px solid rgba(255,255,255,0.07)', ...this.anim('s07-hsRise', '.5s', s * 90) } },
            h('div', { style: { fontFamily: this.MONO, fontSize: c ? 9 : 10.5, letterSpacing: '0.1em', textTransform: 'uppercase', color: '#A9ABB1', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' } }, name),
            h('div', { style: { display: 'flex', alignItems: 'baseline', gap: 4 } },
              h('span', { style: { fontFamily: this.SANS, fontWeight: 500, fontSize: c ? 22 : 34, lineHeight: 1, letterSpacing: '-0.04em', color: AM } }, val),
              h('span', { style: { fontFamily: this.MONO, fontSize: c ? 9 : 11, color: '#7D8088' } }, 'L/h')),
            h('div', { style: { height: bh, display: 'flex', alignItems: 'flex-end', gap: c ? 2 : 3 } },
              Array.from({ length: n }, (_, b) => {
                const t = b / (n - 1), shape = 0.22 + 0.78 * Math.sin(Math.min(1, t * 1.5) * Math.PI / 2);
                const ht = Math.max(0.08, Math.min(1, shape * amp * (0.82 + this.rnd(s * 50 + b) * 0.32)));
                return h('div', { key: b, style: { flex: 1, height: (ht * 100).toFixed(1) + '%', borderRadius: 2, background: `linear-gradient(180deg, ${AM}, ${this.rgba(AM, 0.22)})`, transformOrigin: 'bottom', ...this.anim('s07-hsGrow', '.7s', 150 + s * 110 + b * 28) } });
              })))));
      }

      report(c, key) {
        const h = React.createElement, [, AM, OR] = this.COL;
        const R = [['Hydration behavior', 'By individual + crew', 7, '#F3F1EC'], ['Recovery trends', 'Trending up', 6, '#F3F1EC'], ['Electrolyte needs', '4 flagged', 8, AM], ['Fatigue trends', '2 flagged', 3, OR, true]];
        return h('div', { key, style: { display: 'flex', flexDirection: 'column', gap: c ? 6 : 8 } },
          R.map(([k, meta, n, col, hot], r) => {
            const meter = h('div', { style: { display: 'flex', gap: c ? 2 : 3 } }, Array.from({ length: 10 }, (_, s) =>
              h('div', { key: s, style: { width: c ? 5 : 8, height: c ? 14 : 18, borderRadius: 2, background: s < n ? col : 'rgba(255,255,255,0.1)', ...this.anim('s07-hsPop', '.4s', 200 + r * 90 + s * 30) } })));
            const label = h('div', { style: { fontFamily: this.SANS, fontSize: c ? 14 : 16, fontWeight: 500, letterSpacing: '-0.01em', color: '#F3F1EC' } }, k);
            const m = h('div', { style: { fontFamily: this.MONO, fontSize: c ? 9.5 : 11, letterSpacing: '0.1em', textTransform: 'uppercase', color: col } }, meta);
            return h('div', { key: r, style: { display: 'grid', gridTemplateColumns: c ? 'minmax(0,1fr) auto' : 'minmax(0,1.2fr) minmax(0,1fr) auto', alignItems: 'center', gap: c ? 10 : 16, padding: c ? '9px 12px' : '13px 16px', borderRadius: 10, background: hot ? this.rgba(OR, 0.14) : 'rgba(255,255,255,0.03)', border: `1px solid ${hot ? this.rgba(OR, 0.55) : 'rgba(255,255,255,0.07)'}`, ...this.anim('s07-hsRise', '.5s', r * 90) } },
              c ? h('div', { style: { display: 'flex', flexDirection: 'column', gap: 3, minWidth: 0 } }, label, m) : label,
              c ? null : m, meter);
          }));
      }

      viz(i, c, key) { return i === 0 ? this.heatmap(c, key) : i === 1 ? this.sessions(c, key) : this.report(c, key); }

      cardVals(sc) {
        const st = this.state, a = st[sc + 'A'], o = {};
        this.COL.forEach((col, i) => {
          const on = a === i;
          o['f' + i] = on ? 2.7 : 1;
          o['on' + i] = on ? 1 : 0;
          o['off' + i] = on ? 0 : 1;
          o['pe' + i] = on ? 'auto' : 'none';
          o['tr' + i] = on ? 'opacity 500ms 260ms' : 'opacity 180ms';
          o['bd' + i] = on ? this.rgba(col, 0.5) : 'rgba(255,255,255,0.08)';
          o['pb' + i] = on ? col : 'rgba(11,12,14,0.6)';
          o['pc' + i] = on ? '#0B0C0E' : col;
          o['r' + i] = on ? '1fr' : '0fr';
          o['rot' + i] = on ? 'rotate(45deg)' : 'rotate(0deg)';
          o['ib' + i] = on ? col : 'transparent';
          o['ibd' + i] = on ? col : 'rgba(255,255,255,0.22)';
          o['ic' + i] = on ? '#0B0C0E' : '#F3F1EC';
          o['sel' + i] = () => (sc === 'm' && st[sc + 'A'] === i ? this.setState({ mA: -1 }) : this.select(sc, i)); // merge: on mobile, tapping the open card closes it
          o['hov' + i] = () => { if (this.state[sc + 'A'] !== i) this.select(sc, i); }; // merge: hovering a card selects it
          o['bar' + i] = on ? this.bar(sc, i) : null;
          o['viz' + i] = this.viz(i, sc === 'm', sc + 'v' + i + '-' + st[sc + 'Act'][i]);
        });
        o.color = this.COL[a];
        o.num = '0' + (a + 1);
        o.enter = () => this.setState({ [sc + 'Pause']: true });
        o.leave = () => this.setState({ [sc + 'Pause']: false });
        return o;
      }

      weeks(sc, c) {
        const a = this.state[sc + 'A'];
        return [0, 1, 2, 3, 4, 5].map(w => {
          const ph = w < 3 ? 0 : 1, col = this.COL[ph], s = ph === a ? 'on' : ph < a ? 'done' : 'off';
          const tc = s === 'on' ? this.rgba(col, 0.75) : s === 'done' ? this.rgba(col, 0.3) : 'rgba(255,255,255,0.14)';
          return {
            label: c ? 'W' + (w + 1) : 'WK 0' + (w + 1),
            days: 'D' + (w * 7 + 1) + '–' + (w * 7 + 7),
            lc: s === 'on' ? '#F3F1EC' : '#7D8088',
            bc: s === 'on' ? col : s === 'done' ? this.rgba(col, 0.4) : '#25272C',
            ticks: `repeating-linear-gradient(90deg, ${tc} 0 1px, transparent 1px calc(100% / 7))`,
            sel: () => this.select(sc, ph)
          };
        });
      }

      flag(sc) {
        const on = this.state[sc + 'A'] === 2, col = this.COL[2];
        return { bg: on ? col : 'transparent', fg: on ? '#0B0C0E' : '#A9ABB1', bd: on ? col : 'rgba(255,255,255,0.18)', lc: on ? '#F3F1EC' : '#7D8088', sel: () => this.select(sc, 2) };
      }

      // merge: touch-and-hold pause (see js/site.js). Phones fire a mouseenter just
      // after the finger lifts, which would set the mouse pause; clear it once more
      // after those events so the cards resume.
      onHold(on) {
        clearTimeout(this.holdT);
        if (on) return;
        this.setState({ mPause: false });
        this.holdT = setTimeout(() => this.setState({ mPause: false }), 500);
      }

      renderVals() {
        const dw = this.weeks('d', false), mw = this.weeks('m', true);
        const grad = (this.props.headlineAccent ?? 'Serif italic') === 'Brand gradient';
        return {
          d: this.cardVals('d'), m: this.cardVals('m'),
          dWeeksA: dw.slice(0, 3), dWeeksB: dw.slice(3),
          mWeeksA: mw.slice(0, 3), mWeeksB: mw.slice(3),
          dFlag: this.flag('d'), mFlag: this.flag('m'),
          accentSerif: !grad, accentGradient: grad
        };
      }
    }
    return Component;
  }
});;
/* sections/s08.js */
/*
 * Section 08: Talk to our team about your workforce
 * Simplified single-step booking form for decision makers and fire chiefs.
 */
DC.section('s08', {
  props: {},
  logic: function (DCLogic, React) {
    const CAL = 'https://calendly.com/sirisha-2/hydrosense-for-firefighters';
    const BLOCKED = ['gmail.com','googlemail.com','yahoo.com','yahoo.co.uk','yahoo.co.in','ymail.com','rocketmail.com','hotmail.com','hotmail.co.uk','outlook.com','live.com','msn.com','aol.com','icloud.com','me.com','mac.com','protonmail.com','proton.me','pm.me','gmx.com','gmx.net','gmx.de','mail.com','zoho.com','zohomail.com','yandex.com','yandex.ru','tutanota.com','tuta.io','hey.com','fastmail.com','comcast.net','att.net','sbcglobal.net','verizon.net','cox.net','charter.net','earthlink.net','qq.com','163.com','126.com','web.de','t-online.de','libero.it','orange.fr','free.fr','rediffmail.com','mailinator.com','guerrillamail.com','10minutemail.com','temp-mail.org','yopmail.com'];
    const hs = () => window.HydroSense;
    const card = e => e && e.currentTarget && e.currentTarget.closest('[data-hs-fit]');

    class Component extends DCLogic {
      state = { d: this.init(), m: this.init() };
      init() { return { done: false, msg: '', err: false, busy: false, note: '' }; }
      up(v, patch) {
        this.setState(s => ({ [v]: { ...s[v], ...patch } }));
      }
      view(v) {
        const s = this.state[v], up = p => this.up(v, p);
        const OR = '#f26b2a';
        return {
          submit: e => {
            if (e && e.preventDefault) e.preventDefault();
            if (s.busy) return;
            if (!hs()) { up({ msg: 'We could not save your details. Please email info@innovosens.com.', err: true }); return; }
            const root = card(e);
            if (root) root.querySelectorAll('[aria-invalid]').forEach(el => el.removeAttribute('aria-invalid'));
            const field = n => root && root.querySelector('[name="' + n + '"]');
            const val = n => { const el = field(n); return el ? String(el.value || '').trim() : ''; };
            const fail = (n, msg) => {
              const el = field(n);
              if (el) {
                el.setAttribute('aria-invalid', 'true');
                el.focus({ preventScroll: false });
              }
              up({ msg, err: true });
            };
            if (!val('organization')) { fail('organization', 'Please enter your company or organisation.'); return; }
            const designation = val('designation');
            if (!designation) { fail('designation', 'Please choose your designation.'); return; }
            if (designation === 'Other role') { fail('designation', 'Calls are for decision makers. Please share this page with your HSE, operations or company lead so they can book.'); return; }
            const crewCount = val('crewCount');
            if (!crewCount) { fail('crewCount', 'Please choose how many workers would take part.'); return; }
            const email = val('email').toLowerCase(), dom = email.split('@')[1] || '';
            if (!email || !/^[^\s@<>]+@[^\s@<>]+\.[^\s@<>]{2,}$/.test(email) || email.length > 255) { fail('email', 'Please enter a valid work email.'); return; }
            if (dom && BLOCKED.indexOf(dom) !== -1) { fail('email', 'Personal addresses like ' + dom + ' can\u2019t be used. Please enter your company or department email.'); return; }
            const phone = val('phone'), phoneDigits = phone.replace(/\D/g, '');
            if (!phone || !/^[+\d() .-]{7,30}$/.test(phone) || phoneDigits.length < 7 || /^\+?1?$/.test(phone.replace(/[\s().-]/g, ''))) { fail('phone', 'Please enter a valid phone number (at least 7 digits).'); return; }
            up({ busy: true, msg: 'Saving your details\u2026', err: false, note: '' });
            hs().fitSubmit(root).then(r => {
              if (r.ok) {
                const note = r.previewFallback ? 'Local preview: live verification/saving requires the production domain, so your scheduler is ready to test.' : '';
                up({ done: true, busy: false, msg: '', note });
                if (hs()) hs().openScheduler();
              } else {
                up({ busy: false, msg: r.message, err: true });
              }
            });
          },
          msg: s.msg, msgDisp: s.msg ? 'block' : 'none', msgColor: s.err ? OR : '#8d8a84',
          note: s.note, noteDisp: s.note ? 'block' : 'none',
          notDone: !s.done, done: s.done,
          reset: () => { this.setState({ [v]: this.init() }); if (hs()) hs().fitStepShown(1); },
          openScheduler: () => hs() ? hs().openScheduler() : window.open(CAL, '_blank', 'noopener')
        };
      }
      renderVals() { return { d: this.view('d'), m: this.view('m') }; }
    }
    return Component;
  }
});;
/* sections/s09.js */
/*
 * Section 09: Approach
 * Source: P09/Approach Section Desktop.dc.html + Approach Section Mobile.dc.html
 * The logic class is the export's own; lines marked "merge:" were added or changed for the merged page.
 */
DC.section('s09', {
  desktop: {
    props: {"autoplay":true,"cycleSeconds":4,"strike":true},
    logic: function (DCLogic, React) {
      class Component extends DCLogic {
        state = { active: 0, paused: false, cycle: 0 };

        P = [
          { name: 'Safety', tag: 'Prevent', color: '#35C6E3' },
          { name: 'Readiness', tag: 'Prepare', color: '#F2B53A' },
          { name: 'Recovery', tag: 'Restore', color: '#F47A2C' },
          { name: 'Resilience', tag: 'Sustain', color: '#EE4E2D' },
        ];

        next = () => this.setState(s => ({ active: (s.active + 1) % 4, cycle: s.cycle + 1 }));
        enter = i => () => this.setState({ active: i, paused: true });
        resume = () => this.setState(s => ({ paused: false, cycle: s.cycle + 1 }));

        bar(i, color) {
          const { active, paused, cycle } = this.state;
          if (i !== active) return null;
          const auto = this.props.autoplay ?? true;
          const secs = this.props.cycleSeconds ?? 4;
          const base = { position: 'absolute', inset: 0, background: color, transformOrigin: 'left center' };
          if (!auto || paused) return React.createElement('div', { key: 'static', style: base });
          return React.createElement('div', {
            key: `b${cycle}-${i}`,
            onAnimationEnd: this.next,
            style: { ...base, animation: `s09-pillarFill ${secs}s linear forwards` },
          });
        }

        row(i) {
          const on = this.state.active === i;
          const c = this.P[i].color;
          return {
            num: on ? c : '#5E6266',
            word: on ? c : '#5E6266',
            iconLine: on ? c : 'rgba(255,255,255,0.2)',
            iconBg: on ? c : 'transparent',
            iconInk: on ? '#0A0B0C' : '#C9CCCF',
            rot: on ? 'rotate(45deg)' : 'rotate(0deg)',
            rows: on ? '1fr' : '0fr',
            op: on ? 1 : 0,
            bar: this.bar(i, c),
          };
        }

        renderVals() {
          const a = this.state.active;
          const p = this.P[a];
          const seg = i => (i === a ? p.color : i < a ? 'rgba(242,241,238,0.55)' : 'rgba(242,241,238,0.18)');
          return {
            strike: this.props.strike ?? true,
            activeNum: '0' + (a + 1),
            activeName: p.name,
            activeTag: p.tag,
            activeColor: p.color,
            g0: a === 0 ? 0.5 : 0, g1: a === 1 ? 0.5 : 0, g2: a === 2 ? 0.5 : 0, g3: a === 3 ? 0.5 : 0,
            s0: seg(0), s1: seg(1), s2: seg(2), s3: seg(3),
            r0: this.row(0), r1: this.row(1), r2: this.row(2), r3: this.row(3),
            enter0: this.enter(0), enter1: this.enter(1), enter2: this.enter(2), enter3: this.enter(3),
            resume: this.resume,
          };
        }
      }
      return Component;
    }
  },
  mobile: {
    props: {"autoplay":true,"cycleSeconds":4,"strike":true},
    logic: function (DCLogic, React) {
      class Component extends DCLogic {
        state = { active: 0, paused: false, cycle: 0 };

        P = [
          { name: 'Safety', color: '#35C6E3' },
          { name: 'Readiness', color: '#F2B53A' },
          { name: 'Recovery', color: '#F47A2C' },
          { name: 'Resilience', color: '#EE4E2D' },
        ];

        next = () => this.setState(s => ({ active: (s.active + 1) % 4, cycle: s.cycle + 1 }));
        tap = i => () => this.setState({ active: i, paused: true });
        touchStart = e => { this.tx = e.touches[0].clientX; };
        touchEnd = e => {
          if (this.tx == null) return;
          const dx = e.changedTouches[0].clientX - this.tx;
          this.tx = null;
          if (Math.abs(dx) < 40) return;
          this.setState(s => ({ active: (s.active + (dx < 0 ? 1 : 3)) % 4, paused: true }));
        };

        bar(i, color) {
          const { active, paused, cycle } = this.state;
          if (i !== active) return null;
          const auto = this.props.autoplay ?? true;
          const secs = this.props.cycleSeconds ?? 4;
          const base = { position: 'absolute', inset: 0, background: color, transformOrigin: 'left center' };
          if (!auto || paused) return React.createElement('div', { key: 'static', style: base });
          return React.createElement('div', {
            key: `b${cycle}-${i}`,
            onAnimationEnd: this.next,
            style: { ...base, animation: `s09-pillarFill ${secs}s linear forwards` },
          });
        }

        row(i) {
          const on = this.state.active === i;
          const c = this.P[i].color;
          return {
            num: on ? c : '#5E6266',
            word: on ? c : '#5E6266',
            iconLine: on ? c : 'rgba(255,255,255,0.2)',
            iconBg: on ? c : 'transparent',
            iconInk: on ? '#0A0B0C' : '#C9CCCF',
            rot: on ? 'rotate(45deg)' : 'rotate(0deg)',
            rows: on ? '1fr' : '0fr',
            op: on ? 1 : 0,
            bar: this.bar(i, c),
          };
        }

        renderVals() {
          const a = this.state.active;
          const p = this.P[a];
          const seg = i => (i === a ? p.color : i < a ? 'rgba(242,241,238,0.55)' : 'rgba(242,241,238,0.18)');
          return {
            strike: this.props.strike ?? true,
            activeNum: '0' + (a + 1),
            activeName: p.name,
            activeColor: p.color,
            g0: a === 0 ? 0.5 : 0, g1: a === 1 ? 0.5 : 0, g2: a === 2 ? 0.5 : 0, g3: a === 3 ? 0.5 : 0,
            s0: seg(0), s1: seg(1), s2: seg(2), s3: seg(3),
            r0: this.row(0), r1: this.row(1), r2: this.row(2), r3: this.row(3),
            tap0: this.tap(0), tap1: this.tap(1), tap2: this.tap(2), tap3: this.tap(3),
            touchStart: this.touchStart, touchEnd: this.touchEnd,
          };
        }
      }
      return Component;
    }
  }
});;
/* sections/s10.js */
/*
 * Section 10: FAQ and footer
 * Source: P10_The footer/FAQ and Footer.dc.html
 * The logic class is the export's own; lines marked "merge:" were added or changed for the merged page.
 */
DC.section('s10', {
  props: {"allowMultiple":false,"showCta":true},
  logic: function (DCLogic, React) {
    const QA = [
      { q: 'What does this ask of a worker?',
        em: 'One patch before a selected shift or session, one photo after.',
        post: ' No daily wear, nothing to charge, no app to check in between. Frequency is set per person, not imposed on the whole crew.' },
      { q: 'Does it need a smartphone or any IT setup?',
        em: 'Only the app on one phone, to photograph the patch.',
        post: ' Nothing to install on your network, no hardware to buy, no integration work.' },
      { q: 'How accurate is it?',
        pre: 'Sweat is collected through a microfluidic channel and read against colorimetric sensors. ',
        em: 'Every reading is measured against that worker\u2019s own baseline,', post: ' not a crew average.' },
      { q: 'Is it safe on skin under PPE?',
        pre: 'It uses a ', em: 'dermatologically tested 3M adhesive',
        post: ' that meets ISO biocompatibility standards and stays comfortable through a full session. Full details are on our ',
        link: 'product safety page' },
      { q: 'Is the patch reusable?',
        em: 'No. One patch per session, then discarded.', post: ' Single use is what keeps the reading accurate.' },
      { q: 'What do you need from us to start?',
        em: 'A health and safety lead, a supervisor who can pick the shifts or tasks, and whoever signs off on workforce programs.',
        post: ' Procurement joins once the scope is agreed.' },
    ];

    // merge: desktop FAQ auto-advance (seconds per question); off for reduced-motion users
    const FAQ_SECONDS = 7;
    const FAQ_AUTO = !(window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches);

    class Component extends DCLogic {
      state = { d: [0], m: [0], dPause: false }; // merge: dPause
      toggle(key, i) {
        const multi = this.props.allowMultiple ?? false;
        this.setState(s => {
          const cur = s[key], has = cur.includes(i);
          return { [key]: has ? cur.filter(x => x !== i) : (multi ? [...cur, i] : [i]) };
        });
      }
      rows(key) {
        return QA.map((x, i) => {
          const o = this.state[key].includes(i);
          return { n: String(i + 1).padStart(2, '0'), q: x.q, pre: x.pre || '', em: x.em, post: x.post || '', link: x.link || '',
            open: o, rows: o ? '1fr' : '0fr', op: o ? 1 : 0, line: o ? 1 : 0, rot: o ? '45deg' : '0deg',
            qColor: o ? '#ffffff' : '#b3bac5', numColor: o ? '#2ec5ea' : '#6b7482',
            iconBg: o ? '#2ec5ea' : 'transparent', iconColor: o ? '#03202a' : '#c3c9d2', iconBorder: o ? '#2ec5ea' : 'rgba(255,255,255,0.16)',
            toggle: () => this.toggle(key, i),
            // merge: desktop — hover or click opens a question; the open one's line fills, then the next opens
            ...(key === 'd' ? {
              toggle: () => this.setState({ d: [i] }),
              hover: () => { if (!(this.state.d.length === 1 && this.state.d[0] === i)) this.setState({ d: [i] }); },
              // play state lives inside the shorthand: a separate animation-play-state
              // would be reset whenever the shorthand is applied to a newly opened row
              anim: o && FAQ_AUTO ? 's10-faqFill ' + FAQ_SECONDS + 's linear both ' + (this.state.dPause ? 'paused' : 'running') : 'none',
              done: () => this.setState({ d: [(i + 1) % QA.length] }),
            } : {}) };
        });
      }
      renderVals() {
        return { dq: this.rows('d'), mq: this.rows('m'),
          dEnter: () => this.setState({ dPause: true }), dLeave: () => this.setState({ dPause: false }), // merge: pause while hovering the list
          showCta: this.props.showCta ?? true };
      }
    }
    return Component;
  }
});;
/* site.js */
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
})();;