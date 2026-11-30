/* ProofUI Audit - single-page app (hash routing, data in localStorage). */
(function () {
  'use strict';
  var E = window.ProofEngine;
  var $ = function (s, r) { return (r || document).querySelector(s); };
  var $$ = function (s, r) { return Array.prototype.slice.call((r || document).querySelectorAll(s)); };
  var esc = function (s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); };

  /* ---------- store ---------- */
  var KEY = 'proofui.v1', DB;
  function load() {
    try { DB = JSON.parse(localStorage.getItem(KEY)); } catch (e) { DB = null; }
    if (!DB || !DB.audits) DB = { audits: [], settings: {} };
    DB.settings = Object.assign({ side: false, viewport: 390, name: 'Prim', calm: false }, DB.settings);
  }
  function save() { try { localStorage.setItem(KEY, JSON.stringify(DB)); } catch (e) { toast('Browser storage is blocked or full; changes will not be kept.'); } }
  function getA(id) { return DB.audits.filter(function (a) { return a.id === id; })[0]; }
  function fmt(t) { return new Date(t).toLocaleDateString('en-GB'); }
  var S = function () { return DB.settings; };

  /* ---------- ui state ---------- */
  var UI = { draft: EMPTY_DRAFT(), sel: {}, pick: {}, view: 'both', vp: null, drawer: null, studio: null };

  /* ---------- helpers ---------- */
  var toastT;
  function toast(m) { var t = $('#toast'); t.textContent = m; t.classList.add('on'); clearTimeout(toastT); toastT = setTimeout(function () { t.classList.remove('on'); }, 2600); }
  function busy(on, msg) { $('#busy').hidden = !on; if (msg) $('#busyMsg').textContent = msg; }
  function go(h) { if (location.hash === h) render(); else location.hash = h; }
  function download(name, text, type) {
    var a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([text], { type: type || 'text/plain' })); a.download = name;
    document.body.appendChild(a); a.click(); setTimeout(function () { URL.revokeObjectURL(a.href); a.remove(); }, 500);
  }
  var STAT = { pass: ['Pass', 'pass'], candidateFail: ['Candidate fail', 'fail'], needsReview: ['Needs review', 'rev'] };
  var pill = function (st) { return '<span class="pill ' + STAT[st][1] + '">' + STAT[st][0] + '</span>'; };
  var DECS = ['Confirmed', 'False positive', 'Needs review', 'Accepted risk'];
  var PRIOS = ['High', 'Medium', 'Low'];
  var RANK = { High: 0, Medium: 1, Low: 2 };
  var ICON = {
    work: '<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M3 7a2 2 0 012-2h4l2 2h8a2 2 0 012 2v8a2 2 0 01-2 2H5a2 2 0 01-2-2z"/></svg>',
    result: '<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="9"/><path d="M8 12l3 3 5-6"/></svg>',
    history: '<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/></svg>',
    setting: '<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M4 7h10M18 7h2M4 17h2M10 17h10"/><circle cx="16" cy="7" r="2"/><circle cx="8" cy="17" r="2"/></svg>',
    ok: '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M5 12l5 5 9-10"/></svg>',
    check: '<svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="#fff" stroke-width="4" stroke-linecap="round" stroke-linejoin="round"><path d="M5 12l5 5 9-10"/></svg>',
    left: '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><path d="M15 6l-6 6 6 6"/></svg>',
    right: '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><path d="M9 6l6 6-6 6"/></svg>'
  };
  function frame(html, w, title) { return '<div class="pframe" data-w="' + w + '"><iframe sandbox="" title="' + esc(title) + '" srcdoc="' + esc(html) + '"></iframe></div>'; }
  function fit() {
    $$('.pframe').forEach(function (c) {
      var f = c.firstElementChild, w = c.dataset.w === 'fit' ? c.clientWidth : +c.dataset.w, sc = Math.min(1, c.clientWidth / w), left = Math.max(0, (c.clientWidth - w * sc) / 2);
      f.style.width = w + 'px'; f.style.transform = 'scale(' + sc + ')'; f.style.height = (c.clientHeight / sc) + 'px'; f.style.left = left + 'px';
      c.style.background = left > 0 ? 'transparent' : '#fff'; f.style.boxShadow = left > 0 ? '0 0 0 1px #E6DFF3' : 'none';
    });
  }
  window.addEventListener('resize', fit);
  function withCss(A, html) {
    if (!A || !A.extraCss || A.mode === 'url') return html;
    var tag = '<style data-proofui="linked">' + A.extraCss.replace(/<\/style/gi, '<\\/style') + '</style>';
    return /<head[^>]*>/i.test(html) ? html.replace(/<head[^>]*>/i, function (m) { return m + tag; }) : tag + html;
  }
  function injectBase(html, url) {
    var tag = '<base href="' + esc(url) + '">';
    if (/<head[^>]*>/i.test(html)) return html.replace(/<head[^>]*>/i, function (m) { return m + tag; });
    return tag + html;
  }

  /* ---------- audit ops ---------- */
  function fixVersion(html, report, css, n, before) {
    var ids = report.checks.filter(function (c) { return c.status === 'candidateFail' && c.fixable > 0; }).map(function (c) { return c.id; });
    var out = E.improve(html, ids, { extraCss: css });
    return { id: 'v' + n, created: Date.now(), checks: ids, html: out.html, changes: out.changes, before: before || report.summary, after: out.after.summary, afterReport: out.after, note: 'Automatic fixes' };
  }
  function createAudit(o) {
    var list = o.pages && o.pages.length > 1 ? o.pages : [{ path: o.path || '', html: o.html }];
    var pages = list.map(function (pg) {
      var report = E.audit(pg.html, { extraCss: o.css });
      return { path: pg.path, html: pg.html, report: report, dec: {}, prio: {}, versions: [fixVersion(pg.html, report, o.css, 1)] };
    });
    var main = pages[0];
    var A = { id: 'a' + Date.now().toString(36), name: o.name || main.report.meta.title || 'Untitled page', concept: o.concept || '', context: o.context || {}, mode: o.mode, url: o.url || '', sample: !!o.sample,
      created: Date.now(), extraCss: o.css || '', path: main.path, html: main.html, report: main.report, dec: {}, prio: {}, versions: main.versions };
    if (pages.length > 1) { A.cur = 0; A.pages = pages.map(function (pg, i) { return i ? pg : { path: pg.path }; }); }
    DB.audits.unshift(A); save(); return A;
  }
  var PAGE_KEYS = ['path', 'html', 'report', 'dec', 'prio', 'versions'];
  function pagesOf(A) { return A.pages ? A.pages.map(function (p, i) { return i === A.cur ? A : p; }) : [A]; }
  function usePage(A, i) {
    if (!A.pages || i === A.cur || !A.pages[i]) return;
    var old = {}; PAGE_KEYS.forEach(function (k) { old[k] = A[k]; }); A.pages[A.cur] = old;
    PAGE_KEYS.forEach(function (k) { A[k] = A.pages[i][k]; }); A.pages[i] = { path: A.pages[i].path }; A.cur = i; save();
  }
  function issueCount(A) { var bad = {}; pagesOf(A).forEach(function (p) { p.report.checks.forEach(function (c) { if (c.status !== 'pass') bad[c.id] = 1; }); }); return Object.keys(bad).length; }
  function byName() { var e = S().email || ''; return e ? e.split('@')[0] : 'You'; }
  function pageSel(A, route) {
    if (!A.pages) return '';
    return '<label class="sr" for="pgsel">Page</label><select id="pgsel" class="pgsel" data-route="' + route + '" data-id="' + A.id + '">' + pagesOf(A).map(function (p, i) {
      var s = p.report.summary; return '<option value="' + i + '"' + (i === A.cur ? ' selected' : '') + '>' + esc(p.path) + ' · ' + s.pass + '/' + s.total + '</option>'; }).join('') + '</select>';
  }
  function latestId() { return DB.audits[0] ? DB.audits[0].id : null; }
  function mdReport(A, V) {
    var r = A.report, L = ['# ProofUI audit: ' + A.name, '', '- Source: ' + (A.mode === 'url' ? A.url : 'Local fixture'), '- Date: ' + fmt(A.created), '- Checks passed: ' + r.summary.pass + ' / ' + r.summary.total, '- Candidate fail: ' + r.summary.candidateFail + ', Needs review: ' + r.summary.needsReview, '',
      '> Results are heuristic "candidate" findings informed by WCAG 2.2. A person should confirm each one.', '', '## Checks', ''];
    r.checks.forEach(function (c) {
      L.push('### ' + c.name + ' (' + STAT[c.status][0] + ', ' + c.priority + ')', '- WCAG: ' + c.wcag, '- Decision: ' + (A.dec[c.id] || 'Not reviewed') + (A.prio[c.id] ? ' | Priority: ' + A.prio[c.id] : ''), '- ' + c.summary);
      c.items.slice(0, 5).forEach(function (i) { L.push('  - ' + i.detail + ' — `' + i.label.replace(/`/g, "'") + '`'); });
      L.push('');
    });
    if (V) {
      L.push('## Improvement ' + V.id + ' (' + fmt(V.created) + ')', '- Before: ' + V.before.pass + ' / 12 passed', '- After: ' + V.after.pass + ' / 12 passed', '');
      if (V.note) L.push('- Note for the improver: ' + V.note, '');
      V.changes.forEach(function (c) { L.push('- **' + c.name + '** (' + c.type + ', ' + c.priority + '): ' + c.fixed + ' fixed' + (c.manual ? ', ' + c.manual + ' need manual work' : '')); c.notes.slice(0, 3).forEach(function (n) { L.push('  - ' + n); }); });
    }
    return L.join('\n');
  }
  function doImprove(A, ids, extraNote, rounds) {
    var html = A.html, todo = ids.slice(), byId = {}, order = [], out = null;
    for (var r = 0; r < (rounds || 1) && todo.length; r++) {
      out = E.improve(html, todo, { extraCss: A.extraCss });
      if (out.html === html) break;
      html = out.html;
      out.changes.forEach(function (c) {
        var x = byId[c.id]; if (!x) { x = byId[c.id] = { id: c.id, name: c.name, type: c.type, priority: c.priority, fixed: 0, manual: 0, notes: [] }; order.push(c.id); }
        x.fixed += c.fixed; x.manual = c.manual; x.notes = x.notes.concat(c.notes).slice(0, 6);
      });
      todo = out.after.checks.filter(function (c) { return todo.indexOf(c.id) > -1 && c.status === 'candidateFail' && c.fixable > 0; }).map(function (c) { return c.id; });
    }
    var after = out ? out.after : A.report;
    var V = { id: 'v' + (A.versions.length + 1), created: Date.now(), checks: ids, html: html, changes: order.map(function (k) { return byId[k]; }), before: A.report.summary, after: after.summary, afterReport: after, note: extraNote || '', rounds: r };
    A.versions.push(V); save(); return V;
  }

  /* ---------- shell ---------- */
  function shell(active, nav, body, collapse) {
    var c = collapse ? !UI.sideOpen : S().side, rid = UI.curId || latestId();
    var items = [['work', '#/work', 'Your work'], ['result', rid && getA(rid) ? '#/result/' + rid : '#/result', 'Result'], ['history', '#/history', 'History'], ['setting', '#/setting', 'Setting']];
    var top = [['new', '#/new', 'Home'], ['service', '#/about/service', 'Service'], ['feature', '#/about/feature', 'Feature'], ['faq', '#/about/faq', 'FAQ'], ['contact', '#/about/contact', 'Contact']];
    return '<header class="top"><a class="logo" href="#/new">ProofUI</a><nav class="nav" aria-label="Website">' +
      top.map(function (t) { return '<a href="' + t[1] + '"' + (nav === t[0] ? ' class="on" aria-current="page"' : '') + '>' + t[2] + '</a>'; }).join('') +
      '</nav><a class="acct" href="#/setting" title="Setting">' + esc((S().email || S().name || 'P').charAt(0).toUpperCase()) + '</a></header>' +
      '<div class="body"><aside class="side' + (c ? ' c' : '') + '" aria-label="Workspace"><div class="hd">' + (c ? '' : '<span class="ws">WORKSPACE</span>') +
      '<button class="tg" data-act="side" aria-label="' + (c ? 'Expand sidebar' : 'Collapse sidebar') + '" aria-expanded="' + !c + '">' + (c ? ICON.right : ICON.left) + '</button></div>' +
      items.map(function (i) { return '<a class="si' + (active === i[0] ? ' on' : '') + '" href="' + i[1] + '" title="' + i[2] + '"' + (active === i[0] ? ' aria-current="page"' : '') + '><i class="dot"></i>' + ICON[i[0]] + '<span class="t">' + i[2] + '</span></a>'; }).join('') +
      '</aside><main class="main" id="main">' + body + '</main></div>';
  }

  /* ---------- pages ---------- */
  function EMPTY_DRAFT(tab) { return { tab: tab || 'fixture', name: '', concept: '', html: '', css: '', files: [], pages: [], paste: false, url: '', goal: '', keywords: '', theme: '', audience: '', other: '' }; }
  function pageNew() {
    var d = UI.draft; d.tab = 'fixture';
    var fld = function (id, label, key, ph, area) {
      return '<div class="field"><label for="' + id + '">' + label + '</label>' + (area ? '<textarea id="' + id + '" rows="2" data-bind="' + key + '" placeholder="' + ph + '">' + esc(d[key]) + '</textarea>' :
        '<input id="' + id + '" type="text" data-bind="' + key + '" value="' + esc(d[key]) + '" placeholder="' + ph + '">') + '</div>';
    };
    var upIcon = '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="3" y="3" width="18" height="18" rx="3"/><path d="M12 16V8M8.5 11.5L12 8l3.5 3.5"/></svg>';
    var picked = d.files.length ? esc(d.files.slice(0, 4).join(', ') + (d.files.length > 4 ? ' +' + (d.files.length - 4) + ' more' : '')) : '';
    var source = d.tab === 'fixture' ?
      '<div class="field"><label for="up">Put your source code</label>' +
        ('<label class="drop" id="drop" for="up"><span class="' + (picked ? '' : 'ph') + '">' + (picked || 'Upload HTML/CSS/JS files or a website folder (or drag &amp; drop here)') + '</span>' + upIcon + '</label>' +
        '<input id="up" type="file" multiple accept=".html,.htm,.css,.js,.txt" hidden>') +
        '</div>' :
      '<div class="field"><label for="u">Public URL</label><input id="u" type="url" data-bind="url" value="' + esc(d.url) + '" placeholder="https://example.com"><span class="xs mut">The local server fetches the page and its first stylesheets. Scripts are not run.</span></div>';
    var step = function (n, cls, t, x) { return '<div class="tstep"><span class="num ' + cls + '">' + n + '</span><h3>' + t + '</h3><p>' + x + '</p></div>'; };
    return { nav: 'new', active: 'work', html: '<div class="page"><div class="crumb">Your work / New audit</div>' +
      '<section class="hero"><div class="ht"><span class="eyebrow">ACCESSIBILITY, WITH CONTEXT</span><h1>Audit your UI<br>with evidence</h1>' +
        '<p>Add a page and its context. We check it against five WCAG 2.2 criteria and show every finding as a pin you can review.</p></div>' +
        '<div class="hill" aria-hidden="true"><div class="hb"><i></i><i></i><i></i></div><div class="hc"><div class="l1"><span class="pin p1">1</span></div><div class="l2"><span class="pin p2">2</span></div>' +
        '<div class="hg"><div class="bx"></div><div class="rc"><div class="bx"></div><div class="cta"><span class="pin p3">3</span></div></div></div></div></div></section>' +
      '<div class="stabs"><span class="on">Source code</span></div>' +
      '<div class="card ctx"><h2>Add your context</h2><p class="sm mut">Tell us what your page is designed to do.</p>' + source +
        '<div class="grid2">' + fld('goal', 'Product Goal', 'goal', 'What should users be able to accomplish?', true) + fld('kw', 'Brand Keywords', 'keywords', 'e.g. Clear, welcoming, trustworthy', true) +
        fld('th', 'Theme Color', 'theme', 'e.g. Lavender, #7052B8') + fld('aud', 'Target Audience', 'audience', 'Who is this experience for?') + '</div>' +
        fld('oth', 'Others / Additional Context', 'other', 'Add any constraints, requirements, or details we should consider.', true) +
        '<div class="ctxf"><span class="xs mut">Your context helps us interpret each finding.</span><button class="btn p" data-act="run">Run audit</button></div></div>' +
      '<section class="card tut"><div class="hrow"><h2>Tutorial</h2><span class="eyebrow g">FROM PAGE TO EVIDENCE</span></div><div class="tsteps">' +
        step(1, 'n1', 'Choose a target', 'Public URL, local fixture or a pasted code snippet.') + step(2, 'n2', 'Run the audit', 'Five WCAG criteria checked at desktop, mobile and 320 px.') +
        step(3, 'n3', 'Review the evidence', 'Confirm, mark false positive, or accept risk.') + '</div></section></div>' };
  }
  function loadFiles(list) {
    var files = list.filter(function (f) { return /\.(html?|css|js|txt)$/i.test(f.name); });
    if (!files.length) { toast('Choose .html, .css or .js files.'); return; }
    Promise.all(files.map(function (f) { return f.text().then(function (t) { return { name: f.webkitRelativePath || f.fullPath || f.name, text: t }; }); })).then(function (rs) {
      var htmls = rs.filter(function (r) { return /\.(html?|txt)$/i.test(r.name); });
      var main = htmls.filter(function (r) { return /(^|\/)index\.html?$/i.test(r.name); })[0] || htmls[0];
      if (!main) { toast('Add at least one .html file.'); return; }
      var d = UI.draft;
      d.html = main.text; d.paste = false;
      d.pages = [main].concat(htmls.filter(function (r) { return r !== main; })).map(function (r) { return { path: r.name.replace(/^\/+/, '').split('/').slice(1).join('/') || r.name.replace(/^\/+/, ''), html: r.text }; });
      var dir = /^\/?([^\/]+)\//.exec(main.name);
      d.css = rs.filter(function (r) { return /\.css$/i.test(r.name); }).map(function (r) { return '/* ' + r.name + ' */\n' + r.text; }).join('\n');
      d.files = rs.map(function (r) { return r.name.replace(/^\/+/, ''); });
      d.name = (dir && dir[1]) || (/<title[^>]*>([^<]*)/i.exec(main.text) || [])[1] || main.name.split('/').pop().replace(/\.\w+$/, '');
      render();
    });
  }
  function readEntry(entry) {
    return new Promise(function (res) {
      if (entry.isFile) { entry.file(function (f) { f.fullPath = entry.fullPath; res([f]); }, function () { res([]); }); return; }
      var rd = entry.createReader(), out = [];
      (function next() { rd.readEntries(function (es) { if (!es.length) { Promise.all(out.map(readEntry)).then(function (a) { res([].concat.apply([], a)); }); return; } out = out.concat(es); next(); }, function () { res([]); }); })();
    });
  }
  document.addEventListener('dragover', function (e) { var z = e.target.closest && e.target.closest('#drop'); if (z) { e.preventDefault(); z.classList.add('over'); } });
  document.addEventListener('dragleave', function (e) { var z = e.target.closest && e.target.closest('#drop'); if (z) z.classList.remove('over'); });
  document.addEventListener('drop', function (e) {
    var z = e.target.closest && e.target.closest('#drop'); if (!z) return; e.preventDefault(); z.classList.remove('over');
    var its = Array.prototype.slice.call(e.dataTransfer.items || []).map(function (i) { return i.webkitGetAsEntry && i.webkitGetAsEntry(); }).filter(Boolean);
    if (its.length) Promise.all(its.map(readEntry)).then(function (a) { loadFiles([].concat.apply([], a)); });
    else loadFiles(Array.prototype.slice.call(e.dataTransfer.files));
  });
  function workCard(a) {
    var s = a.report.summary;
    return '<a class="card wk" href="#/result/' + a.id + '"><div class="hrow"><h3>' + esc(a.name) + '</h3><span class="pill l">' + (a.mode === 'url' ? 'Public URL' : 'Local fixture') + '</span></div>' +
      '<p class="sm mut">' + esc(a.concept || 'No description') + '</p><div class="hrow"><div><span class="score">' + s.pass + '/' + s.total + '</span> <span class="sm mut">checks passed</span></div><span class="sm mut">' + a.versions.length + ' version' + (a.versions.length === 1 ? '' : 's') + '</span></div>' +
      '<div class="chips"><span class="pill fail">' + s.candidateFail + ' fail</span><span class="pill rev">' + s.needsReview + ' review</span><span class="sm mut" style="margin-left:auto">' + fmt(a.created) + '</span></div></a>';
  }
  function critCard(A, c) {
    var on = UI.sel[A.id] === c.id;
    return '<button class="cc' + (on ? ' on' : '') + '" data-act="selc" data-id="' + c.id + '" aria-pressed="' + on + '"><span><span class="n">' + esc(c.name) + '</span><br><span class="w">' + esc(c.wcag) + '</span><br><span class="sm">' + esc(c.summary) + '</span></span>' +
      '<span class="tags">' + pill(c.status) + '<span class="pill g">' + c.priority + '</span>' + (A.prio[c.id] ? '<span class="pill l">Priority: ' + A.prio[c.id] + '</span>' : '') + '</span></button>';
  }
  function pageNoResult() {
    var doc = '<svg width="56" height="56" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M14 3H7a2 2 0 00-2 2v14a2 2 0 002 2h10a2 2 0 002-2V8z"/><path d="M14 3v5h5M9 13h6M9 17h6M9 9h2"/></svg>';
    var link = '<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M10 13a5 5 0 007.5.5l3-3a5 5 0 00-7-7l-1.7 1.7"/><path d="M14 11a5 5 0 00-7.5-.5l-3 3a5 5 0 007 7l1.7-1.7"/></svg>';
    var star = '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round" aria-hidden="true"><path d="M12 3l2.7 5.6 6.1.9-4.4 4.3 1 6.1L12 17l-5.4 2.9 1-6.1L3.2 9.5l6.1-.9z"/></svg>';
    return { nav: 'new', active: 'result', html: '<div class="page"><div class="crumb">Your work / Result</div><div class="card noresult">' +
      '<div class="nr-ico">' + doc + '<span class="nr-badge">' + link + '</span></div><h2>No audit results yet</h2>' +
      '<p>You haven\u2019t run an audit yet.<br>Go back, paste your website link or put your context work,<br>and select Run audit to see your results.</p>' +
      '<a class="btn p nr-btn" href="#/work">' + star + 'Add your work</a><p class="sm">Your results and evidence will appear here.</p></div></div>' };
  }
  function pageResult(id) {
    if (!id) { if (!latestId()) return pageNoResult(); id = latestId(); }
    var A = getA(id); if (!A) return notFound();
    UI.curId = id; var r = A.report, s = r.summary, core = r.checks.filter(function (c) { return c.core; }), more = r.checks.filter(function (c) { return !c.core; });
    var cur = r.checks.filter(function (c) { return c.id === UI.sel[id]; })[0];
    if (!cur) { cur = r.checks.filter(function (c) { return c.status !== 'pass'; })[0] || r.checks[0]; UI.sel[id] = cur.id; }
    var flagged = r.checks.filter(function (c) { return c.status !== 'pass'; }).length;
    var detail = '<div class="card sticky" style="display:flex;flex-direction:column;gap:12px"><div class="hrow"><h2>' + esc(cur.name) + '</h2>' + pill(cur.status) + '</div><p class="sm mut">' + esc(cur.wcag) + ' · ' + cur.type + ' · ' + cur.priority + '</p><p>' + esc(cur.summary) + '</p>' +
      (cur.items.length ? '<h3>Evidence (' + cur.count + ')</h3><ul class="items">' + cur.items.slice(0, 5).map(function (i) { return '<li><div class="sm">' + esc(i.detail) + '</div><code>' + esc(i.label) + '</code></li>'; }).join('') + '</ul>' + (cur.count > 5 ? '<p class="sm mut">+ ' + (cur.count - 5) + ' more</p>' : '') : '') +
      '<h3>Your decision</h3><div class="seg" role="group" aria-label="Decision">' + DECS.map(function (d) { return '<button data-act="dec" data-id="' + cur.id + '" data-v="' + d + '" class="' + (A.dec[cur.id] === d ? 'on' : '') + '" aria-pressed="' + (A.dec[cur.id] === d) + '">' + d + '</button>'; }).join('') + '</div>' +
      '<h3>Fix priority</h3><div class="seg" role="group" aria-label="Priority">' + PRIOS.map(function (p) { return '<button data-act="prio" data-id="' + cur.id + '" data-v="' + p + '" class="' + (A.prio[cur.id] === p ? 'on' : '') + '" aria-pressed="' + (A.prio[cur.id] === p) + '">' + p + '</button>'; }).join('') + '</div>' +
      '<div class="acts"><a class="btn" href="#/compare/' + id + '">Open studio</a></div></div>';
    var tiles = '<div class="tiles"><div class="tile t-pass"><b>' + s.pass + '</b><div><span>Pass</span></div></div><div class="tile t-fail"><b>' + s.candidateFail + '</b><div><span>Candidate fail</span></div></div><div class="tile t-rev"><b>' + s.needsReview + '</b><div><span>Needs review</span></div></div>' +
      '<div class="tile t-m"><b>' + s.metrics.density + '</b><div><span>Issue density</span><small>findings per 100 elements</small></div></div><div class="tile t-m"><b>' + s.metrics.fixCoverage + '%</b><div><span>Auto-fix coverage</span><small>findings ProofUI can patch</small></div></div></div>';
    return { nav: 'new', active: 'result', html: '<div class="page"><div class="crumb">Your work / ' + esc(A.name) + ' / Result</div>' +
      '<div class="card head"><div class="tt"><div class="tl"><h1>' + esc(A.name) + '</h1><span class="pill l">' + (A.sample ? 'Sample data' : A.mode === 'url' ? 'Public URL' : 'Local fixture') + '</span>' + pageSel(A, 'result') + '</div><p class="sm mut">' + s.pass + ' of ' + s.total + ' checks passed · ' + fmt(A.created) + (A.mode === 'url' ? ' · ' + esc(A.url) : '') + '</p></div>' +
      '<div class="acts"><button class="btn" data-act="rerun" data-id="' + id + '">Re-run audit</button><button class="btn" data-act="exp-json" data-id="' + id + '">Export JSON</button><button class="btn" data-act="exp-md" data-id="' + id + '">Export Markdown</button>' +
      '<a class="btn" href="#/improve/' + id + '">' + (flagged ? 'Choose issues to improve (' + flagged + ')' : 'Nothing to improve') + '</a><a class="btn p" href="#/compare/' + id + '">Open studio</a></div></div>' + tiles +
      '<div class="split"><div class="crit"><h2>Five audit criteria</h2>' + core.map(function (c) { return critCard(A, c); }).join('') +
      '<details class="more"' + (more.some(function (c) { return c.id === cur.id; }) ? ' open' : '') + '><summary>More checks (' + more.length + ')</summary><div class="crit" style="margin-top:8px">' + more.map(function (c) { return critCard(A, c); }).join('') + '</div></details></div>' + detail + '</div>' +
      '<p class="sm mut">These are candidate findings from HTML and CSS analysis, informed by WCAG 2.2. They are not a conformance claim; a person should confirm each one.</p></div>' };
  }

  function pageImprove(id) {
    var A = getA(id); if (!A) return notFound();
    UI.curId = id; var r = A.report, issues = r.checks.filter(function (c) { return c.status !== 'pass'; });
    var rank = { candidateFail: 0, needsReview: 1 };
    issues = issues.slice().sort(function (a, b) { return rank[a.status] - rank[b.status] || a.priority.localeCompare(b.priority); });
    var skipped = function (c) { return A.dec[c.id] === 'False positive' || A.dec[c.id] === 'Accepted risk'; };
    if (!UI.pick[id]) UI.pick[id] = {}; var P = UI.pick[id];
    if (!UI.pickInit) UI.pickInit = {};
    if (!UI.pickInit[id]) { issues.forEach(function (c) { if (!skipped(c) && (c.status === 'candidateFail' || A.dec[c.id] === 'Confirmed')) P[c.id] = true; }); UI.pickInit[id] = true; }
    if (!UI.note) UI.note = {};
    if (UI.note[id] == null) {
      var cx = A.context || {};
      UI.note[id] = [cx.goal ? 'Main task: ' + cx.goal.replace(/\.$/, '') + '.' : '', cx.theme ? 'Keep the ' + cx.theme + ' brand color.' : '', cx.other || ''].filter(Boolean).join(' ');
    }
    var rounds = UI.rounds || 3;
    var n = issues.filter(function (c) { return P[c.id] && !skipped(c); }).length;
    var PL = { candidateFail: ['Fail', 'fail'], needsReview: ['Review', 'rev'] };
    function row(c) {
      var k = issues.indexOf(c), sk = skipped(c), on = !!P[c.id] && !sk;
      return '<div class="row irow' + (on ? ' on' : '') + (sk ? ' off' : '') + '" role="checkbox" aria-checked="' + on + '" tabindex="0" data-act="pick" data-id="' + c.id + '"' + (sk ? ' aria-disabled="true"' : '') + '><span class="cb">' + ICON.check + '</span>' +
        '<span class="tx"><b>#' + (k + 1) + ' ' + esc(c.name) + '</b><div class="sm mut">' + esc(c.summary) + (c.fixable < c.count ? ' <i>(' + (c.count - c.fixable) + ' need manual work)</i>' : '') + '</div>' +
        (c.status === 'needsReview' && !on && !sk ? '<span class="btn s" style="margin-top:6px" data-act="pick" data-id="' + c.id + '">Confirm for fix</span>' : '') + (sk ? '<div class="xs mut">Skipped: marked ' + A.dec[c.id] + '</div>' : '') + '</span>' +
        '<span class="tags"><span class="pill ' + PL[c.status][1] + '">' + PL[c.status][0] + '</span><span class="pill l">' + c.priority + '</span></span></div>';
    }
    var fails = issues.filter(function (c) { return c.status === 'candidateFail'; }), revs = issues.filter(function (c) { return c.status === 'needsReview'; });
    var list = issues.length ? (fails.length ? '<div class="grp">FAILED · RECOMMENDED</div>' + fails.map(row).join('') : '') +
      (revs.length ? '<div class="grp">NEEDS REVIEW · CONFIRM BEFORE FIXING</div>' + revs.map(row).join('') : '') :
      '<div class="empty"><h3>Every check passed</h3><p class="sm mut">There is nothing to improve.</p></div>';
    var marked = markHtml(A, issues.map(function (c) { return c.id; })).html, w = S().viewport;
    var runBtn = '<button class="btn p" data-act="improve" data-id="' + id + '"' + (n ? '' : ' disabled') + '>Run improvement (' + n + ')</button>';
    return { nav: 'new', active: 'result', collapse: true, after: bindPins, html: '<div class="page fill"><div class="crumb">Your work / ' + esc(A.name) + ' / Choose issues</div>' +
      '<div class="card head"><div class="tt"><div class="tl"><h1>Choose what to improve</h1>' + (A.sample ? '<span class="pill l big">Sample data</span>' : '') + pageSel(A, 'improve') + '</div>' +
        '<p class="sm mut">Pick the issues ProofUI should fix. Your live site is not changed.</p></div>' +
        '<div class="acts"><a class="btn" href="#/result/' + id + '">Back to result</a>' + runBtn + '</div></div>' +
      '<div class="work"><div class="pcard cmp"><div class="ph"><h3>Baseline</h3><span class="pill l big">' + r.summary.pass + ' / ' + r.summary.total + ' passed</span></div>' +
        '<div class="stage base"><div class="pframe" data-w="' + w + '" data-pins="before"><iframe sandbox="allow-same-origin" title="Baseline preview" srcdoc="' + esc(withCss(A, marked)) + '"></iframe><div class="pins"></div></div></div></div>' +
      '<aside class="panel w" aria-label="Issues"><div class="ph"><h2>Choose issues (' + issues.length + ')</h2><div class="chips"><button class="chip l" data-act="pick-rec" data-id="' + id + '">Recommended</button><button class="chip" data-act="pick-all" data-id="' + id + '">Select all</button><button class="chip" data-act="pick-none" data-id="' + id + '">Clear</button></div></div>' +
        '<div class="rrow"><label for="rounds" class="sm mut">Max rounds</label><select id="rounds" class="pgsel">' + [1, 2, 3, 4, 5].map(function (x) { return '<option' + (x === rounds ? ' selected' : '') + '>' + x + '</option>'; }).join('') + '</select></div>' +
        '<div class="inote"><label for="inote" class="sm"><b>Note for the improver</b> <span class="mut">(optional)</span></label><textarea id="inote" rows="2" placeholder="e.g. Main task: submit an assignment. Keep the purple brand color.">' + esc(UI.note[id]) + '</textarea></div>' +
        '<div class="scr">' + list + '</div><div class="foot"><b class="sm">' + n + ' of ' + issues.length + ' selected</b>' + runBtn + '</div></aside></div></div>' };
  }
  var PRI_WORD = { P0: 'High', P1: 'Medium', P2: 'Low' };
  function markHtml(A, ids) {
    var all = E.parse(A.html).all, ins = [], used = {}, out = A.html;
    ids.forEach(function (cid, k) {
      var chk = A.report.checks.filter(function (x) { return x.id === cid; })[0]; if (!chk) return;
      var ok = chk.items.filter(function (i) { return i.nodeId != null && all[i.nodeId] && all[i.nodeId].nameEnd != null && all[i.nodeId].tag !== 'html' && all[i.nodeId].tag !== 'body' && !(i.patch && i.patch.global); });
      var pref = ok.filter(function (i) { return i.patch; }).concat(ok.filter(function (i) { return !i.patch; }));
      var it = pref.filter(function (i) { return !used[i.nodeId]; })[0];
      if (it) { used[it.nodeId] = 1; ins.push({ pos: all[it.nodeId].nameEnd, text: ' data-pin="' + (k + 1) + '"' }); }
    });
    ins.sort(function (x, y) { return y.pos - x.pos; }).forEach(function (x) { out = out.slice(0, x.pos) + x.text + out.slice(x.pos); });
    return { html: out, n: ins.length };
  }
  function pinHtml(A, V, ch) {
    var key = A.id + ':' + (A.cur || 0) + ':' + V.id;
    if (UI.pinCache && UI.pinCache.key === key) return UI.pinCache;
    var m = markHtml(A, ch.map(function (c) { return c.id; })), before = m.html;
    var after = V.checks && V.checks.length && m.n ? E.improve(before, V.checks, { extraCss: A.extraCss }).html : V.html;
    UI.pinCache = { key: key, before: before, after: after };
    return UI.pinCache;
  }
  function pageCompare(id, vid) {
    var A = getA(id); if (!A) return notFound();
    var V = A.versions.filter(function (v) { return v.id === vid; })[0] || A.versions[A.versions.length - 1];
    if (!V) return { nav: 'new', active: 'result', html: '<div class="page"><div class="card empty"><h2>No improvement yet</h2><p class="mut">Choose issues first, then run the improvement.</p><a class="btn p" href="#/improve/' + id + '">Choose issues</a></div></div>' };
    UI.curId = id; var w = UI.vp || S().viewport, view = UI.view;
    var ch = V.changes.filter(function (c) { return c.fixed > 0; }).slice().sort(function (a, b) {
      var ra = A.prio[a.id] != null ? RANK[A.prio[a.id]] : 1.5, rb = A.prio[b.id] != null ? RANK[A.prio[b.id]] : 1.5; return ra - rb || a.priority.localeCompare(b.priority);
    });
    var ui = ch.filter(function (c) { return c.type === 'UI'; }).length, ux = ch.filter(function (c) { return c.type === 'UX'; }).length;
    var manual = V.changes.filter(function (c) { return c.manual > 0; });
    var pins = pinHtml(A, V, ch);
    function card(title, html, cls) {
      var n = title === 'Before' ? V.before.pass : V.after.pass;
      return '<div class="pcard cmp"><div class="ph"><h3>' + title + '</h3><span class="pill l big" title="' + n + ' of 12 checks passed">Illustrative preview</span></div><div class="stage">' +
        '<div class="pframe" data-w="fit" data-pins="' + cls + '"><iframe sandbox="allow-same-origin" title="' + title + ' preview" srcdoc="' + esc(withCss(A, html)) + '"></iframe><div class="pins"></div></div></div></div>';
    }
    var cards = (view !== 'after' ? card('Before', pins.before, 'before') : '') + (view !== 'before' ? card('After', pins.after, 'after') : '');
    var versions = A.versions.length > 1 ? '<select id="ver" aria-label="Version" class="pgsel">' + A.versions.map(function (v) { return '<option value="' + v.id + '"' + (v.id === V.id ? ' selected' : '') + '>' + v.id + ' · ' + fmt(v.created) + '</option>'; }).join('') + '</select>' : '';
    var prio = function (c) { return (A.prio[c.id] || PRI_WORD[c.priority] || c.priority) + ' priority'; };
    return { nav: 'new', active: 'result', collapse: true, after: bindPins, html: '<div class="page fill"><div class="crumb">Your work / ' + esc(A.name) + ' / Compare</div>' +
      '<div class="card head"><div class="tt"><div class="tl"><h1>Before and after</h1>' + (A.sample ? '<span class="pill l big">Sample data</span>' : '') + pageSel(A, 'compare') + versions + '</div>' +
      '<p class="sm mut">' + (ch.length ? 'Showing fixes for ' + ch.length + ' issue' + (ch.length === 1 ? '' : 's') + ' · ' + V.before.pass + ' → ' + V.after.pass + ' of 12 checks passed. Previews show your code without running scripts.' : 'No automatic fixes for this page. See the result for issues that need a person.') + '</p></div>' +
      '<div class="acts"><a class="btn" href="#/result/' + id + '">Back to result</a><button class="btn" data-act="exp-all" data-id="' + id + '">Export report</button>' +
      '<button class="btn p" data-act="save-ver" data-id="' + id + '" data-v="' + V.id + '"' + (V.saved ? ' disabled' : '') + '>' + (V.saved ? 'Version saved' : 'Save new version') + '</button></div></div>' +
      '<div class="work"><div class="pv"><div class="hrow"><div class="vseg" role="group" aria-label="View">' + [['both', 'Side by side'], ['before', 'Before'], ['after', 'After']].map(function (x) { return '<button data-act="view" data-v="' + x[0] + '" class="' + (view === x[0] ? 'on' : '') + '" aria-pressed="' + (view === x[0]) + '">' + x[1] + '</button>'; }).join('') + '</div>' +
      '</div>' +
      '<div class="pvrow">' + cards + '</div></div>' +
      '<aside class="panel chgp" aria-label="What changed"><div class="ph"><h2>What changed</h2><a class="btn s" href="#/improve/' + id + '">Open studio</a></div>' +
      '<div class="chips"><span class="pill l">UI ' + ui + '</span><span class="pill rev">UX ' + ux + '</span><span class="pill pass">Total ' + ch.length + '</span></div>' +
      '<div class="scr">' + (ch.length ? ch.map(function (c, k) { return '<button class="chg2" data-act="chg" data-pin="' + (k + 1) + '"><span class="r"><b>' + esc(c.name) + '</b><span class="tag ' + (c.type === 'UI' ? 'ui' : 'ux') + '">' + c.type + '</span></span>' +
        '<span class="xs mut">' + prio(c) + ' · WCAG ' + esc(((E.META.filter(function (m) { return m.id === c.id; })[0] || {}).wcag || '').split(' ')[0]) + '</span>' + (c.notes[0] ? '<span class="sm">' + esc(c.notes[0]) + (c.fixed > 1 ? ' <span class="mut">(+' + (c.fixed - 1) + ' more)</span>' : '') + '</span>' : '') + '</button>'; }).join('') : '<p class="sm mut">No automatic fixes were applied.</p>') +
      (manual.length ? '<div class="grp">STILL NEEDS YOU</div>' + manual.map(function (c) { return '<div class="chg"><div class="r"><b>' + esc(c.name) + '</b><span class="pill g">Manual</span></div><div class="sm mut">' + c.manual + ' item(s) need a person to fix.</div></div>'; }).join('') : '') + '</div>' +
      '<p class="xs mut">UI = how it looks · UX = how it works</p></aside></div></div>' };
  }
  function placePins(box) {
    var f = box.querySelector('iframe'), layer = box.querySelector('.pins'), doc; try { doc = f.contentDocument; } catch (e) { return; }
    if (!doc || !doc.body) return;
    var sc = parseFloat((/scale\(([^)]+)\)/.exec(f.style.transform) || [0, 1])[1]) || 1, left = parseFloat(f.style.left) || 0, after = box.dataset.pins === 'after', sel = UI.chgSel;
    layer.innerHTML = Array.prototype.map.call(doc.querySelectorAll('[data-pin]'), function (el) {
      var r = el.getBoundingClientRect(); if (!r.width && !r.height) return '';
      var x = Math.min(box.clientWidth - 30, Math.max(2, left + r.right * sc - 14)), y = r.top * sc - 14;
      if (y < -20 || y > box.clientHeight) return '';
      var n = el.getAttribute('data-pin');
      return '<button class="pin2 ' + (after ? 'ok' : 'bad') + (sel === n ? ' on' : '') + '" style="left:' + x + 'px;top:' + Math.max(2, y) + 'px" data-act="chg" data-pin="' + n + '" aria-label="Change ' + n + '">' + (after ? ICON.ok : n) + '</button>';
    }).join('');
  }
  function bindPins() {
    $$('.pframe[data-pins]').forEach(function (box) {
      var f = box.querySelector('iframe');
      f.addEventListener('load', function () {
        placePins(box);
        try { f.contentWindow.addEventListener('scroll', function () { placePins(box); }, { passive: true }); } catch (e) {}
      });
    });
  }
  window.addEventListener('resize', function () { setTimeout(function () { $$('.pframe[data-pins]').forEach(placePins); }, 30); });
  function pageStudio(id, vid) {
    var A = getA(id); if (!A) return notFound();
    UI.curId = id; var V = A.versions.filter(function (v) { return v.id === vid; })[0] || A.versions[A.versions.length - 1];
    if (!UI.studio || UI.studio.key !== id + (V ? V.id : '')) UI.studio = { key: id + (V ? V.id : ''), code: V ? V.html : A.html, w: UI.vp || S().viewport, rep: null };
    var st = UI.studio;
    return { nav: 'new', active: 'result', html: '<div class="page fill"><div class="crumb">Your work / ' + esc(A.name) + ' / Studio</div>' +
      '<div class="card head"><div class="tt"><h1>Critique Studio &amp; Component Sandbox</h1><p class="sm mut">Edit the code, watch the preview, and re-run the 12 checks on your change.</p></div>' +
      '<div class="acts"><a class="btn" href="#/' + (V ? 'compare/' + id + '/' + V.id : 'result/' + id) + '">Back</a><button class="btn" data-act="st-reset">Reset code</button><button class="btn" data-act="st-audit">Run audit on this code</button><button class="btn p" data-act="st-save" data-id="' + id + '">Save as new version</button></div></div>' +
      '<div class="work"><div class="edit"><label class="sm" for="code"><b>' + (V ? 'Version ' + V.id : 'Original') + ' code</b></label><textarea id="code" class="code" spellcheck="false">' + esc(st.code) + '</textarea></div>' +
      '<div class="pv"><div class="hrow"><div class="seg" role="group" aria-label="Preview width">' + [[390, 'Mobile'], [768, 'Tablet'], [1024, 'Desktop']].map(function (x) { return '<button data-act="st-vp" data-v="' + x[0] + '" class="' + (+st.w === x[0] ? 'on' : '') + '" aria-pressed="' + (+st.w === x[0]) + '">' + x[1] + '</button>'; }).join('') + '</div></div>' +
      '<div class="pcard" style="flex:1"><div class="stage" id="stg">' + frame(withCss(A, st.code), st.w, 'Live preview') + '</div></div><div class="card" id="stres" style="padding:12px 16px">' + studioRes(st.rep) + '</div></div></div></div>' };
  }
  function studioRes(rep) {
    if (!rep) return '<p class="sm mut">Press “Run audit on this code” to score your edit.</p>';
    return '<div class="hrow"><b>' + rep.summary.pass + ' / ' + rep.summary.total + ' checks passed</b></div><div class="res" style="margin-top:8px">' + rep.checks.map(function (c) { return '<span class="pill ' + STAT[c.status][1] + '" title="' + esc(c.summary) + '">' + esc(c.name) + (c.count ? ' · ' + c.count : '') + '</span>'; }).join('') + '</div>';
  }

  function pageHistory() {
    var rows = DB.audits;
    var d = UI.drawer ? getA(UI.drawer) : null;
    var drawer = '';
    if (d) {
      var agg = {}, found = 0, pgs = pagesOf(d);
      pgs.forEach(function (p) { found += p.report.summary.findings; p.report.checks.forEach(function (c) { if (c.status === 'pass') return; var x = agg[c.id] || (agg[c.id] = { name: c.name, status: c.status, count: 0, pages: 0, summary: c.summary }); x.count += c.count; x.pages++; if (c.status === 'candidateFail') x.status = c.status; }); });
      var top = Object.keys(agg).map(function (k) { return agg[k]; }).sort(function (a, b) { return b.count - a.count; }).slice(0, 3);
      top.forEach(function (c) { if (pgs.length > 1) c.summary = c.count + ' item(s) across ' + c.pages + ' of ' + pgs.length + ' pages.'; });
      var s = { findings: found, candidateFail: Object.keys(agg).length, needsReview: 0 };
      drawer = '<aside class="drawer" aria-label="Explanation"><div class="hrow"><h2>' + esc(d.name) + '</h2><button class="tg" data-act="close" aria-label="Close">×</button></div><p>We found <b>' + s.findings + ' things</b> that may make this ' + (pgs.length > 1 ? 'site' : 'page') + ' harder to use across ' + (s.candidateFail + s.needsReview) + ' checks' + (pgs.length > 1 ? ' on ' + pgs.length + ' pages' : '') + '. Some come from measurements, like contrast; others need a person to judge.</p>' +
        (top.length ? '<h3>Biggest items</h3><ul class="items">' + top.map(function (c) { return '<li><b>' + esc(c.name) + '</b> ' + pill(c.status) + '<div class="sm mut">' + esc(c.summary) + '</div></li>'; }).join('') + '</ul>' : '') +
        '<div class="acts"><a class="btn p" href="#/result/' + d.id + '">Open result</a><a class="btn" href="#/compare/' + d.id + '">Before and after</a></div></aside>';
    }
    var q = (UI.hq || '').toLowerCase(), sort = UI.hsort || 'new';
    var list = rows.filter(function (a) { return !q || (a.name + ' ' + (a.concept || '')).toLowerCase().indexOf(q) > -1; });
    list = list.slice().sort(function (x, y) {
      return sort === 'old' ? x.created - y.created : sort === 'most' ? issueCount(y) - issueCount(x) : sort === 'least' ? issueCount(x) - issueCount(y) : y.created - x.created;
    });
    var SORTS = [['new', 'Newest first'], ['old', 'Oldest first'], ['most', 'Most issues'], ['least', 'Fewest issues']];
    var filter = UI.hfilter ? '<div class="hmenu" role="group" aria-label="Sort">' + SORTS.map(function (x) { return '<button data-act="hsort" data-v="' + x[0] + '" class="' + (sort === x[0] ? 'on' : '') + '" aria-pressed="' + (sort === x[0]) + '">' + x[1] + '</button>'; }).join('') + '</div>' : '';
    var cardH = function (a) {
      var n = issueCount(a);
      return '<div class="card hcard"><h3>' + esc(a.name) + '</h3><p class="sm mut">Date: ' + fmt(a.created) + ' · By: ' + esc(byName()) + (a.pages ? ' · ' + a.pages.length + ' pages' : '') + '</p>' +
        '<p class="sm mut ell">Concept: ' + esc(a.concept || '—') + '</p><div class="hfoot"><span class="pill fail big">' + n + ' Issue' + (n === 1 ? '' : 's') + '</span><button class="btn" data-act="explain" data-id="' + a.id + '">Explanation</button>' +
        '<a class="go" href="#/result/' + a.id + '" aria-label="Open ' + esc(a.name) + '">' + ICON.right + '</a></div></div>';
    };
    return { nav: 'new', active: 'history', html: '<div class="page"><div class="crumb">History</div>' +
      (rows.length ? '<div class="hbar"><label class="sr" for="hq">Search history</label><input id="hq" type="search" class="hsearch" placeholder="Search history" value="' + esc(UI.hq || '') + '">' +
        '<div class="hfw"><button class="btn hf' + (UI.hfilter ? ' on' : '') + '" data-act="hfilter" aria-expanded="' + !!UI.hfilter + '">Filter</button>' + filter + '</div></div>' +
        (list.length ? '<div class="hgrid">' + list.map(cardH).join('') + '</div>' : '<p class="mut">No audits match “' + esc(UI.hq) + '”.</p>') :
        '<div class="card empty"><h2>No history yet</h2><p class="mut">Your audits will appear here.</p><a class="btn p" href="#/work">Add your work</a></div>') + '</div>' + drawer };
  }

  function maskEmail(e) { var m = /^([^@])[^@]*(@.+)$/.exec(e || ''); return m ? m[1] + '******' + m[2] : ''; }
  function maskPhone(p) {
    var d = String(p || '').replace(/\D/g, ''); if (!d) return '';
    if (/^66/.test(d)) d = d.slice(2); else if (/^0/.test(d)) d = d.slice(1); else return d.slice(0, 2) + '***' + d.slice(-2).replace(/./g, '*');
    return '(+66)' + d.slice(0, 2) + '-***-****';
  }
  function pageSetting() {
    var st = S(), open = UI.setOpen;
    var editor = function (k, type, label, ph, val, multi) {
      return '<div class="setedit"><label class="sr" for="se-' + k + '">' + label + '</label>' +
        (multi ? '<textarea id="se-' + k + '" rows="3" placeholder="' + ph + '">' + esc(val) + '</textarea>' : '<input id="se-' + k + '" type="' + type + '" placeholder="' + ph + '" value="' + esc(val) + '"' + (type === 'password' ? ' autocomplete="new-password"' : '') + '>') +
        (k === 'password' ? '<label class="sr" for="se-password2">Confirm password</label><input id="se-password2" type="password" placeholder="Confirm password" autocomplete="new-password">' : '') +
        '<div class="acts"><button class="btn s" data-act="set-cancel">Cancel</button><button class="btn s p" data-act="set-save" data-k="' + k + '">Save</button></div></div>';
    };
    var valBtn = function (k, shown, empty) { return '<button class="setval' + (shown ? '' : ' empty') + '" data-act="set-open" data-k="' + k + '">' + esc(shown || empty) + '</button>'; };
    var row = function (label, right, k, ed) { return '<div class="setrow"><span class="lb">' + label + '</span>' + right + '</div>' + (open === k ? ed : ''); };
    var bytes = 0; try { bytes = (localStorage.getItem(KEY) || '').length * 2; } catch (e) {}
    var used = bytes > 1048576 ? (bytes / 1048576).toFixed(1) + ' MB' : Math.max(1, Math.round(bytes / 1024)) + ' KB';
    var storage = '<div class="setedit"><p class="sm mut">' + DB.audits.length + ' audit' + (DB.audits.length === 1 ? '' : 's') + ' · about ' + used + ' used in this browser. Nothing is uploaded.</p>' +
      '<div class="acts"><button class="btn s" data-act="data-export">Export all data</button><label class="btn s" for="imp">Import data</label><input id="imp" type="file" accept=".json" hidden><button class="btn s" data-act="data-clear">Delete all audits</button></div></div>';
    return { nav: 'new', active: 'setting', html: '<div class="page"><div class="crumb">Setting</div>' +
      '<section class="card setc"><h2>Account Information</h2>' +
        row('Email', valBtn('email', maskEmail(st.email), 'Add email'), 'email', editor('email', 'email', 'Email', 'name@example.com', st.email || '')) +
        row('Phone', valBtn('phone', maskPhone(st.phone), 'Add phone'), 'phone', editor('phone', 'tel', 'Phone', '08X-XXX-XXXX', st.phone || '')) +
        row('Address', '<button class="btn s" data-act="set-open" data-k="address">' + (st.address ? 'Change address' : 'Add address') + '</button>', 'address', editor('address', 'text', 'Address', 'Your address', st.address || '', true)) + '</section>' +
      '<section class="card setc"><h2>Security setting</h2>' +
        row('Password', '<button class="btn s" data-act="set-open" data-k="password">' + (st.pwHash ? 'Change password' : 'Set password') + '</button>', 'password', editor('password', 'password', 'New password', 'New password (8+ characters)', '')) + '</section>' +
      '<section class="card setc"><h2>Activities</h2>' +
        row('Storage', '<button class="btn s" data-act="set-open" data-k="storage">Manage</button>', 'storage', storage) + '</section></div>' };
  }
  function pageAbout(sec) {
    return { nav: sec || 'service', active: 'work', html: '<div class="page about"><div class="crumb">ProofUI</div>' +
      '<section id="service"><h1>Service</h1><p>ProofUI Audit checks a page against five WCAG 2.2-informed criteria and seven supporting checks, then lets a reviewer decide what is real, what is a false alarm, and what to fix.</p></section>' +
      '<section id="feature"><h1>Feature</h1><p>Paste a public URL or a local fixture. Review each finding (Confirmed, False positive, Needs review, Accepted risk), set a priority, export JSON or Markdown, and see an automatic before/after of the fixes in a Critique Studio.</p></section>' +
      '<section id="faq"><h1>FAQ</h1><details><summary>Is this a WCAG conformance test?</summary><p>No. Results are candidate findings from HTML and CSS analysis. A person should confirm them.</p></details><details><summary>Does it run my scripts?</summary><p>No. Pages are analysed as static HTML and CSS, and previews run without scripts.</p></details><details><summary>Where is my data?</summary><p>In this browser’s local storage only.</p></details></section>' +
      '<section id="contact"><h1>Contact</h1><p>Course final project. Questions or feedback: ask the project team.</p></section></div>',
      after: function () { var e = document.getElementById(sec); if (e && e.scrollIntoView) e.scrollIntoView(); } };
  }
  function notFound() { return { nav: 'new', active: 'work', html: '<div class="page"><div class="card empty"><h2>We could not find that</h2><p class="mut">It may have been deleted or opened from another browser.</p><a class="btn p" href="#/work">Back to your work</a></div></div>' }; }

  /* ---------- router ---------- */
  var ROUTES = {
    '': pageNew, 'new': pageNew, work: pageNew, result: pageResult, improve: pageImprove, compare: pageCompare, studio: pageStudio, history: pageHistory, setting: pageSetting, about: pageAbout
  };
  function render() {
    var p = location.hash.replace(/^#\/?/, '').split('/'), fn = ROUTES[p[0]] || notFound;
    if (p[0] !== 'compare') UI.vp = UI.vp; 
    var out = fn(p[1], p[2]);
    UI.collapsePage = !!out.collapse; $('#app').innerHTML = shell(out.active, out.nav, out.html, out.collapse);
    document.body.classList.toggle('calm', !!S().calm);
    if (out.after) out.after();
    fit();
    var code = $('#code'); if (code) bindStudio();
    var m = $('#main'); if (m && !(p[0] === 'about' && p[1])) m.scrollTop = 0;
    document.title = 'ProofUI Audit' + (p[0] ? ' · ' + p[0] : '');
  }
  window.addEventListener('hashchange', function () { UI.drawer = null; if (location.hash.indexOf('#/compare') !== 0 && location.hash.indexOf('#/studio') !== 0) UI.vp = null; render(); });

  /* ---------- events ---------- */
  function bindStudio() {
    var st = UI.studio, code = $('#code'), t;
    code.addEventListener('input', function () {
      st.code = code.value; clearTimeout(t);
      t = setTimeout(function () { var f = $('#stg iframe'); if (f) f.srcdoc = withCss(getA(location.hash.split('/')[2]), st.code); }, 250);
    });
  }
  document.addEventListener('input', function (e) {
    var b = e.target.getAttribute && e.target.getAttribute('data-bind'); if (b) UI.draft[b] = e.target.value;
    if (e.target.id === 'inote') { UI.note[location.hash.split('/')[2]] = e.target.value; return; }
    if (e.target.id === 'hq') { UI.hq = e.target.value; var pos = e.target.selectionStart; render(); var h = $('#hq'); h.focus(); h.setSelectionRange(pos, pos); }
  });
  document.addEventListener('change', function (e) {
    var t = e.target, k = t.getAttribute && t.getAttribute('data-set');
    if (k) { S()[k] = t.type === 'checkbox' ? t.checked : (k === 'viewport' ? +t.value : t.value); save(); if (k === 'calm') document.body.classList.toggle('calm', t.checked); if (k === 'name') $('.acct').textContent = (t.value || 'P').charAt(0).toUpperCase(); return; }
    if (t.id === 'rounds') { UI.rounds = +t.value; return; }
    if (t.id === 'pgsel') { var A0 = getA(t.dataset.id); usePage(A0, +t.value); UI.pinCache = null; UI.chgSel = null; go('#/' + t.dataset.route + '/' + A0.id); return; }
    if (t.id === 'ver') { var p = location.hash.split('/'); go('#/compare/' + p[2] + '/' + t.value); }
    if ((t.id === 'up' || t.id === 'upd') && t.files.length) loadFiles(Array.prototype.slice.call(t.files));
    if (t.id === 'imp' && t.files[0]) { var r2 = new FileReader(); r2.onload = function () { try { var j = JSON.parse(String(r2.result)); if (!j.audits) throw 0; DB = Object.assign({ settings: {} }, j); DB.settings = Object.assign({ side: false, viewport: 390, name: 'Prim', calm: false }, DB.settings); save(); toast('Imported ' + DB.audits.length + ' audits'); render(); } catch (x) { toast('That file is not a ProofUI export'); } }; r2.readAsText(t.files[0]); }
  });
  document.addEventListener('keydown', function (e) {
    if ((e.key === ' ' || e.key === 'Enter') && e.target.getAttribute && e.target.getAttribute('role') === 'checkbox') { e.preventDefault(); e.target.click(); }
  });
  function pickRec(A, mode) {
    var P = UI.pick[A.id] = {};
    A.report.checks.forEach(function (c) {
      if (c.status === 'pass' || A.dec[c.id] === 'False positive' || A.dec[c.id] === 'Accepted risk') return;
      if (mode === 'all' || (mode === 'rec' && (c.status === 'candidateFail' || A.dec[c.id] === 'Confirmed'))) P[c.id] = true;
    });
  }
  function runAudit() {
    var d = UI.draft, html = d.html, css = d.tab === 'fixture' ? d.css || '' : '', url = '';
    if (d.tab === 'fixture') { if (!html.trim()) { toast('Upload your source code first.'); return; } finish(); return; }
    if (!/^https?:\/\/\S+$/i.test(d.url.trim())) { toast('Enter a full URL that starts with http:// or https://'); return; }
    busy(true, 'Fetching the page…');
    fetch('/api/fetch?url=' + encodeURIComponent(d.url.trim())).then(function (r) { return r.text().then(function (t) { var j; try { j = JSON.parse(t); } catch (x) { throw new Error('URL audits need the local server. Run “node server.js”.'); } if (!r.ok) throw new Error(j.error || 'Could not load the page'); return j; }); })
      .then(function (j) { html = injectBase(j.html, j.finalUrl); css = j.css; url = j.finalUrl; busy(false); finish(); })
      .catch(function (e) { busy(false); toast(e.message); });
    function finish() {
      busy(true, d.pages && d.pages.length > 1 ? 'Checking ' + d.pages.length + ' pages and preparing fixes…' : 'Running 12 checks and preparing fixes…');
      setTimeout(function () {
        try {
          var A = createAudit({ name: d.tab === 'fixture' ? d.name.trim() : '', concept: d.goal.trim(), context: { goal: d.goal.trim(), keywords: d.keywords.trim(), theme: d.theme.trim(), audience: d.audience.trim(), other: d.other.trim() }, mode: d.tab === 'url' ? 'url' : 'fixture', url: url || d.url.trim(), html: html, css: css, pages: d.tab === 'fixture' ? d.pages : null, path: d.pages && d.pages[0] ? d.pages[0].path : '', sample: html === window.PROOF_SAMPLE });
          UI.draft = EMPTY_DRAFT(d.tab); busy(false); go('#/result/' + A.id);
        } catch (e) { busy(false); toast('Something went wrong while auditing: ' + e.message); }
      }, 350);
    }
  }
  var ACT = {
    side: function () { if (UI.collapsePage) UI.sideOpen = !UI.sideOpen; else { S().side = !S().side; save(); } render(); },
    tab: function (el) { UI.draft.tab = el.dataset.v; render(); },
    sample: function () { var d = UI.draft; d.html = window.PROOF_SAMPLE; d.css = ''; d.files = []; d.paste = false; d.name = 'Students website'; d.goal = d.goal || 'Students submit assignments to professors'; render(); },
    'sample-run': function () { UI.draft = Object.assign(EMPTY_DRAFT(), { name: 'Students website', goal: 'Students submit assignments to professors', html: window.PROOF_SAMPLE }); runAudit(); },
    paste: function () { var d = UI.draft; d.paste = !d.paste; d.files = []; d.css = ''; render(); },
    run: runAudit,
    selc: function (el) { var id = location.hash.split('/')[2]; UI.sel[id] = el.dataset.id; var y = $('#main').scrollTop; render(); $('#main').scrollTop = y; },
    dec: function (el) { var A = getA(location.hash.split('/')[2]); var c = el.dataset.id, v = el.dataset.v; if (A.dec[c] === v) delete A.dec[c]; else A.dec[c] = v; save(); var y = $('#main').scrollTop; render(); $('#main').scrollTop = y; toast(A.dec[c] ? 'Marked “' + v + '”' : 'Decision cleared'); },
    prio: function (el) { var A = getA(location.hash.split('/')[2]); var c = el.dataset.id, v = el.dataset.v; if (A.prio[c] === v) delete A.prio[c]; else A.prio[c] = v; save(); var y = $('#main').scrollTop; render(); $('#main').scrollTop = y; },
    rerun: function (el) { var A = getA(el.dataset.id); busy(true, 'Re-running checks…'); setTimeout(function () { A.report = E.audit(A.html, { extraCss: A.extraCss }); save(); busy(false); render(); toast('Audit refreshed'); }, 250); },
    'exp-json': function (el) { var A = getA(el.dataset.id); download('proofui-' + A.id + '.json', JSON.stringify({ name: A.name, source: A.mode === 'url' ? A.url : 'fixture', created: new Date(A.created).toISOString(), summary: A.report.summary, decisions: A.dec, priorities: A.prio, checks: A.report.checks }, null, 2), 'application/json'); },
    'exp-md': function (el) { var A = getA(el.dataset.id), V = el.dataset.v ? A.versions.filter(function (v) { return v.id === el.dataset.v; })[0] : null; download('proofui-' + A.id + '.md', mdReport(A, V), 'text/markdown'); },
    'dl-html': function (el) { var A = getA(el.dataset.id), V = A.versions.filter(function (v) { return v.id === el.dataset.v; })[0]; download('improved-' + A.id + '-' + V.id + '.html', V.html, 'text/html'); },
    pick: function (el, ev) { var id = location.hash.split('/')[2], A = getA(id); var c = el.dataset.id; if (A.dec[c] === 'False positive' || A.dec[c] === 'Accepted risk') { toast('You marked this “' + A.dec[c] + '”. Change the decision on the Result page to include it.'); return; } var P = UI.pick[id]; if (P[c]) delete P[c]; else P[c] = true; var sc = $('.scr'); var y = sc ? sc.scrollTop : 0; render(); var s2 = $('.scr'); if (s2) s2.scrollTop = y; },
    'pick-rec': function (el) { pickRec(getA(el.dataset.id), 'rec'); render(); }, 'pick-all': function (el) { pickRec(getA(el.dataset.id), 'all'); render(); }, 'pick-none': function (el) { UI.pick[el.dataset.id] = {}; render(); },
    improve: function (el) {
      var A = getA(el.dataset.id), P = UI.pick[A.id] || {}, ids = A.report.checks.filter(function (c) { return P[c.id] && c.status !== 'pass'; }).map(function (c) { return c.id; });
      if (!ids.length) { toast('Select at least one issue.'); return; }
      busy(true, 'Applying ' + ids.length + ' improvement' + (ids.length === 1 ? '' : 's') + '…');
      setTimeout(function () { try { var V = doImprove(A, ids, (UI.note && UI.note[A.id]) || '', UI.rounds || 3); UI.pinCache = null; busy(false); UI.view = 'both'; go('#/compare/' + A.id + '/' + V.id); } catch (e) { busy(false); toast('Could not apply the improvements: ' + e.message); } }, 400);
    },
    view: function (el) { UI.view = el.dataset.v; render(); },
    vp: function (el) { UI.vp = +el.dataset.v; render(); },
    studio: function (el) { UI.studio = null; go('#/studio/' + el.dataset.id + (el.dataset.v ? '/' + el.dataset.v : '')); },
    'st-vp': function (el) { UI.studio.w = +el.dataset.v; UI.vp = UI.studio.w; var code = UI.studio.code; render(); },
    'st-reset': function () { var p = location.hash.split('/'), A = getA(p[2]), V = A.versions.filter(function (v) { return v.id === p[3]; })[0]; UI.studio.code = V ? V.html : A.html; UI.studio.rep = null; render(); },
    'st-audit': function () { var A = getA(location.hash.split('/')[2]); UI.studio.rep = E.audit(UI.studio.code, { extraCss: A.extraCss }); $('#stres').innerHTML = studioRes(UI.studio.rep); },
    'st-save': function (el) {
      var A = getA(el.dataset.id), code = UI.studio.code, rep = E.audit(code, { extraCss: A.extraCss });
      var V = { id: 'v' + (A.versions.length + 1), created: Date.now(), checks: [], html: code, changes: [], before: A.report.summary, after: rep.summary, afterReport: rep, note: 'Edited in Studio' };
      A.versions.push(V); save(); UI.studio = null; toast('Saved as ' + V.id); go('#/compare/' + A.id + '/' + V.id);
    },
    explain: function (el) { UI.drawer = el.dataset.id; render(); }, close: function () { UI.drawer = null; render(); },
    chg: function (el) {
      var n = el.dataset.pin; UI.chgSel = UI.chgSel === n ? null : n;
      $$('.chg2').forEach(function (c) { c.classList.toggle('on', c.dataset.pin === UI.chgSel); });
      $$('.pframe[data-pins]').forEach(function (box) {
        var t = null; try { t = UI.chgSel && box.querySelector('iframe').contentDocument.querySelector('[data-pin="' + UI.chgSel + '"]'); } catch (e) {}
        if (t) t.scrollIntoView({ block: 'center' });
        placePins(box);
      });
      if (UI.chgSel && el.classList.contains('pin2')) { var c = $('.chg2[data-pin="' + UI.chgSel + '"]'); if (c) c.scrollIntoView({ block: 'nearest' }); }
    },
    'save-ver': function (el) { var A = getA(el.dataset.id), V = A.versions.filter(function (v) { return v.id === el.dataset.v; })[0]; if (!V) return; V.saved = true; save(); render(); toast('Saved as version ' + V.id + (A.pages ? ' of ' + A.path : '')); },
    'exp-all': function (el) {
      var A = getA(el.dataset.id), parts = pagesOf(A).map(function (p) {
        var X = Object.assign({}, A, p, { name: A.pages ? A.name + ' / ' + p.path : A.name }); return mdReport(X, p.versions[p.versions.length - 1]);
      });
      download('proofui-' + A.name.replace(/[^\w-]+/g, '-') + '.md', parts.join('\n\n---\n\n'), 'text/markdown');
    },
    hfilter: function () { UI.hfilter = !UI.hfilter; render(); },
    hsort: function (el) { UI.hsort = el.dataset.v; UI.hfilter = false; render(); },
    'data-export': function () { download('proofui-data.json', JSON.stringify(DB, null, 2), 'application/json'); },
    'set-open': function (el) { var k = el.dataset.k; UI.setOpen = UI.setOpen === k ? null : k; render(); var f = $('#se-' + k); if (f) f.focus(); },
    'set-cancel': function () { UI.setOpen = null; render(); },
    'set-save': function (el) {
      var k = el.dataset.k, v = ($('#se-' + k).value || '').trim();
      if (k === 'email' && v && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v)) { toast('Enter a valid email address'); return; }
      if (k === 'phone' && v && String(v).replace(/\D/g, '').length < 9) { toast('Enter a valid phone number'); return; }
      if (k === 'password') {
        var raw = $('#se-password').value;
        if (raw.length < 8) { toast('Use at least 8 characters'); return; }
        if (raw !== $('#se-password2').value) { toast('The passwords do not match'); return; }
        if (!window.crypto || !crypto.subtle) { toast('This browser cannot store a password securely here'); return; }
        crypto.subtle.digest('SHA-256', new TextEncoder().encode(raw)).then(function (h) {
          S().pwHash = Array.prototype.map.call(new Uint8Array(h), function (b) { return b.toString(16).padStart(2, '0'); }).join('');
          save(); UI.setOpen = null; render(); toast('Password saved');
        });
        return;
      }
      S()[k] = v; save(); UI.setOpen = null; render(); toast(v ? 'Saved' : 'Removed');
    },
    'data-clear': function () { if (confirm('Delete all audits stored in this browser?')) { DB.audits = []; save(); toast('All audits deleted'); render(); } }
  };
  document.addEventListener('click', function (e) {
    var el = e.target.closest ? e.target.closest('[data-act]') : null; if (!el || !ACT[el.dataset.act]) return;
    if (el.tagName === 'A') return; ACT[el.dataset.act](el, e);
  });

  load(); render();
  window.__proofui = { get db() { return DB; } };
})();
