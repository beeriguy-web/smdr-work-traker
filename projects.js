/* שמדר – רשימת הפרויקטים מהלוח (28.12.2026, בקשת גיא):
 * הלוח של גיא כותב את רשימת הפרויקטים ללשונית "פרויקטים" בגיליון אנשי הקשר בכל טעינה של דוח פריוריטי.
 * כאן: טוענים אותה (SHEETS_API?type=projects), שומרים עותק במכשיר, ומחברים לכל טופס:
 *   בוחרים לקוח → בשדה הפרויקט נפתחת רשימה של הפרויקטים של הלקוח בשמות המדויקים מהלוח →
 *   מספר הפרויקט נמלא לבד וננעל. פרויקט שלא ברשימה: כותבים ידנית, ומופיעה אזהרה לבדוק את המספר.
 * עם סקריפט ישן (בלי type=projects) הרשימה ריקה והטפסים עובדים בדיוק כמו קודם.
 */
(function () {
  if (window.SmdrProjects) return;
  const API = 'https://script.google.com/macros/s/AKfycbxy_ApQma-kWOy05t8XaoukNeIr44z9KluSRdw4niWlX-9MbERgC1P9o9alMA3KH4o5/exec';
  const KEY = 'smdr_projects_cache_v1';
  const P = { list: [], ok: false, subs: [] };

  const clean = s => String(s || '').replace(/[\u200B-\u200F\u202A-\u202E\u2060-\u206F\uFEFF]/g, '');
  const norm = s => clean(s).replace(/בע["'״׳]?מ/g, ' ').replace(/["'״׳.,:;()\[\]\-–_/\\]/g, ' ').replace(/\s+/g, ' ').trim();
  const toks = s => norm(s).split(' ').filter(Boolean);
  const nk = s => norm(s).replace(/\s/g, '');
  // PR26000029 / PR26-29 / 26-29 / 2629 → "26-29"
  function shortPr(v) {
    const s = clean(v).toUpperCase().replace(/\s/g, '').replace(/^PR/, '');
    let m = s.match(/^(\d{2})0*(\d{1,4})$/); if (m && s.length >= 6) return m[1] + '-' + String(+m[2]);
    m = s.match(/^(\d{2})-0*(\d{1,4})$/); if (m) return m[1] + '-' + String(+m[2]);
    m = s.match(/^(\d{2})(\d{2})$/); if (m) return m[1] + '-' + String(+m[2]);
    return '';
  }

  function setList(rows, fromNet) {
    const L = [];
    (rows || []).forEach(r => {
      const pr = shortPr(r.pr || r.prFull || '');
      const project = clean(r.project).trim(), client = clean(r.client).trim();
      if (project && pr) L.push({ client, project, pr, src: r.src === 'manual' ? 'manual' : 'board' });
    });
    P.list = L; P.ok = true;
    if (fromNet) try { localStorage.setItem(KEY, JSON.stringify({ at: Date.now(), rows: L })); } catch (e) {}
    P.subs.forEach(f => { try { f(); } catch (e) {} });
  }
  try { const c = JSON.parse(localStorage.getItem(KEY) || 'null'); if (c && Array.isArray(c.rows)) setList(c.rows, false); } catch (e) {}
  P.ready = fetch(API + '?type=projects').then(r => r.json()).then(d => {
    // the old script ignores type=projects and answers with the contacts (company/name) – then there is no list
    if (Array.isArray(d) && (!d.length || 'project' in d[0])) {
      // v8 of the script tells board rows from manual ones (src) and can save a manual project
      P.canAdd = !!(d.length && 'src' in d[0]);
      setList(d, true);
    }
  }).catch(() => {});

  // how well a typed client name matches a client name from the board (Sheet company names and board names differ a little)
  function cscore(a, b) {
    const x = toks(a), y = toks(b);
    if (!x.length || !y.length) return 0;
    if (x.join('') === y.join('')) return 100;
    let n = 0; while (n < x.length && n < y.length && x[n] === y[n]) n++;
    if (n && n === Math.min(x.length, y.length)) return 50 + n;
    return n >= 2 ? n : 0;
  }
  function forClient(client) {
    if (!String(client || '').trim()) return [];
    let best = 0; const sc = new Map();
    P.list.forEach(r => { if (!sc.has(r.client)) { const s = cscore(client, r.client); sc.set(r.client, s); if (s > best) best = s; } });
    return best ? P.list.filter(r => sc.get(r.client) === best) : [];
  }
  // the board row for this project name (of this client when one is given)
  function find(client, project) {
    const k = nk(project); if (!k) return null;
    const pool = forClient(client);
    return (pool.length ? pool : P.list).find(r => nk(r.project) === k) || null;
  }
  // '' = fine / nothing to say; otherwise a warning (project not in the list, or its number differs)
  function problem(client, project, num) {
    if (!P.ok || !P.list.length || !String(project || '').trim()) return '';
    const r = find(client, project);
    if (!r) return 'הפרויקט לא ברשימת הפרויקטים מהלוח – בדוק שמספר הפרויקט נכון';
    const s = shortPr(num);
    if (s && s !== r.pr) return 'מספר הפרויקט שונה מהלוח (שם: PR' + r.pr + ') – בדוק';
    return '';
  }
  // the name is exactly a client from the project list (not a new company)
  function isClient(name) { const k = nk(name); return !!k && P.list.some(r => nk(r.client) === k); }
  // clients that are in the project list but have no contacts in the Sheet (e.g. ש.אלרוי) – added to the client dropdowns
  function extraClients(names) {
    names = names || []; const seen = new Set(), out = [];
    P.list.forEach(r => {
      if (!r.client || seen.has(r.client)) return; seen.add(r.client);
      if (!names.some(n => cscore(n, r.client) > 0)) out.push(r.client);
    });
    return out;
  }
  // a project typed by hand (not on the board) that was sent: save it to the manual list in the Sheet,
  // so next time it is in the dropdown. Not when its name or its number is already in the list.
  function remember(client, project, num) {
    try {
      const pr = shortPr(num), pj = clean(project).trim(), cl = clean(client).trim();
      if (!P.canAdd || !pr || !pj || !cl) return;
      if (find(cl, pj) || P.list.some(r => r.pr === pr)) return;
      P.list.push({ client: cl, project: pj, pr, src: 'manual' });
      try { localStorage.setItem(KEY, JSON.stringify({ at: Date.now(), rows: P.list })); } catch (e) {}
      P.subs.forEach(f => { try { f(); } catch (e) {} });
      fetch(API, { method: 'POST', body: JSON.stringify({ type: 'project', client: cl, project: pj, pr: 'PR' + pr }) }).catch(() => {});
    } catch (e) {}
  }
  function confirmSend(client, project, num) {
    const w = problem(client, project, num); if (!w) return true;
    return confirm('⚠ ' + w + '.\n\nפרויקט: ' + project + '\nמספר פרויקט: ' + (shortPr(num) ? 'PR' + shortPr(num) : '(ריק)') + '\n\nלהמשיך?');
  }

  /* ---------- the dropdown ---------- */
  const esc = s => String(s == null ? '' : s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  let box = null, boxFor = null, act = -1;
  function ensureBox() {
    if (box) return box;
    box = document.createElement('div');
    box.className = 'pj-box';
    box.addEventListener('mousedown', e => {
      const it = e.target.closest('.pj-it');
      if (!it) { boxFor && (boxFor._pjKeep = Date.now()); return; }
      e.preventDefault();
      if (boxFor) boxFor._pjPick(+it.dataset.i);
    });
    document.body.appendChild(box);
    const css = document.createElement('style');
    css.textContent = '.pj-box{position:fixed;z-index:9999;display:none;background:#fff;border:1px solid #e3cfcf;border-radius:8px;box-shadow:0 6px 18px rgba(0,0,0,.14);max-height:300px;overflow-y:auto;overscroll-behavior:contain;direction:rtl;text-align:right;font-family:inherit}' +
      '.pj-hd{padding:6px 10px;font-size:12px;color:#888;border-bottom:1px solid #f1e3e3}' +
      '.pj-it{padding:7px 10px;cursor:pointer;font-size:14px;border-bottom:1px solid #f7eeee;display:flex;justify-content:space-between;gap:12px}.pj-it:last-child{border-bottom:0}' +
      '.pj-it:hover,.pj-it.on{background:#FBE4E4}.pj-it small{color:#BC2129;direction:ltr;unicode-bidi:isolate;white-space:nowrap;font-weight:600}.pj-it .pj-c{display:block;color:#888;font-size:11px}' +
      'input.pj-lock{background:#f3f4f6!important;cursor:default}' +
      '.pj-warn{color:#b26a00;font-size:12px;margin-top:4px;display:none}';
    document.head.appendChild(css);
    // scrolling the list itself must not close it; when the page scrolls, the list follows its field
    window.addEventListener('scroll', e => {
      if (!boxFor || box.style.display === 'none') return;
      if (e.target === box || (e.target.nodeType === 1 && box.contains(e.target))) return;
      place(boxFor);
    }, true);
    window.addEventListener('resize', () => hide());
    return box;
  }
  function hide() { if (box) box.style.display = 'none'; boxFor = null; act = -1; }
  function show(input, items, allClients) {
    ensureBox();
    if (!items.length) { hide(); return; }
    boxFor = input; act = -1;
    box.innerHTML = (allClients ? '<div class="pj-hd">כל הפרויקטים מהלוח (לא נמצאו פרויקטים ללקוח הזה)</div>' : '') +
      items.map((r, i) => `<div class="pj-it" data-i="${i}"><span>${esc(r.project)}${allClients ? `<span class="pj-c">${esc(r.client)}</span>` : ''}</span><small>PR${esc(r.pr)}</small></div>`).join('');
    box.style.display = 'block';
    place(input);
    input._pjItems = items;
  }
  function place(input) {
    const rc = input.getBoundingClientRect(), vh = window.innerHeight;
    if (rc.bottom < 0 || rc.top > vh) { hide(); return; }
    const w = Math.max(rc.width, 260), below = vh - rc.bottom - 8, above = rc.top - 8;
    // open upwards when there is little room under the field
    if (below < 160 && above > below) {
      const h = Math.min(300, above);
      box.style.maxHeight = h + 'px';
      box.style.top = Math.max(4, rc.top - 2 - Math.min(h, box.scrollHeight)) + 'px';
    } else {
      box.style.maxHeight = Math.max(120, Math.min(300, below)) + 'px';
      box.style.top = (rc.bottom + 2) + 'px';
    }
    box.style.width = w + 'px';
    box.style.left = Math.max(4, rc.right - w) + 'px';
  }

  const isOpen = el => !!(box && boxFor === el && box.style.display !== 'none');
  // for fields that call show() themselves: close on blur, unless the press was on the list's scrollbar
  function blurHide(el) {
    setTimeout(() => {
      if (boxFor === el && el._pjKeep && Date.now() - el._pjKeep < 600) { el._pjKeep = 0; el.focus({ preventScroll: true }); return; }
      if (boxFor === el) hide();
    }, 150);
  }

  /* bind one form:
     o.client(): client name · o.projectEl · o.getNum() / o.setNum(short) · o.numEl (locked when picked) · o.warnEl
     o.setClient(name) (optional – fills an empty client) · o.onPick(row) (optional) */
  function bind(o) {
    const el = o.projectEl; if (!el || el._pj) return; el._pj = o;
    el.setAttribute('autocomplete', 'off');
    const items = () => {
      const q = nk(el.value), mine = forClient(o.client());
      let all = false, L = mine;
      if (!L.length) { L = P.list; all = true; }
      if (q && !L.some(r => nk(r.project) === q)) { const f = L.filter(r => nk(r.project).includes(q) || nk(r.client).includes(q)); if (f.length) L = f; }
      return { L: L.slice(0, 80), all };
    };
    const open = () => { if (!P.list.length) return; const x = items(); show(el, x.L, x.all); };
    el._pjPick = i => {
      const r = (el._pjItems || [])[i]; if (!r) return;
      hide();
      el._pjPicking = true;   // the input event below must not open the list again
      try {
        el.value = r.project;
        el.dispatchEvent(new Event('input', { bubbles: true }));
        el.dispatchEvent(new Event('change', { bubbles: true }));
        if (o.setClient && !String(o.client() || '').trim()) o.setClient(r.client);
        if (o.onPick) o.onPick(r);
      } finally { el._pjPicking = false; }
      hide();
      sync(o, true);
    };
    const openIfClosed = () => { if (!isOpen(el)) open(); };
    el.addEventListener('focus', openIfClosed);
    el.addEventListener('click', openIfClosed);
    el.addEventListener('input', () => { if (!el._pjPicking) open(); sync(o); });
    el.addEventListener('blur', () => setTimeout(() => {
      // a press on the list's scrollbar takes the focus for a moment – keep the list open and give the focus back
      if (boxFor === el && el._pjKeep && Date.now() - el._pjKeep < 600) { el._pjKeep = 0; el.focus({ preventScroll: true }); return; }
      if (boxFor === el) hide(); sync(o);
    }, 120));
    el.addEventListener('keydown', e => {
      if (!box || boxFor !== el || box.style.display === 'none') return;
      const its = box.querySelectorAll('.pj-it'); if (!its.length) return;
      if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
        e.preventDefault(); act = (act + (e.key === 'ArrowDown' ? 1 : -1) + its.length) % its.length;
        its.forEach((x, i) => x.classList.toggle('on', i === act)); its[act].scrollIntoView({ block: 'nearest' });
      } else if (e.key === 'Enter' && act >= 0) { e.preventDefault(); e.stopPropagation(); el._pjPick(act); }
      else if (e.key === 'Escape') hide();
    }, true);
    B.push(o);
    sync(o);
  }
  const B = [];
  // lock the number when the project is one of the board's projects; unlock (and warn) otherwise
  function sync(o, picked) {
    const el = o.projectEl, r = P.list.length ? find(o.client(), el.value) : null;
    const n = o.numEl;
    if (r) {
      if (shortPr(o.getNum()) !== r.pr) o.setNum(r.pr);
      if (n) { n.readOnly = true; n.classList.add('pj-lock'); n.title = 'נמלא אוטומטית מרשימת הפרויקטים בלוח'; }
      o._locked = true;
    } else if (o._locked) {
      o._locked = false;
      if (n) { n.readOnly = false; n.classList.remove('pj-lock'); n.title = ''; }
      if (!picked) o.setNum('');
    }
    if (o.warnEl) {
      const w = problem(o.client(), el.value, o.getNum());
      o.warnEl.textContent = w ? '⚠ ' + w : '';
      o.warnEl.style.display = w ? 'block' : 'none';
    }
    o._last = o.client() + '|' + el.value + '|' + o.getNum();
  }
  // values set by code (drafts, opening a saved form) – re-check now and then
  setInterval(() => B.forEach(o => { if (o.projectEl.isConnected && o._last !== o.client() + '|' + o.projectEl.value + '|' + o.getNum()) sync(o); }), 800);
  P.subs.push(() => B.forEach(o => sync(o)));

  // the Sheet company (contacts) that is this board client, or the board name itself
  function matchCompany(name, companies) {
    let best = 0, hit = '';
    (companies || []).forEach(c => { const s = cscore(name, c); if (s > best) { best = s; hit = c; } });
    return hit || name;
  }
  Object.assign(P, { shortPr, matchCompany, cscore, forClient, find, problem, confirmSend, remember, extraClients, isClient, bind, sync, show, hide, isOpen, blurHide,
    onChange: f => P.subs.push(f) });
  window.SmdrProjects = P;
})();
