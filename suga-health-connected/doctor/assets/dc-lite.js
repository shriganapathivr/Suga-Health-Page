/* dc-lite.js: a small standalone renderer for the Suga.Health mockup pages.
   It reads the <x-dc> template on the page and the Component class in the
   <script type="text/x-dc"> block, then renders it with plain DOM, so the pages open
   straight from a folder without the design editor. */
(function () {
  'use strict';

  var hideStyle = document.createElement('style');
  hideStyle.textContent = 'x-dc{display:none}';
  document.head.appendChild(hideStyle);

  function DCLogic(props) {
    this.props = props || {};
    this.state = {};
  }
  DCLogic.prototype.setState = function (patch) {
    var next = typeof patch === 'function' ? patch(this.state, this.props) : patch;
    this.state = Object.assign({}, this.state, next);
    if (this.__schedule) this.__schedule();
  };
  DCLogic.prototype.forceUpdate = function () {
    if (this.__schedule) this.__schedule();
  };

  var HOLE = /\{\{\s*([^}]+?)\s*\}\}/g;
  var WHOLE = /^\s*\{\{\s*([^}]+?)\s*\}\}\s*$/;
  var BOOL_ATTRS = { disabled: 1, checked: 1, hidden: 1, selected: 1, readonly: 1, required: 1 };

  function resolve(expr, scope) {
    expr = expr.trim();
    if (expr === 'true') return true;
    if (expr === 'false') return false;
    if (expr === 'null') return null;
    if (/^-?\d+(\.\d+)?$/.test(expr)) return Number(expr);
    if (/^(['"]).*\1$/.test(expr)) return expr.slice(1, -1);
    var parts = expr.split('.');
    var v = scope;
    for (var i = 0; i < parts.length; i++) {
      if (v == null) return undefined;
      v = v[parts[i]];
    }
    return v;
  }

  function interp(str, scope) {
    return str.replace(HOLE, function (_, e) {
      var v = resolve(e, scope);
      return v == null ? '' : String(v);
    });
  }

  function renderNodes(nodes, scope, refs, out) {
    for (var i = 0; i < nodes.length; i++) renderNode(nodes[i], scope, refs, out);
  }

  function renderNode(node, scope, refs, out) {
    if (node.nodeType === 3) {
      out.appendChild(document.createTextNode(interp(node.nodeValue, scope)));
      return;
    }
    if (node.nodeType !== 1) return;
    var tag = node.tagName.toLowerCase();

    if (tag === 'sc-for') {
      var list = resolve((node.getAttribute('list') || '').replace(/^\s*\{\{|\}\}\s*$/g, ''), scope) || [];
      var as = node.getAttribute('as') || 'item';
      list.forEach(function (item, idx) {
        var s = Object.create(scope);
        s[as] = item;
        s.$index = idx;
        renderNodes(node.childNodes, s, refs, out);
      });
      return;
    }
    if (tag === 'sc-if') {
      var cond = resolve((node.getAttribute('value') || '').replace(/^\s*\{\{|\}\}\s*$/g, ''), scope);
      if (cond) renderNodes(node.childNodes, scope, refs, out);
      return;
    }
    if (node.hasAttribute('data-for')) {
      var rows = resolve(node.getAttribute('data-for').replace(/^\s*\{\{|\}\}\s*$/g, ''), scope) || [];
      var rAs = node.getAttribute('data-as') || 'item';
      rows.forEach(function (item, idx) {
        var s2 = Object.create(scope);
        s2[rAs] = item;
        s2.$index = idx;
        out.appendChild(buildElement(node, s2, refs, true));
      });
      return;
    }
    out.appendChild(buildElement(node, scope, refs, false));
  }

  var SVG_NS = 'http://www.w3.org/2000/svg';
  function buildElement(node, scope, refs, skipFor) {
    var el = node.namespaceURI === SVG_NS
      ? document.createElementNS(SVG_NS, node.localName)
      : document.createElement(node.tagName.toLowerCase());
    var attrs = node.attributes;
    for (var i = 0; i < attrs.length; i++) {
      var name = attrs[i].name;
      var raw = attrs[i].value;
      if (name.indexOf('hint-') === 0) continue;
      if (skipFor && (name === 'data-for' || name === 'data-as')) continue;
      var whole = raw.match(WHOLE);
      if (name.length > 2 && name.indexOf('on') === 0) {
        var fn = whole ? resolve(whole[1], scope) : null;
        if (typeof fn === 'function') {
          var ev = name.slice(2);
          if (ev === 'change' && (el.tagName === 'INPUT' || el.tagName === 'TEXTAREA')) ev = 'input';
          el.addEventListener(ev, fn);
        }
        continue;
      }
      if (name === 'ref') {
        var rf = whole ? resolve(whole[1], scope) : null;
        if (typeof rf === 'function') refs.push({ fn: rf, el: el });
        continue;
      }
      if (whole) {
        var v = resolve(whole[1], scope);
        if (BOOL_ATTRS[name]) {
          if (v) el.setAttribute(name, '');
          continue;
        }
        if (name === 'value') {
          el.__value = v == null ? '' : String(v);
          el.setAttribute('value', el.__value);
          continue;
        }
        if (v == null) continue;
        el.setAttribute(name, String(v));
      } else {
        el.setAttribute(name, raw.indexOf('{{') >= 0 ? interp(raw, scope) : raw);
      }
    }
    var kids = node.tagName.toLowerCase() === 'template' ? node.content.childNodes : node.childNodes;
    var frag = document.createDocumentFragment();
    renderNodes(kids, scope, refs, frag);
    el.appendChild(frag);
    if (el.__value !== undefined) el.value = el.__value;
    return el;
  }

  function boot() {
    var host = document.querySelector('x-dc');
    var script = document.querySelector('script[data-dc-script]');
    if (!host || !script) return;

    var tpl = document.createElement('template');
    tpl.innerHTML = host.innerHTML;
    var helmet = tpl.content.querySelector('helmet');
    if (helmet) {
      Array.prototype.slice.call(helmet.children).forEach(function (c) {
        var copy = document.createElement(c.tagName.toLowerCase());
        Array.prototype.forEach.call(c.attributes, function (a) { copy.setAttribute(a.name, a.value); });
        copy.textContent = c.textContent;
        document.head.appendChild(copy);
      });
      helmet.parentNode.removeChild(helmet);
    }

    var Component = new Function('DCLogic', script.textContent + '\n;return Component;')(DCLogic);
    var inst = new Component({});
    var root = document.createElement('div');
    root.className = 'dc-root';
    host.parentNode.insertBefore(root, host);
    host.parentNode.removeChild(host);
    hideStyle.parentNode.removeChild(hideStyle);

    var mounted = false;
    var pending = false;
    function render() {
      pending = false;
      var active = document.activeElement;
      var focusId = active && active.id ? active.id : null;
      var selStart = null;
      try { selStart = active && active.selectionStart; } catch (e) { selStart = null; }
      var refs = [];
      var vals = Object.assign({}, window.DC_SHARED ? window.DC_SHARED() : {}, inst.renderVals ? inst.renderVals() : {});
      var frag = document.createDocumentFragment();
      renderNodes(tpl.content.childNodes, vals, refs, frag);
      root.replaceChildren(frag);
      refs.forEach(function (r) { r.fn(r.el); });
      if (focusId) {
        var f = document.getElementById(focusId);
        if (f) {
          f.focus();
          if (selStart != null && f.setSelectionRange) { try { f.setSelectionRange(selStart, selStart); } catch (e) {} }
        }
      }
      if (!mounted) { mounted = true; if (inst.componentDidMount) inst.componentDidMount(); }
      else if (inst.componentDidUpdate) inst.componentDidUpdate();
    }
    window.DC_REFRESH = function () { inst.__schedule(); };
    inst.__schedule = function () {
      if (pending) return;
      pending = true;
      Promise.resolve().then(render);
    };
    render();
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot);
  else boot();
})();
