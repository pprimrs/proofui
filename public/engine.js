/* ProofUI engine: tiny HTML/CSS parser + 12 accessibility checks + auto-fix.
   Runs in the browser and in Node (no dependencies). Checks are heuristics ("candidate" results). */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.ProofEngine = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  /* ---------------- HTML parser ---------------- */
  var VOID = new Set('area base br col embed hr img input link meta source track wbr'.split(' '));
  var RAW = new Set(['script', 'style']);
  function parseAttrs(s) {
    var a = {}, re = /([^\s=\/"'<>]+)(?:\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s"'>]+)))?/g, m;
    while ((m = re.exec(s))) a[m[1].toLowerCase()] = m[2] !== undefined ? m[2] : m[3] !== undefined ? m[3] : m[4] !== undefined ? m[4] : '';
    return a;
  }
  function decode(t) {
    return t.replace(/&nbsp;/g, ' ').replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&#39;/g, "'");
  }
  function parse(src) {
    var rootN = { type: 'root', tag: '#root', children: [], attrs: {}, id: 0 };
    var id = 1, all = [rootN], stack = [rootN], lower = src.toLowerCase();
    var re = /<!--[\s\S]*?-->|<!doctype[^>]*>|<(\/?)([a-zA-Z][\w:-]*)((?:"[^"]*"|'[^']*'|[^'">])*)>/gi;
    var last = 0, m;
    function addText(t) {
      if (!t) return;
      var p = stack[stack.length - 1];
      p.children.push({ type: 'text', text: decode(t), parent: p });
    }
    while ((m = re.exec(src))) {
      addText(src.slice(last, m.index));
      last = re.lastIndex;
      if (m[2] === undefined) continue;
      var tag = m[2].toLowerCase();
      if (m[1]) {
        for (var i = stack.length - 1; i > 0; i--) {
          if (stack[i].tag === tag) { stack[i].end = m.index; stack[i].closeEnd = re.lastIndex; stack.length = i; break; }
        }
        continue;
      }
      var selfClose = /\/\s*$/.test(m[3]);
      var el = { type: 'el', tag: tag, attrs: parseAttrs(m[3].replace(/\/\s*$/, '')), children: [], parent: stack[stack.length - 1],
        start: m.index, openEnd: re.lastIndex, nameEnd: m.index + 1 + m[2].length, id: id++ };
      el.parent.children.push(el); all.push(el);
      if (VOID.has(tag) || selfClose) continue;
      if (RAW.has(tag)) {
        var close = lower.indexOf('</' + tag, re.lastIndex);
        var endIdx = close < 0 ? src.length : close;
        el.rawText = src.slice(re.lastIndex, endIdx);
        re.lastIndex = endIdx; last = endIdx;
        stack.push(el);
        continue;
      }
      stack.push(el);
    }
    addText(src.slice(last));
    return { root: rootN, all: all, src: src };
  }

  /* ---------------- colors ---------------- */
  var NAMED = { black: '#000000', white: '#ffffff', red: '#ff0000', green: '#008000', blue: '#0000ff', gray: '#808080', grey: '#808080',
    silver: '#c0c0c0', yellow: '#ffff00', orange: '#ffa500', purple: '#800080', navy: '#000080', teal: '#008080', lightgray: '#d3d3d3',
    lightgrey: '#d3d3d3', darkgray: '#a9a9a9', pink: '#ffc0cb', maroon: '#800000', lime: '#00ff00', aqua: '#00ffff', fuchsia: '#ff00ff', whitesmoke: '#f5f5f5' };
  function parseColor(s) {
    if (!s) return null;
    s = String(s).trim().toLowerCase().replace(/!important/, '').trim();
    if (s === 'transparent') return [0, 0, 0, 0];
    if (NAMED[s]) s = NAMED[s];
    var m;
    if ((m = /^#([0-9a-f]{3,8})$/.exec(s))) {
      var h = m[1];
      if (h.length === 3 || h.length === 4) h = h.split('').map(function (c) { return c + c; }).join('');
      if (h.length === 6) h += 'ff';
      if (h.length !== 8) return null;
      return [parseInt(h.slice(0, 2), 16), parseInt(h.slice(2, 4), 16), parseInt(h.slice(4, 6), 16), parseInt(h.slice(6, 8), 16) / 255];
    }
    if ((m = /^rgba?\(([^)]+)\)$/.exec(s))) {
      var p = m[1].split(/[\s,\/]+/).filter(Boolean).map(function (x) { return x.indexOf('%') > -1 ? parseFloat(x) * 2.55 : parseFloat(x); });
      if (p.length < 3 || p.some(isNaN)) return null;
      var a = p.length > 3 ? (m[1].indexOf('%', m[1].lastIndexOf(',')) > -1 ? p[3] / 255 : p[3]) : 1;
      return [Math.round(p[0]), Math.round(p[1]), Math.round(p[2]), a];
    }
    if ((m = /^hsla?\(([^)]+)\)$/.exec(s))) {
      var q = m[1].split(/[\s,\/]+/).filter(Boolean).map(parseFloat);
      if (q.length < 3 || q.some(isNaN)) return null;
      var hh = ((q[0] % 360) + 360) % 360 / 360, ss = q[1] / 100, ll = q[2] / 100;
      var f = function (n) { var k = (n + hh * 12) % 12; return ll - ss * Math.min(ll, 1 - ll) * Math.max(-1, Math.min(k - 3, 9 - k, 1)); };
      return [Math.round(f(0) * 255), Math.round(f(8) * 255), Math.round(f(4) * 255), q.length > 3 ? q[3] : 1];
    }
    return null;
  }
  function toHex(c) { return '#' + [0, 1, 2].map(function (i) { return Math.max(0, Math.min(255, Math.round(c[i]))).toString(16).padStart(2, '0'); }).join('').toUpperCase(); }
  function lum(c) {
    var l = [c[0], c[1], c[2]].map(function (v) { v /= 255; return v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4); });
    return 0.2126 * l[0] + 0.7152 * l[1] + 0.0722 * l[2];
  }
  function ratio(a, b) { var x = lum(a), y = lum(b), hi = Math.max(x, y), lo = Math.min(x, y); return (hi + 0.05) / (lo + 0.05); }
  function blend(top, bottom) { var a = top[3]; return [top[0] * a + bottom[0] * (1 - a), top[1] * a + bottom[1] * (1 - a), top[2] * a + bottom[2] * (1 - a), 1]; }
  function mix(a, b, t) { return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t, 1]; }
  function fixColor(fg, bg, req) {
    var targets = [[0, 0, 0, 1], [255, 255, 255, 1]];
    targets.sort(function (x, y) { return ratio(y, bg) - ratio(x, bg); });
    var t = targets[0];
    for (var i = 0; i <= 50; i++) { var c = mix(fg, t, i / 50); if (ratio(c, bg) >= req) return c; }
    return t;
  }

  /* ---------------- CSS ---------------- */
  function parseDecls(body) {
    var out = {}, re = /([\w-]+)\s*:\s*((?:[^;()]|\([^)]*\))*)/g, m;
    while ((m = re.exec(body))) {
      var v = m[2].trim(), imp = /!important/i.test(v);
      v = v.replace(/\s*!important/i, '').trim();
      var p = m[1].toLowerCase();
      if (out[p] && out[p].imp && !imp) continue;
      out[p] = { v: v, imp: imp };
    }
    return out;
  }
  function parseChain(sel) {
    if (/[:*+~]/.test(sel.replace(/\[[^\]]*\]/g, ''))) return null;
    var parts = sel.trim().split(/\s*>\s*|\s+/), chain = [];
    for (var i = 0; i < parts.length; i++) {
      var m = /^([a-zA-Z][\w-]*)?((?:[#.][\w-]+|\[[^\]]+\])*)$/.exec(parts[i]);
      if (!m) return null;
      var c = { tag: m[1] ? m[1].toLowerCase() : null, id: null, classes: [], attrs: [] }, r = /([#.])([\w-]+)|\[([^\]=~|^$*]+)(?:[~|^$*]?=["']?([^"'\]]*)["']?)?\]/g, x;
      while ((x = r.exec(m[2]))) {
        if (x[1] === '#') c.id = x[2]; else if (x[1] === '.') c.classes.push(x[2]); else c.attrs.push([x[3].toLowerCase(), x[4]]);
      }
      chain.push(c);
    }
    return chain;
  }
  function specificity(chain) {
    var a = 0, b = 0, c = 0;
    chain.forEach(function (x) { if (x.id) a++; b += x.classes.length + x.attrs.length; if (x.tag) c++; });
    return a * 10000 + b * 100 + c;
  }
  function parseCss(css) {
    css = css.replace(/\/\*[\s\S]*?\*\//g, '');
    var rules = [], hasMedia = false, order = 0, p = 0;
    while (p < css.length) {
      var o = css.indexOf('{', p); if (o < 0) break;
      var sel = css.slice(p, o).trim(), depth = 1, q = o + 1;
      while (q < css.length && depth) { var ch = css[q]; if (ch === '{') depth++; else if (ch === '}') depth--; q++; }
      var body = css.slice(o + 1, q - 1); p = q;
      if (sel[0] === '@') { if (/^@media/i.test(sel)) hasMedia = true; continue; }
      sel.split(',').forEach(function (s) {
        var t = s.trim(); if (!t) return;
        var chain = parseChain(t); if (!chain) return;
        rules.push({ sel: t, chain: chain, spec: specificity(chain), order: order++, decls: parseDecls(body) });
      });
    }
    return { rules: rules, hasMedia: hasMedia };
  }
  function matchCompound(el, c) {
    if (c.tag && c.tag !== el.tag) return false;
    if (c.id && el.attrs.id !== c.id) return false;
    if (c.classes.length) { var cl = (el.attrs['class'] || '').split(/\s+/); for (var i = 0; i < c.classes.length; i++) if (cl.indexOf(c.classes[i]) < 0) return false; }
    for (var j = 0; j < c.attrs.length; j++) { var a = c.attrs[j]; if (!(a[0] in el.attrs)) return false; if (a[1] !== undefined && el.attrs[a[0]] !== a[1]) return false; }
    return true;
  }
  function matchChain(el, chain) {
    var i = chain.length - 1;
    if (!matchCompound(el, chain[i])) return false;
    var cur = el.parent; i--;
    while (i >= 0) {
      while (cur && cur.type === 'el' && !matchCompound(cur, chain[i])) cur = cur.parent;
      if (!cur || cur.type !== 'el') return false;
      cur = cur.parent; i--;
    }
    return true;
  }

  /* ---------------- document model ---------------- */
  function buildDoc(html, extraCss) {
    var doc = parse(html);
    var css = (extraCss || '');
    doc.all.forEach(function (n) { if (n.tag === 'style' && n.rawText) css += '\n' + n.rawText; });
    var sheet = parseCss(css);
    doc.rules = sheet.rules; doc.hasMedia = sheet.hasMedia;
    doc.els = doc.all.filter(function (n) { return n.type === 'el'; });
    doc.isDoc = /<html[\s>]|<head[\s>]/i.test(html);
    doc.labelFor = {};
    doc.els.forEach(function (e) { if (e.tag === 'label' && e.attrs['for']) doc.labelFor[e.attrs['for']] = e; });
    return doc;
  }
  var UA_SIZE = { h1: 32, h2: 24, h3: 18.72, h4: 16, h5: 13.28, h6: 10.72, small: 13.33, button: 13.33, input: 13.33, select: 13.33, textarea: 13.33 };
  function declared(doc, el) {
    if (el._d) return el._d;
    var list = [];
    doc.rules.forEach(function (r) { if (matchChain(el, r.chain)) list.push(r); });
    list.sort(function (a, b) { return a.spec - b.spec || a.order - b.order; });
    var d = {};
    function apply(decls, inlineBoost) {
      Object.keys(decls).forEach(function (k) {
        var x = decls[k];
        if (d[k] && d[k].imp && !x.imp) return;
        d[k] = x;
      });
    }
    list.forEach(function (r) { apply(r.decls); });
    if (el.attrs.style) apply(parseDecls(el.attrs.style));
    el._d = d; return d;
  }
  function dv(doc, el, prop) { var x = declared(doc, el)[prop]; return x ? x.v : null; }
  function len(v, base) {
    if (v == null) return null;
    v = String(v).trim();
    var m = /^(-?[\d.]+)(px|rem|em|pt|vh|vw|%)?$/.exec(v);
    if (!m) return null;
    var n = parseFloat(m[1]), u = m[2];
    if (!u) return n === 0 ? 0 : null;
    if (u === 'px') return n; if (u === 'rem') return n * 16; if (u === 'em') return n * (base || 16); if (u === 'pt') return n * 4 / 3;
    return null;
  }
  function fontSize(doc, el) {
    if (el._fs != null) return el._fs;
    var parent = el.parent && el.parent.type === 'el' ? fontSize(doc, el.parent) : 16;
    var v = dv(doc, el, 'font-size'), out = null;
    if (v) {
      if (/%$/.test(v)) out = parent * parseFloat(v) / 100;
      else out = len(v, parent);
      var kw = { 'x-small': 10, small: 13, medium: 16, large: 18, 'x-large': 24, smaller: parent * 0.83, larger: parent * 1.2 }[v];
      if (kw) out = kw;
    }
    if (out == null) out = UA_SIZE[el.tag] ? (/^h\d$|^small$/.test(el.tag) ? (el.tag === 'small' ? parent * 0.83 : UA_SIZE[el.tag]) : UA_SIZE[el.tag]) : parent;
    el._fs = out; return out;
  }
  function fontWeight(doc, el) {
    var v = dv(doc, el, 'font-weight');
    if (v) { if (v === 'bold') return 700; if (v === 'normal') return 400; var n = parseInt(v, 10); if (!isNaN(n)) return n; }
    if (/^(h[1-6]|b|strong|th)$/.test(el.tag)) return 700;
    return el.parent && el.parent.type === 'el' ? fontWeight(doc, el.parent) : 400;
  }
  function textColor(doc, el) {
    var v = dv(doc, el, 'color');
    if (v) { var c = parseColor(v); if (c) return c; if (!/inherit|currentcolor/i.test(v)) return null; }
    else if (el.tag === 'a' && 'href' in el.attrs) return [0, 0, 238, 1];
    return el.parent && el.parent.type === 'el' ? textColor(doc, el.parent) : [0, 0, 0, 1];
  }
  function declaredBg(doc, el) {
    var v = dv(doc, el, 'background-color');
    var bg = dv(doc, el, 'background');
    if (bg && /gradient|url\(/i.test(bg)) return 'unknown';
    if (dv(doc, el, 'background-image') && !/none/i.test(dv(doc, el, 'background-image'))) return 'unknown';
    if (!v && bg) {
      var toks = bg.match(/#[0-9a-f]{3,8}|rgba?\([^)]*\)|hsla?\([^)]*\)|\b[a-z]+\b/gi) || [];
      for (var i = 0; i < toks.length; i++) { var c = parseColor(toks[i]); if (c) return c; }
      return null;
    }
    if (v) { var cc = parseColor(v); return cc; }
    return null;
  }
  function bgAt(doc, el) {
    var c = el && el.type === 'el' ? declaredBg(doc, el) : null;
    if (c === 'unknown') return 'unknown';
    if (!c && el && el.type === 'el') {
      if (el.tag === 'button' || (el.tag === 'input' && /button|submit|reset/.test(el.attrs.type || ''))) c = [239, 239, 239, 1];
    }
    if (!c) return el && el.parent && el.parent.type === 'el' ? bgAt(doc, el.parent) : [255, 255, 255, 1];
    if (c[3] >= 1) return c;
    var under = el.parent && el.parent.type === 'el' ? bgAt(doc, el.parent) : [255, 255, 255, 1];
    return under === 'unknown' ? 'unknown' : blend(c, under);
  }
  function box(doc, el, prop) {
    var sh = dv(doc, el, prop), fs = fontSize(doc, el);
    var sides = { top: null, right: null, bottom: null, left: null };
    if (sh) {
      var p = sh.split(/\s+/).map(function (x) { return len(x, fs); });
      if (p.every(function (x) { return x != null; })) {
        if (p.length === 1) p = [p[0], p[0], p[0], p[0]];
        else if (p.length === 2) p = [p[0], p[1], p[0], p[1]];
        else if (p.length === 3) p = [p[0], p[1], p[2], p[1]];
        sides = { top: p[0], right: p[1], bottom: p[2], left: p[3] };
      }
    }
    ['top', 'right', 'bottom', 'left'].forEach(function (s) { var v = len(dv(doc, el, prop + '-' + s), fs); if (v != null) sides[s] = v; });
    return sides;
  }
  function borderInfo(doc, el) {
    var sh = dv(doc, el, 'border') || dv(doc, el, 'border-bottom') || dv(doc, el, 'border-top');
    var w = null, color = null, style = null;
    if (sh) {
      var toks = sh.match(/rgba?\([^)]*\)|hsla?\([^)]*\)|#[0-9a-f]{3,8}|\S+/gi) || [];
      toks.forEach(function (t) {
        if (/^(none|solid|dashed|dotted|double|groove|ridge|inset|outset|hidden)$/i.test(t)) style = t.toLowerCase();
        else if (len(t, 16) != null) w = len(t, 16);
        else { var c = parseColor(t); if (c) color = c; }
      });
      if (style && !w && style !== 'none') w = 3;
    }
    var bw = dv(doc, el, 'border-width'); if (bw && len(bw.split(/\s+/)[0], 16) != null) w = len(bw.split(/\s+/)[0], 16);
    var bc = dv(doc, el, 'border-color'); if (bc) { var cc = parseColor(bc.split(/\s+(?![^(]*\))/)[0]); if (cc) color = cc; }
    var bs = dv(doc, el, 'border-style'); if (bs) style = bs.split(/\s+/)[0];
    var has = Object.keys(declared(doc, el)).some(function (k) { return k.indexOf('border') === 0 && k.indexOf('radius') < 0; });
    return { w: w, color: color, style: style, declared: has, none: style === 'none' || style === 'hidden' || w === 0 || (sh && /^\s*(none|0)\s*$/i.test(sh)) };
  }
  function isHidden(doc, el) {
    for (var e = el; e && e.type === 'el'; e = e.parent) {
      if ('hidden' in e.attrs || e.attrs['aria-hidden'] === 'true') return true;
      var d = dv(doc, e, 'display'); if (d && /^none$/i.test(d)) return true;
      if (/^(script|style|head|title|meta|link|template|noscript)$/.test(e.tag)) return true;
    }
    return false;
  }
  function textDeep(el) {
    var t = '';
    el.children.forEach(function (c) {
      if (c.type === 'text') t += ' ' + c.text;
      else if (c.type === 'el' && c.attrs['aria-hidden'] !== 'true' && !/^(script|style)$/.test(c.tag)) {
        if (c.tag === 'img' && c.attrs.alt) t += ' ' + c.attrs.alt; else t += ' ' + textDeep(c);
        if (c.attrs['aria-label']) t += ' ' + c.attrs['aria-label'];
      }
    });
    return t.replace(/\s+/g, ' ').trim();
  }
  function directText(el) {
    return el.children.filter(function (c) { return c.type === 'text'; }).map(function (c) { return c.text; }).join(' ').replace(/\s+/g, ' ').trim();
  }
  function snippet(doc, el) {
    var s = doc.src.slice(el.start, el.openEnd).replace(/\s+/g, ' ');
    var t = textDeep(el);
    if (s.length > 80) s = s.slice(0, 77) + '…>';
    return s + (t ? ' ' + (t.length > 30 ? t.slice(0, 28) + '…' : t) : '');
  }
  function accName(doc, el) {
    var a = el.attrs;
    if (a['aria-label'] && a['aria-label'].trim()) return a['aria-label'].trim();
    if (a['aria-labelledby']) {
      var t = a['aria-labelledby'].split(/\s+/).map(function (id) { var f = doc.els.filter(function (x) { return x.attrs.id === id; })[0]; return f ? textDeep(f) : ''; }).join(' ').trim();
      if (t) return t;
    }
    if (el.tag === 'input' && /^(submit|button|reset)$/.test(a.type || '')) { if (a.value) return a.value; if (a.type !== 'button') return a.type; }
    if (el.tag === 'input' && a.type === 'image' && a.alt) return a.alt;
    if (a.id && doc.labelFor[a.id] && textDeep(doc.labelFor[a.id])) return textDeep(doc.labelFor[a.id]);
    for (var p = el.parent; p && p.type === 'el'; p = p.parent) if (p.tag === 'label' && textDeep(p)) return textDeep(p);
    var tx = ['button', 'a', 'select', 'summary'].indexOf(el.tag) > -1 || a.role ? textDeep(el) : '';
    if (tx) return tx;
    if (a.title && a.title.trim()) return a.title.trim();
    return '';
  }
  function guessName(el) {
    var a = el.attrs, raw = a.title || a.placeholder || a.name || a.id || (a.href && a.href.length > 1 && a.href !== '#' ? a.href.replace(/^.*\//, '').replace(/[?#].*$/, '') : '') || (a['class'] || '').split(/\s+/)[0] || '';
    raw = raw.replace(/[-_]+/g, ' ').trim();
    if (!raw) return el.tag === 'a' ? 'Link' : el.tag === 'button' ? 'Button' : 'Field';
    return raw.charAt(0).toUpperCase() + raw.slice(1);
  }
  var TEXT_TYPES = /^(|text|email|search|tel|url|password|number|date|time|datetime-local|month|week)$/i;
  function isTextInput(el) { return el.tag === 'textarea' || (el.tag === 'input' && TEXT_TYPES.test(el.attrs.type || '')); }

  /* ---------------- checks ---------------- */
  var META = [
    { id: 'text-contrast', name: 'Text contrast', wcag: '1.4.3 Contrast (Minimum)', type: 'UI', priority: 'P0', core: true },
    { id: 'non-text-contrast', name: 'Non-text contrast', wcag: '1.4.11 Non-text Contrast', type: 'UI', priority: 'P1', core: true },
    { id: 'target-size', name: 'Target size', wcag: '2.5.8 Target Size (Minimum)', type: 'UX', priority: 'P1', core: true },
    { id: 'reflow', name: 'Reflow', wcag: '1.4.10 Reflow', type: 'UX', priority: 'P0', core: true },
    { id: 'text-spacing', name: 'Text spacing', wcag: '1.4.12 Text Spacing', type: 'UI', priority: 'P2', core: true },
    { id: 'interactive-labels', name: 'Interactive labels', wcag: '4.1.2 Name, Role, Value', type: 'UX', priority: 'P0' },
    { id: 'valid-links', name: 'Valid links & actions', wcag: '2.4.4 Link Purpose', type: 'UX', priority: 'P1' },
    { id: 'font-size', name: 'Readable font size', wcag: '1.4.4 Resize Text (practice)', type: 'UI', priority: 'P2' },
    { id: 'field-labels', name: 'Persistent field labels', wcag: '3.3.2 Labels or Instructions', type: 'UX', priority: 'P2' },
    { id: 'heading-order', name: 'Heading hierarchy', wcag: '1.3.1 Info and Relationships', type: 'UX', priority: 'P2' },
    { id: 'landmarks', name: 'Semantic landmarks & language', wcag: '1.3.1 / 3.1.1 Language of Page', type: 'UX', priority: 'P2' },
    { id: 'form-semantics', name: 'Form input semantics', wcag: '1.3.5 Identify Input Purpose', type: 'UX', priority: 'P2' }
  ];
  var CHECKS = {};

  CHECKS['text-contrast'] = function (doc) {
    var items = [];
    doc.els.forEach(function (el) {
      if (isHidden(doc, el) || !directText(el)) return;
      var fg = textColor(doc, el), bg = bgAt(doc, el);
      if (!fg || !bg || bg === 'unknown') return;
      if (fg[3] < 1) fg = blend(fg, bg);
      var fs = fontSize(doc, el), large = fs >= 24 || (fs >= 18.66 && fontWeight(doc, el) >= 700), req = large ? 3 : 4.5, r = ratio(fg, bg);
      if (r + 0.005 < req) {
        var nc = fixColor(fg, bg, req);
        items.push({ nodeId: el.id, label: snippet(doc, el), detail: 'Contrast ' + r.toFixed(1) + ':1, needs ' + req + ':1',
          patch: { css: 'color:' + toHex(nc) }, fixNote: 'Text ' + toHex(fg) + ' → ' + toHex(nc) + ' (' + ratio(nc, bg).toFixed(1) + ':1)' });
      }
    });
    return { items: items, status: items.length ? 'candidateFail' : 'pass', summary: items.length ? items.length + ' text element(s) below the contrast minimum.' : 'Text colors meet the contrast minimum.' };
  };

  CHECKS['non-text-contrast'] = function (doc) {
    var items = [];
    doc.els.forEach(function (el) {
      if (isHidden(doc, el)) return;
      var isField = isTextInput(el) || el.tag === 'select';
      var isBtn = el.tag === 'button' || (el.tag === 'input' && /^(button|submit|reset)$/.test(el.attrs.type || ''));
      if (!isField && !isBtn) return;
      var bd = borderInfo(doc, el), parentBg = el.parent && el.parent.type === 'el' ? bgAt(doc, el.parent) : [255, 255, 255, 1];
      if (parentBg === 'unknown') return;
      if (isField) {
        if (!bd.declared && !declaredBg(doc, el)) return; // untouched browser default
        var own = declaredBg(doc, el), bgc = own && own !== 'unknown' ? (own[3] < 1 ? blend(own, parentBg) : own) : [255, 255, 255, 1];
        if (bd.none || !bd.color) {
          if (bd.none && ratio(bgc, parentBg) < 3) items.push(mk(el, 'No visible border and the field blends into the background', '1px solid #767676'));
          return;
        }
        var cb = bd.color[3] < 1 ? blend(bd.color, parentBg) : bd.color, r = ratio(cb, parentBg);
        if (r < 3) items.push(mk(el, 'Field border ' + toHex(cb) + ' is ' + r.toFixed(1) + ':1 against its background', '1px solid ' + toHex(fixColor(cb, parentBg, 3)), r));
      } else {
        var bgb = declaredBg(doc, el); if (!bgb || bgb === 'unknown') return;
        var cbg = bgb[3] < 1 ? blend(bgb, parentBg) : bgb, rr = ratio(cbg, parentBg);
        var edge = bd.color && !bd.none ? ratio(bd.color[3] < 1 ? blend(bd.color, parentBg) : bd.color, parentBg) : 0;
        if (rr < 3 && edge < 3) items.push(mk(el, 'Button fill is ' + rr.toFixed(1) + ':1 against its background and has no clear border', '1px solid ' + toHex(fixColor(cbg, parentBg, 3)), rr));
      }
    });
    function mk(el, detail, border) {
      return { nodeId: el.id, label: snippet(doc, el), detail: detail, patch: { css: 'border:' + border }, fixNote: 'Added a 3:1 border (' + border.replace('1px solid ', '') + ')' };
    }
    return { items: items, status: items.length ? 'candidateFail' : 'pass', summary: items.length ? items.length + ' control(s) are hard to see against the page.' : 'Styled controls are visible (3:1 or better).' };
  };

  function controlsForTarget(doc) {
    return doc.els.filter(function (el) {
      if (isHidden(doc, el)) return false;
      if (el.tag === 'a') return 'href' in el.attrs;
      if (el.tag === 'button' || el.tag === 'select' || el.tag === 'summary') return true;
      if (el.tag === 'input') return (el.attrs.type || 'text') !== 'hidden';
      return el.attrs.role === 'button';
    });
  }
  CHECKS['target-size'] = function (doc) {
    var items = [];
    controlsForTarget(doc).forEach(function (el) {
      var d = declared(doc, el);
      if (el.tag === 'a') {
        var p = el.parent, siblingsText = p && p.children.some(function (c) { return c.type === 'text' && c.text.replace(/[^\p{L}\p{N}]/gu, '').length >= 3; });
        if (siblingsText) return; // inline link in a sentence is exempt
      }
      var fs = fontSize(doc, el), pad = box(doc, el, 'padding'), bd = borderInfo(doc, el);
      var h = len(dv(doc, el, 'height'), fs), w = len(dv(doc, el, 'width'), fs);
      if (el.tag === 'input' && el.attrs.width && !isNaN(+el.attrs.width)) w = +el.attrs.width;
      var styled = Object.keys(d).some(function (k) { return /^(height|width|padding|font-size|line-height|min-)/.test(k.replace('-top', '').replace('-bottom', '')) || /^padding/.test(k); });
      if (!styled) return;
      var lh = len(dv(doc, el, 'line-height'), fs); var line = lh != null ? lh : (/^[\d.]+$/.test(dv(doc, el, 'line-height') || '') ? parseFloat(dv(doc, el, 'line-height')) * fs : fs * 1.2);
      var estH = h != null ? h : line + (pad.top || 0) + (pad.bottom || 0) + 2 * (bd.w || 0);
      var txt = (textDeep(el) || el.attrs.value || '').length;
      var estW = w != null ? w : txt * fs * 0.55 + (pad.left || 0) + (pad.right || 0) + 2 * (bd.w || 0);
      var minH = len(dv(doc, el, 'min-height'), fs), minW = len(dv(doc, el, 'min-width'), fs);
      if (minH != null) estH = Math.max(estH, minH); if (minW != null) estW = Math.max(estW, minW);
      if (estH < 24 || estW < 24) {
        items.push({ nodeId: el.id, label: snippet(doc, el), detail: 'About ' + Math.round(estW) + ' × ' + Math.round(estH) + ' px; the minimum is 24 × 24 px',
          patch: { css: 'min-width:44px;min-height:44px;box-sizing:border-box;display:' + (el.tag === 'a' || el.tag === 'summary' ? 'inline-flex' : (dv(doc, el, 'display') && !/inline$/.test(dv(doc, el, 'display')) ? dv(doc, el, 'display') : 'inline-flex')) + ';align-items:center;justify-content:center' },
          fixNote: 'Enlarged to at least 44 × 44 px (was about ' + Math.round(estW) + ' × ' + Math.round(estH) + ')' });
      }
    });
    return { items: items, status: items.length ? 'candidateFail' : 'pass', summary: items.length ? items.length + ' control(s) are smaller than 24 × 24 px.' : 'Controls meet the 24 × 24 px minimum.' };
  };

  CHECKS['reflow'] = function (doc) {
    var items = [], status = 'pass';
    if (doc.isDoc) {
      var hasVp = doc.els.some(function (e) { return e.tag === 'meta' && (e.attrs.name || '').toLowerCase() === 'viewport' && /width\s*=\s*device-width/i.test(e.attrs.content || ''); });
      if (!hasVp) { status = 'candidateFail'; items.push({ nodeId: 0, label: '<meta name="viewport"> is missing', detail: 'Phones will show a zoomed-out desktop layout', patch: { global: 'viewport' }, fixNote: 'Added <meta name="viewport" content="width=device-width, initial-scale=1">' }); }
    }
    doc.els.forEach(function (el) {
      if (isHidden(doc, el) || /^(html|body|img|svg|video|canvas|iframe)$/.test(el.tag)) return;
      var fs = fontSize(doc, el), w = len(dv(doc, el, 'width'), fs), mw = len(dv(doc, el, 'min-width'), fs), maxw = dv(doc, el, 'max-width');
      var big = Math.max(w || 0, mw || 0);
      if (big > 320 && !(maxw && /%|vw/.test(maxw))) {
        items.push({ nodeId: el.id, label: snippet(doc, el), detail: 'Fixed width of ' + Math.round(big) + ' px can force sideways scrolling at 320 px',
          patch: { css: 'max-width:100%;box-sizing:border-box' }, fixNote: 'Capped width at 100% of the screen (was ' + Math.round(big) + ' px)' });
        if (status === 'pass') status = 'needsReview';
      }
    });
    var sum = items.length ? (status === 'candidateFail' ? 'The page has no mobile viewport setting.' : items.length + ' element(s) may cause horizontal scrolling at 320 px.') : 'No fixed widths found that break a 320 px screen.';
    return { items: items, status: status, summary: sum };
  };

  CHECKS['text-spacing'] = function (doc) {
    var items = [], status = 'pass';
    doc.els.forEach(function (el) {
      if (isHidden(doc, el) || directText(el).length < 30) return;
      var fs = fontSize(doc, el), v = dv(doc, el, 'line-height'), lh = null;
      if (v) { if (/^[\d.]+$/.test(v)) lh = parseFloat(v); else { var l = len(v, fs); if (l != null) lh = l / fs; } }
      var h = len(dv(doc, el, 'height'), fs), ov = dv(doc, el, 'overflow');
      if (h != null && ov && /hidden/i.test(ov)) {
        items.push({ nodeId: el.id, label: snippet(doc, el), detail: 'Fixed height with hidden overflow can cut text when spacing increases', patch: { css: 'height:auto;overflow:visible' }, fixNote: 'Let the box grow with its text' });
        status = 'candidateFail';
      } else if (lh != null && lh < 1.5) {
        items.push({ nodeId: el.id, label: snippet(doc, el), detail: 'Line height is ' + lh.toFixed(2) + '; 1.5 is recommended', patch: { css: 'line-height:1.5' }, fixNote: 'Line height ' + lh.toFixed(2) + ' → 1.5' });
        if (status === 'pass') status = 'needsReview';
      }
    });
    return { items: items, status: status, summary: items.length ? items.length + ' text block(s) use tight spacing.' : 'Text spacing leaves room to grow.' };
  };

  CHECKS['interactive-labels'] = function (doc) {
    var items = [];
    doc.els.forEach(function (el) {
      if (isHidden(doc, el)) return;
      var ctl = (el.tag === 'a' && 'href' in el.attrs) || el.tag === 'button' || el.tag === 'select' || el.attrs.role === 'button' || (el.tag === 'input' && !/^(hidden)$/.test(el.attrs.type || 'text') && !(isTextInput(el) && el.attrs.placeholder));
      if (!ctl) return;
      if (accName(doc, el)) return;
      var g = guessName(el);
      items.push({ nodeId: el.id, label: snippet(doc, el), detail: 'No accessible name for screen readers',
        patch: { attrs: { 'aria-label': g } }, fixNote: 'Added aria-label="' + g + '" (please review the wording)' });
    });
    return { items: items, status: items.length ? 'candidateFail' : 'pass', summary: items.length ? items.length + ' control(s) have no accessible name.' : 'Controls have accessible names.' };
  };

  CHECKS['valid-links'] = function (doc) {
    var items = [];
    doc.els.forEach(function (el) {
      if (el.tag !== 'a' || isHidden(doc, el)) return;
      var h = el.attrs.href;
      if (h === undefined) return;
      if (h.trim() === '' || h.trim() === '#' || /^javascript:/i.test(h.trim()))
        items.push({ nodeId: el.id, label: snippet(doc, el), detail: 'href="' + h + '" goes nowhere', fixNote: 'Needs a real destination (manual)' });
    });
    return { items: items, status: items.length ? 'candidateFail' : 'pass', summary: items.length ? items.length + ' placeholder link(s). A real destination is needed.' : 'Links point to real destinations.', manual: true };
  };

  CHECKS['font-size'] = function (doc) {
    var items = [];
    doc.els.forEach(function (el) {
      if (isHidden(doc, el) || !directText(el)) return;
      var fs = fontSize(doc, el);
      if (fs < 12) items.push({ nodeId: el.id, label: snippet(doc, el), detail: 'Font size is ' + (Math.round(fs * 10) / 10) + ' px',
        patch: { css: 'font-size:14px' }, fixNote: 'Font size ' + (Math.round(fs * 10) / 10) + ' px → 14 px' });
    });
    return { items: items, status: items.length ? 'candidateFail' : 'pass', summary: items.length ? items.length + ' text element(s) are smaller than 12 px.' : 'Text is at least 12 px.' };
  };

  CHECKS['field-labels'] = function (doc) {
    var items = [];
    doc.els.forEach(function (el) {
      if (isHidden(doc, el) || !isTextInput(el)) return;
      var a = el.attrs;
      var labelled = (a.id && doc.labelFor[a.id]) || a['aria-label'] || a['aria-labelledby'] || (function () { for (var p = el.parent; p && p.type === 'el'; p = p.parent) if (p.tag === 'label') return true; return false; })();
      if (labelled || !a.placeholder) return;
      var id = a.id || ('pui-' + el.id);
      var pd = el.parent && el.parent.type === 'el' ? (dv(doc, el.parent, 'display') || '') : '';
      var wrap = /flex|grid/.test(pd);
      var lab = '<label for="' + id + '" style="display:block;font-weight:600;margin:0 0 4px">' + a.placeholder.replace(/</g, '&lt;') + '</label>';
      var patch = { attrs: a.id ? {} : { id: id }, before: wrap ? '<div style="flex:1 1 0;min-width:0">' + lab : lab };
      if (wrap) { patch.after = '</div>'; patch.css = 'width:100%;box-sizing:border-box'; }
      items.push({ nodeId: el.id, label: snippet(doc, el), detail: 'Only a placeholder labels this field; it disappears when typing', patch: patch,
        fixNote: 'Added a visible label "' + a.placeholder + '"' });
    });
    return { items: items, status: items.length ? 'candidateFail' : 'pass', summary: items.length ? items.length + ' field(s) rely on a placeholder as the only label.' : 'Fields have persistent labels.' };
  };

  CHECKS['heading-order'] = function (doc) {
    var items = [], hs = doc.els.filter(function (e) { return /^h[1-6]$/.test(e.tag) && !isHidden(doc, e); });
    if (doc.isDoc || hs.length) {
      if (!hs.length) items.push({ nodeId: 0, label: 'No headings on the page', detail: 'Headings help people scan and navigate' });
      else {
        var h1 = hs.filter(function (h) { return h.tag === 'h1'; });
        if (!h1.length) items.push({ nodeId: hs[0].id, label: snippet(doc, hs[0]), detail: 'The page has no <h1>' });
        if (h1.length > 1) items.push({ nodeId: h1[1].id, label: snippet(doc, h1[1]), detail: 'More than one <h1>' });
        var prev = 0;
        hs.forEach(function (h) { var l = +h.tag[1]; if (prev && l > prev + 1) items.push({ nodeId: h.id, label: snippet(doc, h), detail: 'Jumps from h' + prev + ' to h' + l }); prev = l; });
      }
    }
    items.forEach(function (i) { i.fixNote = 'Needs your judgement (manual)'; });
    return { items: items, status: items.length ? 'needsReview' : 'pass', summary: items.length ? items.length + ' heading issue(s) to review.' : 'Heading levels follow a clear order.', manual: true };
  };

  CHECKS['landmarks'] = function (doc) {
    var items = [], status = 'pass';
    if (doc.isDoc) {
      var html = doc.els.filter(function (e) { return e.tag === 'html'; })[0];
      if (html && !html.attrs.lang) { status = 'candidateFail'; items.push({ nodeId: html.id, label: '<html> has no lang attribute', detail: 'Screen readers cannot choose the right voice', patch: { attrs: { lang: 'en' } }, fixNote: 'Set <html lang="en"> (change it if your page is in another language)' }); }
    }
    var has = function (t, r) { return doc.els.some(function (e) { return e.tag === t || (r && e.attrs.role === r); }); };
    if (doc.isDoc || doc.els.length > 20) {
      if (!has('main', 'main')) { items.push({ nodeId: 0, label: 'No <main> landmark', detail: 'Add <main> around the primary content', fixNote: 'Needs your judgement (manual)', manual: true }); if (status === 'pass') status = 'needsReview'; }
      if (!has('header', 'banner') && !has('nav', 'navigation')) { items.push({ nodeId: 0, label: 'No <header> or <nav> landmark', detail: 'Landmarks let keyboard users skip around', fixNote: 'Needs your judgement (manual)', manual: true }); if (status === 'pass') status = 'needsReview'; }
    }
    return { items: items, status: status, summary: items.length ? items.length + ' landmark or language gap(s).' : 'Landmarks and page language are present.' };
  };

  CHECKS['form-semantics'] = function (doc) {
    var items = [];
    doc.els.forEach(function (el) {
      if (el.tag !== 'input' || isHidden(doc, el)) return;
      var a = el.attrs, css = [], attrs = {}, notes = [];
      if (a.type === undefined) { attrs.type = 'text'; notes.push('type="text"'); }
      if ((TEXT_TYPES.test(a.type || '')) && !a.name && !a.id) {
        var nm = (a.placeholder || a['aria-label'] || 'field-' + el.id).toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'field-' + el.id;
        attrs.name = nm; notes.push('name="' + nm + '"');
      }
      if (notes.length) items.push({ nodeId: el.id, label: snippet(doc, el), detail: 'Missing ' + (attrs.type ? 'type' : '') + (attrs.type && attrs.name ? ' and ' : '') + (attrs.name ? 'name/id' : ''), patch: { attrs: attrs }, fixNote: 'Added ' + notes.join(' and ') });
    });
    return { items: items, status: items.length ? 'candidateFail' : 'pass', summary: items.length ? items.length + ' input(s) are missing a type or identifier.' : 'Inputs have a type and identifier.' };
  };

  /* ---------------- public API ---------------- */
  function audit(html, opts) {
    opts = opts || {};
    var doc = buildDoc(html, opts.extraCss);
    var checks = META.map(function (m) {
      var r = CHECKS[m.id](doc);
      var fixable = r.items.filter(function (i) { return i.patch; }).length;
      return { id: m.id, name: m.name, wcag: m.wcag, type: m.type, priority: m.priority, core: !!m.core, status: r.status, count: r.items.length,
        fixable: fixable, summary: r.summary, items: r.items.slice(0, 200) };
    });
    var pass = checks.filter(function (c) { return c.status === 'pass'; }).length;
    var fail = checks.filter(function (c) { return c.status === 'candidateFail'; }).length;
    var review = checks.filter(function (c) { return c.status === 'needsReview'; }).length;
    var found = checks.reduce(function (s, c) { return s + c.count; }, 0), fixable = checks.reduce(function (s, c) { return s + c.fixable; }, 0);
    var title = (doc.els.filter(function (e) { return e.tag === 'title'; })[0] || {}).children;
    return { checks: checks, summary: { pass: pass, candidateFail: fail, needsReview: review, total: checks.length, findings: found,
      metrics: { density: Math.round(found / Math.max(1, doc.els.length) * 100), fixCoverage: found ? Math.round(fixable / found * 100) : 100 } },
      meta: { nodes: doc.els.length, title: title && title[0] ? title[0].text : '' } };
  }

  function improve(html, checkIds, opts) {
    opts = opts || {};
    var doc = buildDoc(html, opts.extraCss), want = new Set(checkIds), perNode = {}, globals = {}, changes = [];
    META.forEach(function (m) {
      if (!want.has(m.id)) return;
      var r = CHECKS[m.id](doc), notes = [], fixed = 0, manual = 0;
      r.items.forEach(function (it) {
        if (!it.patch) { manual++; return; }
        fixed++; notes.push(it.fixNote);
        if (it.patch.global) { globals[it.patch.global] = true; return; }
        var p = perNode[it.nodeId] || (perNode[it.nodeId] = { css: [], attrs: {}, before: '' });
        if (it.patch.css) p.css.push(it.patch.css);
        if (it.patch.attrs) Object.keys(it.patch.attrs).forEach(function (k) { p.attrs[k] = it.patch.attrs[k]; });
        if (it.patch.before) p.before += it.patch.before;
        if (it.patch.after) p.after = (p.after || '') + it.patch.after;
      });
      if (fixed || manual) changes.push({ id: m.id, name: m.name, type: m.type, priority: m.priority, fixed: fixed, manual: manual, notes: notes.slice(0, 6) });
    });
    var edits = [], css = '', n = 0, byId = {};
    doc.els.forEach(function (e) { byId[e.id] = e; });
    Object.keys(perNode).forEach(function (id) {
      var e = byId[id]; if (!e) return; var p = perNode[id], ins = '';
      if (p.css.length) { n++; ins += ' data-pui="' + n + '"'; css += '[data-pui="' + n + '"]{' + p.css.join(';').split(';').filter(Boolean).map(function (d) { return d + ' !important'; }).join(';') + '}\n'; }
      Object.keys(p.attrs).forEach(function (k) { if (!(k in e.attrs)) ins += ' ' + k + '="' + String(p.attrs[k]).replace(/"/g, '&quot;') + '"'; });
      if (ins) edits.push({ pos: e.nameEnd, text: ins });
      if (p.before) edits.push({ pos: e.start, text: p.before });
      if (p.after) edits.push({ pos: e.closeEnd != null ? e.closeEnd : e.openEnd, text: p.after });
    });
    if (globals.viewport) {
      var head = doc.els.filter(function (e) { return e.tag === 'head'; })[0];
      edits.push({ pos: head ? head.openEnd : 0, text: '<meta name="viewport" content="width=device-width, initial-scale=1">' });
    }
    if (css) {
      var hd = doc.els.filter(function (e) { return e.tag === 'head'; })[0], bd = doc.els.filter(function (e) { return e.tag === 'body'; })[0];
      var block = '<style id="proofui-fixes">\n' + css + '</style>';
      if (hd && hd.end != null) edits.push({ pos: hd.end, text: block }); else if (bd) edits.push({ pos: bd.openEnd, text: block }); else edits.push({ pos: 0, text: block });
    }
    var merged = {};
    edits.forEach(function (e) { merged[e.pos] = (merged[e.pos] || '') + e.text; });
    var out = html;
    Object.keys(merged).map(Number).sort(function (a, b) { return b - a; }).forEach(function (pos) { out = out.slice(0, pos) + merged[pos] + out.slice(pos); });
    return { html: out, changes: changes, after: audit(out, opts) };
  }

  return { audit: audit, improve: improve, META: META, parse: parse, parseColor: parseColor, ratio: ratio };
});
