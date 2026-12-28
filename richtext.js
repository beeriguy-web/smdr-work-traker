/* שמדר – שדות טקסט חופשי (28.12.2026, בקשת גיא):
 *  - הדגשה (B / Ctrl+B) של מילים מסומנות, נשמרת גם ב-PDF
 *  - גופן 16px
 *  - השדה גדל אוטומטית עם כל שורה חדשה
 * הטקסט נשאר טקסט רגיל בתוך ה-textarea (כל הקוד הקיים ממשיך לקרוא .value כמו קודם).
 * ההדגשה נשמרת עם שני תווים בלתי נראים ברוחב אפס: \u2062 = תחילת הדגשה, \u2063 = סוף הדגשה.
 * על המסך: שכבה מתחת ל-textarea מציירת את אותו טקסט בדיוק (אותו גופן, אותה עטיפה), והמילים המודגשות
 * מקבלות קו מתאר (text-stroke) שלא משנה את רוחב האותיות – כך הסמן נשאר מיושר.
 * ב-PDF: SmdrRT.html(text) מחזיר HTML מוגן עם <b>. במייל התווים פשוט לא נראים.
 */
(function () {
  if (window.SmdrRT) return;
  const B0 = '\u2062', B1 = '\u2063', MK = /[\u2062\u2063]/g;
  const VAL = Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, 'value');
  const ESC = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' };

  // escaped HTML, bold runs as <b> (or <span class=rt-b> for the on-screen layer, keeping the markers)
  function render(s, screen) {
    s = String(s == null ? '' : s);
    let out = '', open = false;
    const on = screen ? '<span class="rt-b">' : '<b>', off = screen ? '</span>' : '</b>';
    for (const ch of s) {
      if (ch === B0) { if (screen) out += ch; if (!open) { out += on; open = true; } }
      else if (ch === B1) { if (open) { out += off; open = false; } if (screen) out += ch; }
      else if (ch === '\n' && open) out += off + '\n' + on;
      else out += ESC[ch] || ch;
    }
    if (open) out += off;
    return screen ? out : out.replace(/<b><\/b>/g, '');
  }
  const html = s => render(s, false);
  const strip = s => String(s == null ? '' : s).replace(MK, '');

  // is every visible character in [a,b) bold?
  function allBold(v, a, b) {
    let open = false, any = false;
    for (let i = 0; i < b; i++) {
      const c = v[i];
      if (c === B0) open = true; else if (c === B1) open = false;
      else if (i >= a) { if (!/\s/.test(c)) { any = true; if (!open) return false; } }
    }
    return any;
  }

  function toggle(ta) {
    if (!ta) return;
    ta.focus();
    const v = VAL.get.call(ta);
    let a = ta.selectionStart, b = ta.selectionEnd;
    if (a === b) {   // no selection: the word under the caret
      const w = c => c && !/\s/.test(c) && c !== B0 && c !== B1;
      while (a > 0 && w(v[a - 1])) a--;
      while (b < v.length && w(v[b])) b++;
      if (a === b) return;
    }
    while (a < b && /\s/.test(v[a])) a++;
    while (b > a && /\s/.test(v[b - 1])) b--;
    if (a === b) return;
    const mid = v.slice(a, b).replace(MK, '');
    const ins = allBold(v, a, b) ? B1 + mid + B0 : B0 + mid + B1;
    ta.setSelectionRange(a, b);
    let ok = false;
    try { ok = document.execCommand('insertText', false, ins); } catch (e) {}
    if (!ok || VAL.get.call(ta).slice(a, a + ins.length) !== ins) {   // fallback (no undo)
      VAL.set.call(ta, v.slice(0, a) + ins + v.slice(b));
      ta.dispatchEvent(new Event('input', { bubbles: true }));
    }
    ta.setSelectionRange(a + 1, a + 1 + mid.length);
    upd(ta);
  }

  const COPY = ['fontFamily', 'fontSize', 'fontWeight', 'fontStyle', 'lineHeight', 'letterSpacing', 'wordSpacing', 'textIndent', 'textAlign', 'direction', 'tabSize',
    'paddingTop', 'paddingRight', 'paddingBottom', 'paddingLeft', 'borderTopWidth', 'borderRightWidth', 'borderBottomWidth', 'borderLeftWidth',
    'borderTopLeftRadius', 'borderTopRightRadius', 'borderBottomLeftRadius', 'borderBottomRightRadius', 'boxSizing'];

  function place(ta) {
    const bd = ta._rtbd; if (!bd) return;
    bd.style.top = ta.offsetTop + 'px'; bd.style.left = ta.offsetLeft + 'px';
    bd.style.width = ta.offsetWidth + 'px'; bd.style.height = ta.offsetHeight + 'px';
  }
  function grow(ta) {
    if (!ta.offsetParent) return;   // hidden – grown when it shows
    const cs = getComputedStyle(ta), sy = window.scrollY;
    const bord = parseFloat(cs.borderTopWidth) + parseFloat(cs.borderBottomWidth);
    const pad = parseFloat(cs.paddingTop) + parseFloat(cs.paddingBottom);
    ta.style.height = 'auto';
    const h = cs.boxSizing === 'border-box' ? ta.scrollHeight + bord : ta.scrollHeight - pad;
    ta.style.height = Math.ceil(h) + 'px';
    if (window.scrollY !== sy) window.scrollTo(window.scrollX, sy);
  }
  function upd(ta) {
    const bd = ta._rtbd; if (!bd) return;
    bd.innerHTML = render(VAL.get.call(ta), true) + '\n';
    grow(ta); place(ta);
  }
  let pend = new Set(), raf = 0;
  function sched(ta) { pend.add(ta); if (!raf) raf = requestAnimationFrame(() => { raf = 0; const p = pend; pend = new Set(); p.forEach(t => t.isConnected && upd(t)); }); }

  function attach(ta, opt) {
    if (!ta || ta._rtbd || ta.tagName !== 'TEXTAREA') return;
    opt = opt || {};
    const cs0 = getComputedStyle(ta), bg = cs0.backgroundColor, fg = cs0.color;
    const wrap = document.createElement('div');
    wrap.className = 'rt-wrap';
    ta.parentNode.insertBefore(wrap, ta);
    const bd = document.createElement('div');
    bd.className = 'rt-bd'; bd.setAttribute('aria-hidden', 'true');
    wrap.appendChild(bd); wrap.appendChild(ta);
    ta.classList.add('rt-ta');
    if (opt.btn) {
      ta.style.paddingLeft = '36px';
      const b = document.createElement('button');
      b.type = 'button'; b.className = 'rt-btn'; b.tabIndex = -1; b.textContent = 'B'; b.title = 'הדגשה (Ctrl+B)';
      b.addEventListener('mousedown', e => e.preventDefault());
      b.addEventListener('click', () => toggle(ta));
      wrap.appendChild(b);
      b.style.top = (ta.offsetTop + 5) + 'px';
    }
    const cs = getComputedStyle(ta);
    COPY.forEach(k => { bd.style[k] = cs[k]; });
    bd.style.background = bg && bg !== 'rgba(0, 0, 0, 0)' ? bg : '#fff';
    bd.style.color = fg; ta.style.caretColor = fg;
    ta._rtbd = bd;
    Object.defineProperty(ta, 'value', {
      configurable: true,
      get() { return VAL.get.call(this); },
      set(x) { VAL.set.call(this, x); sched(this); }
    });
    ta.addEventListener('input', () => upd(ta));
    ta.addEventListener('focus', () => upd(ta));
    ta.addEventListener('keydown', e => {
      if ((e.ctrlKey || e.metaKey) && !e.altKey && !e.shiftKey && (e.code === 'KeyB' || /^[bBנ]$/.test(e.key))) { e.preventDefault(); toggle(ta); }
    });
    ta.addEventListener('scroll', () => { bd.scrollTop = ta.scrollTop; });
    if (window.ResizeObserver) new ResizeObserver(() => place(ta)).observe(ta);
    upd(ta);
  }

  let sel = '';
  function scan(root) {
    if (!sel) return;
    (root && root.querySelectorAll ? root : document).querySelectorAll(sel).forEach(t => attach(t, OPT));
    document.querySelectorAll('textarea.rt-ta').forEach(t => { if (t.offsetParent && t._rtH !== t.offsetWidth) { t._rtH = t.offsetWidth; upd(t); } });
  }
  let OPT = {};
  // auto-attach every textarea matching the selector, also ones added later (forms re-render with innerHTML)
  function auto(selector, opt) {
    sel = selector; OPT = opt || {};
    const go = () => { scan(document); new MutationObserver(() => sched2()).observe(document.body, { childList: true, subtree: true }); };
    if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', go); else go();
    window.addEventListener('resize', () => document.querySelectorAll('textarea.rt-ta').forEach(upd));
    setInterval(() => scan(document), 1500);   // a field that was hidden (closed card / other view) is grown when it shows
  }
  let t2 = 0;
  function sched2() { if (!t2) t2 = setTimeout(() => { t2 = 0; scan(document); }, 30); }

  const css = document.createElement('style');
  css.textContent =
    '.rt-wrap{position:relative;display:block;width:100%}' +
    '.rt-bd{position:absolute;margin:0;border-style:solid;border-color:transparent;white-space:pre-wrap;overflow-wrap:break-word;word-wrap:break-word;overflow:hidden;color:#212529;pointer-events:none;z-index:0}' +
    'textarea.rt-ta{position:relative;z-index:1;font-size:16px;background:transparent!important;color:transparent;-webkit-text-fill-color:transparent;caret-color:#212529;overflow:hidden;resize:none}' +
    'textarea.rt-ta::placeholder{color:#8f959b;-webkit-text-fill-color:#8f959b}' +
    'textarea.rt-ta::selection{background:rgba(188,33,41,.22);color:transparent;-webkit-text-fill-color:transparent}' +
    '.rt-b{-webkit-text-stroke:.6px currentColor}' +
    '.rt-btn{position:absolute;left:5px;z-index:2;width:26px;height:26px;border:1px solid #e3cfcf;background:#fff;border-radius:6px;color:#bc2129;font-weight:800;font-size:15px;line-height:1;cursor:pointer;padding:0}.rt-btn:hover{background:#fbe4e4}';
  (document.head || document.documentElement).appendChild(css);

  window.SmdrRT = { html, strip, toggle, attach, auto, B0, B1, refresh: upd };
})();
