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
})();
