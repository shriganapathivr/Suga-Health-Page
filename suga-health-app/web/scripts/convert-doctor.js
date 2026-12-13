// Converts the approved doctor pages (dc-lite templates) into React files, without retyping any markup:
//   <page>.view.jsx  the page's template as JSX (same elements, classes, inline styles and text)
//   <page>.css       the page's own stylesheet
//   <page>.logic.js  the page's original Component class, reading data from the API-backed SugaLink
// Usage: node scripts/convert-doctor.js <folder with the doctor pages>
import fs from 'node:fs';
import path from 'node:path';
import { parseDocument } from 'htmlparser2';

const SRC = path.resolve(process.argv[2] || '../../suga-health-connected/doctor');
const OUT = path.resolve('src/doctor/pages');
const PAGES = ['index', 'requests', 'patients', 'prescriptions', 'messages'];
const ROUTES = { index: '/doctor', requests: '/doctor/requests', patients: '/doctor/patients', prescriptions: '/doctor/prescriptions', messages: '/doctor/messages', login: '/doctor/login' };

const HOLE = /\{\{\s*([^}]+?)\s*\}\}/g;
const WHOLE = /^\s*\{\{\s*([^}]+?)\s*\}\}\s*$/;
const BOOL = new Set(['disabled', 'checked', 'hidden', 'selected', 'readonly', 'required']);
const ATTR = {
  class: 'className', for: 'htmlFor', tabindex: 'tabIndex', readonly: 'readOnly', maxlength: 'maxLength', minlength: 'minLength',
  autocomplete: 'autoComplete', autofocus: 'autoFocus', inputmode: 'inputMode', enterkeyhint: 'enterKeyHint', spellcheck: 'spellCheck',
  colspan: 'colSpan', rowspan: 'rowSpan', crossorigin: 'crossOrigin', srcset: 'srcSet', novalidate: 'noValidate', enctype: 'encType',
  autocapitalize: 'autoCapitalize', autocorrect: 'autoCorrect', 'accept-charset': 'acceptCharset', 'http-equiv': 'httpEquiv',
  frameborder: 'frameBorder', allowfullscreen: 'allowFullScreen', datetime: 'dateTime', viewbox: 'viewBox', referrerpolicy: 'referrerPolicy'
};
const EVENTS = {
  click: 'onClick', input: 'onInput', change: 'onChange', submit: 'onSubmit', keydown: 'onKeyDown', keyup: 'onKeyUp', keypress: 'onKeyPress',
  focus: 'onFocus', blur: 'onBlur', mouseenter: 'onMouseEnter', mouseleave: 'onMouseLeave', mousedown: 'onMouseDown', scroll: 'onScroll'
};
const VOID = new Set(['area', 'base', 'br', 'col', 'embed', 'hr', 'img', 'input', 'link', 'meta', 'source', 'track', 'wbr']);
const NO_TEXT = new Set(['table', 'thead', 'tbody', 'tfoot', 'tr', 'colgroup', 'select', 'optgroup', 'svg', 'g', 'defs', 'clipPath', 'clippath', 'ul', 'ol']);
const SVG_TAGS = new Set(['svg', 'path', 'g', 'circle', 'rect', 'line', 'polyline', 'polygon', 'ellipse', 'defs', 'clippath', 'lineargradient', 'stop', 'use', 'text', 'tspan', 'mask', 'symbol']);
const SVG_CASE = { clippath: 'clipPath', lineargradient: 'linearGradient', radialgradient: 'radialGradient' };

const camel = (s) => s.replace(/-([a-z])/g, (_, c) => c.toUpperCase());

// Template expression -> JS. Names bound by an enclosing loop are local; everything else comes from `v`.
function expr(e, scope) {
  e = e.trim();
  if (/^(true|false|null)$/.test(e) || /^-?\d+(\.\d+)?$/.test(e)) return e;
  if (/^(['"]).*\1$/.test(e)) return JSON.stringify(e.slice(1, -1));
  const parts = e.split('.');
  const root = scope.includes(parts[0]) ? parts[0] : 'v.' + parts[0];
  return [root, ...parts.slice(1)].join('?.');
}
const strOf = (js) => `(${js} ?? '')`;
// "a {{x}} b" -> `a ${x} b`
function interp(raw, scope) {
  if (!raw.includes('{{')) return JSON.stringify(raw);
  const out = raw.replace(/`/g, '\\`').replace(/\$\{/g, '\\${').replace(HOLE, (_, e) => '${' + strOf(expr(e, scope)) + '}');
  return '`' + out + '`';
}
function link(raw, scope) {
  // doctor page links become app routes: "messages.html?patient=x" -> "/doctor/messages?patient=x"
  const m = /^([a-z]+)\.html(.*)$/.exec(raw);
  if (m && ROUTES[m[1]]) raw = ROUTES[m[1]] + m[2];
  return interp(raw, scope);
}
function styleObj(raw, scope) {
  const props = [];
  for (const decl of raw.split(/;(?![^(]*\))/)) {
    const i = decl.indexOf(':');
    if (i < 0) continue;
    const name = decl.slice(0, i).trim();
    const val = decl.slice(i + 1).trim();
    if (!name) continue;
    let key;
    if (name.startsWith('--')) key = JSON.stringify(name);
    else if (name.startsWith('-ms-')) key = camel(name.slice(1));
    else if (name.startsWith('-')) key = camel(name.slice(1)).replace(/^./, (c) => c.toUpperCase());
    else key = camel(name);
    props.push(`${key}: ${interp(val, scope)}`);
  }
  return '{{ ' + props.join(', ') + ' }}';
}

function attrs(el, scope, tag) {
  const a = el.attribs;
  const out = [];
  const hasHandler = Object.keys(a).some((k) => /^on(input|change)$/i.test(k));
  const svg = SVG_TAGS.has(tag.toLowerCase());
  for (const [rawName, raw] of Object.entries(a)) {
    const name = rawName.toLowerCase();
    if (name.startsWith('hint-') || name === 'data-for' || name === 'data-as') continue;
    const whole = raw.match(WHOLE);
    if (name.startsWith('on') && name.length > 2) {
      if (whole) {
        let ev = EVENTS[name.slice(2)];
        if (!ev) throw new Error('Unknown event ' + name);
        // dc-lite treated onchange on text fields as "input"; React's onChange is exactly that.
        if (ev === 'onInput' && (tag === 'input' || tag === 'textarea')) ev = 'onChange';
        out.push(`${ev}={${expr(whole[1], scope)}}`);
      }
      continue;
    }
    if (name === 'ref') { if (whole) out.push(`ref={${expr(whole[1], scope)}}`); continue; }
    if (name === 'style') { out.push(`style=${styleObj(raw, scope)}`); continue; }
    let jsx = ATTR[name] || name;
    if (svg && !name.startsWith('data-') && !name.startsWith('aria-')) jsx = ATTR[name] || camel(rawName.replace(/:/g, '-'));
    if (name === 'value' && tag !== 'option' && tag !== 'button') jsx = hasHandler ? 'value' : 'defaultValue';
    if (name === 'checked') jsx = hasHandler ? 'checked' : 'defaultChecked';
    if (name === 'selected' && tag === 'option') { if (whole) out.push(`data-sel={!!${expr(whole[1], scope)}}`); else out.push('data-sel={true}'); continue; }
    if (BOOL.has(name)) {
      if (whole) out.push(`${jsx}={!!${expr(whole[1], scope)}}`);
      else out.push(jsx);
      continue;
    }
    if (whole) {
      const js = expr(whole[1], scope);
      out.push(`${jsx}={${name === 'value' ? strOf(js) : js}}`);
    } else if (name === 'src' && !/^(https?:|data:|\/)/.test(raw)) {
      out.push(`src={${interp('/doctor/' + raw.replace(/^\.\//, ''), scope)}}`);
    } else if (name === 'href') {
      out.push(`href={${link(raw, scope)}}`);
    } else {
      out.push(`${jsx}={${interp(raw, scope)}}`);
    }
  }
  return out.length ? ' ' + out.join(' ') : '';
}

let keyN = 0;
function nodes(list, scope, parentTag, pre) {
  return list.map((n) => node(n, scope, parentTag, pre)).join('');
}
function node(n, scope, parentTag, pre) {
  if (n.type === 'comment' || n.type === 'directive') return '';
  if (n.type === 'text') {
    let t = n.data;
    if (!pre) t = t.replace(/\s+/g, ' ');
    if (!t.trim() && (NO_TEXT.has(parentTag) || SVG_TAGS.has(parentTag))) return '';
    if (!t) return '';
    // keep the text exactly, including the spaces HTML would show between inline elements
    const parts = [];
    let last = 0;
    t.replace(HOLE, (m, e, i) => {
      if (i > last) parts.push(`{${JSON.stringify(t.slice(last, i))}}`);
      parts.push(`{${expr(e, scope)}}`);
      last = i + m.length;
    });
    if (last < t.length) parts.push(`{${JSON.stringify(t.slice(last))}}`);
    return parts.join('');
  }
  if (n.type !== 'tag' && n.type !== 'script' && n.type !== 'style') return '';
  const tag = n.name;
  const lower = tag.toLowerCase();
  if (lower === 'helmet' || lower === 'script' || lower === 'style') return '';
  if (lower === 'sc-for') {
    const list = expr(String(n.attribs.list || '').replace(/^\s*\{\{|\}\}\s*$/g, ''), scope);
    const as = n.attribs.as || 'item';
    return `{(${list} || []).map((${as}, $index) => <Fragment key={${++keyN} + '-' + $index}>${nodes(n.children, [...scope, as, '$index'], parentTag, pre)}</Fragment>)}`;
  }
  if (lower === 'sc-if') {
    const cond = expr(String(n.attribs.value || '').replace(/^\s*\{\{|\}\}\s*$/g, ''), scope);
    return `{${cond} ? <>${nodes(n.children, scope, parentTag, pre)}</> : null}`;
  }
  const outTag = SVG_CASE[lower] || lower;
  if (n.attribs['data-for']) {
    const list = expr(n.attribs['data-for'].replace(/^\s*\{\{|\}\}\s*$/g, ''), scope);
    const as = n.attribs['data-as'] || 'item';
    const inner = { ...n, attribs: { ...n.attribs } };
    delete inner.attribs['data-for'];
    const s2 = [...scope, as, '$index'];
    return `{(${list} || []).map((${as}, $index) => ${element(inner, outTag, s2, `key={$index}`, pre)})}`;
  }
  return element(n, outTag, scope, '', pre);
}
function element(n, tag, scope, extra, pre) {
  const a = attrs(n, scope, tag) + (extra ? ' ' + extra : '');
  if (VOID.has(tag)) return `<${tag}${a} />`;
  if (tag === 'textarea') {
    // a textarea's text is its value
    const text = n.children.map((c) => c.data || '').join('');
    const hasValue = Object.keys(n.attribs).some((k) => k.toLowerCase() === 'value');
    const extraVal = !hasValue && text.trim() ? ` defaultValue={${interp(text, scope)}}` : '';
    return `<textarea${a}${extraVal} />`;
  }
  const kids = nodes(n.children, scope, tag, pre || tag === 'pre');
  const t = tag === 'select' ? 'DSelect' : tag;
  return kids ? `<${t}${a}>${kids}</${t}>` : `<${t}${a} />`;
}

// ---------------------------------------------------------------- per page
fs.mkdirSync(OUT, { recursive: true });
for (const page of PAGES) {
  const html = fs.readFileSync(path.join(SRC, page + '.html'), 'utf8');
  const tpl = html.slice(html.indexOf('<x-dc>') + 6, html.lastIndexOf('</x-dc>'));
  const doc = parseDocument(tpl, { lowerCaseAttributeNames: false, lowerCaseTags: false, recognizeSelfClosing: true });

  // stylesheet: every <style> inside <helmet>
  const css = [...tpl.matchAll(/<style[^>]*>([\s\S]*?)<\/style>/g)].map((m) => m[1].trim()).join('\n');
  fs.writeFileSync(path.join(OUT, page + '.css'), css + '\n');
  const fonts = [...tpl.matchAll(/<link[^>]+href="(https:\/\/fonts\.googleapis\.com\/css2[^"]+)"/g)].map((m) => m[1].replace(/&amp;/g, '&'));

  keyN = 0;
  const body = nodes(doc.children, [], 'div', false);
  const view = `// Generated by scripts/convert-doctor.js from the approved ${page}.html. Do not edit by hand.
import { Fragment } from 'react';
import DSelect from '../DSelect.jsx';

export const fonts = ${JSON.stringify(fonts)};

export default function View({ v }) {
  return (<div className="dc-root">${body}</div>);
}
`;
  fs.writeFileSync(path.join(OUT, page + '.view.jsx'), view);

  // logic: the page's Component class, unchanged apart from where its data comes from
  let logic = html.slice(html.indexOf('>', html.indexOf('data-dc-script')) + 1, html.lastIndexOf('</script>'));
  logic = logic
    .replace(/window\.addEventListener\('suga_link_updated',\s*function\s*\(\)\s*\{\s*self\.forceUpdate\(\);\s*\}\);/g, 'self.__listen();')
    // location.href = 'index.html?patient=' + x;  ->  nav('/doctor?patient=' + x);
    .replace(/location\.href\s*=\s*([^;]+);/g, (m, rhs) => 'nav(' + rhs.replace(/^'([a-z]+)\.html/, (mm, p) => {
      if (!ROUTES[p]) throw new Error('route ' + p);
      return "'" + ROUTES[p];
    }) + ');');
  if (/location\.href\s*=|SugaStaffAuth|localStorage/.test(logic)) throw new Error(page + ': logic still uses browser-only navigation/storage');
  const out = `// Generated by scripts/convert-doctor.js from the approved ${page}.html (the page's own logic).
// Data comes from the API through SugaLink. Do not edit by hand; change the converter or the source page.
/* eslint-disable */
import { DCLogic } from '../dc.js';
import { SugaLink } from '../link.js';
import { nav } from '../nav.js';
${logic.trim()}

export default Component;
`;
  fs.writeFileSync(path.join(OUT, page + '.logic.js'), out);
  console.log(page, 'view', view.length, 'css', css.length, 'logic', out.length);
}
