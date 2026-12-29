/***************************************************************
 *  שמדר – גיליון אנשי קשר + מעקבים (גרסה 2, נובמבר 2026)
 *  - אנשי קשר ואדריכלים: בדיוק כמו קודם (לא שונה)
 *  - חדש: מעקבים משותפים לכל המכשירים – לשונית לכל מעקב
 *  - חדש: תמונות סיורים ו-PDF של דוחות נשמרים בגוגל דרייב
 *  - גרסה 3 (23.11.2026): אנשי קשר – עמודת "תפקיד" (E), ואיש קשר שכבר קיים
 *    (אותה חברה + אותו שם) מתעדכן במקום להיכפל; נעילה נגד שמירות במקביל
 *  - גרסה 4 (25.11.2026): לשונית "דרכי תיקון" לדוח סיור באתר – אפשרויות תיקון לכל סעיף
 *  - גרסה 5 (11.12.2026): חברה חדשה נכנסת בסוף הגיליון אחרי 2 שורות רווח
 *  - גרסה 6 (18.12.2026): אדריכלים – אותו משרד + אותו שם מתעדכן (טלפון/מייל) במקום להיכפל;
 *    אדריכל חדש ממשרד קיים נכנס מתחת למשרד, משרד חדש בסוף אחרי 2 שורות רווח;
 *    organizeAll() – סידור חד-פעמי: מקבץ כל חברה / משרד יחד עם 2 שורות רווח ביניהם (עם גיבוי)
 *  - גרסה 7 (28.12.2026): רשימת פרויקטים לטפסים – ?type=projects קורא את הלשונית "פרויקטים"
 *    (הלוח של גיא כותב אותה בכל טעינה של דוח פריוריטי: לקוח | פרויקט | מספר פרויקט | מספר בפריוריטי | עודכן)
 *  - גרסה 8 (28.12.2026): פרויקטים שאינם בלוח – חלק ידני בעמודות G–J של הלשונית "פרויקטים"
 *    (לקוח | פרויקט | מספר פרויקט | נוסף). הלוח כותב רק A–E ולא נוגע בחלק הידני.
 *    גיא יכול למלא שם שורות ביד; פרויקט שנכתב ידנית בטופס ונשלח נוסף לשם אוטומטית ({type:'project'}).
 *  - גרסה 9 (29.12.2026): טופס תלונת לקוח – מעקב חדש "מעקב תלונות" (לשונית בגיליון, משותף לכל המכשירים);
 *    מספרי העבודה שכבר נרשמו לכל פרויקט נשמרים בתוך התלונות עצמן (אין לשונית נפרדת);
 *    תמונות / PDF / סרטון של תלונות נשמרים בדרייב: "שמדר – טפסים" / תלונות - תמונות | תלונות - דוחות | תלונות - סרטונים
 ***************************************************************/
const SHEET_ID = SpreadsheetApp.getActiveSpreadsheet().getId();
const SHEET_NAME = 'contacts';
const ARCH_SHEET_NAME = 'architects';
const PROJ_SHEET_NAME = 'פרויקטים';  // נכתבת מהלוח של גיא – הסקריפט רק קורא
const FIX_SHEET_NAME = 'דרכי תיקון';   // דוח סיור: מזהה סעיף | נושא | סעיף | דרך תיקון   // גיליון האדריכלים – נוצר אוטומטית בפעם הראשונה

// המעקבים: שם פנימי -> שם הלשונית בגיליון
const TRACKERS = {
  handover: 'מעקב מסירות',
  hiarchut: 'מעקב היערכות',
  siyur:    'מעקב סיורים',
  work:     'מעקב עבודות',
  complaints: 'מעקב תלונות'
};
const META_COLS = 3;      // מזהה | עודכן | נמחק
const VIEW_COLS = 10;     // עמודות קריאות (לקוח, פרויקט, תאריך...) – רק לעין, האפליקציה לא קוראת מהן
const DATA_COL  = META_COLS + VIEW_COLS + 1;   // מכאן והלאה: הנתונים המלאים (JSON), מפוצלים לתאים
const CHUNK     = 45000;  // תא בגוגל שיט מחזיק עד 50,000 תווים
const ROOT_FOLDER = 'שמדר – טפסים';   // תיקייה בדרייב לתמונות ולדוחות

/* ============================ דרכי תיקון (דוח סיור באתר) ============================ */
// כל שורה = אפשרות תיקון אחת לסעיף. אפשר לערוך / למחוק / להוסיף שורות ידנית בגיליון.
function getFixSheet_() {
  const ss = SpreadsheetApp.openById(SHEET_ID);
  let sh = ss.getSheetByName(FIX_SHEET_NAME);
  if (!sh) {
    sh = ss.insertSheet(FIX_SHEET_NAME);
    sh.appendRow(['מזהה סעיף', 'נושא', 'סעיף', 'דרך תיקון']);
    sh.setRightToLeft(true);
    sh.getRange(1, 1, 1, 4).setFontWeight('bold');
    sh.setFrozenRows(1);
    sh.setColumnWidth(3, 420); sh.setColumnWidth(4, 420);
  }
  return sh;
}
function readFixes_() {
  const v = getFixSheet_().getDataRange().getValues();
  return v.slice(1).filter(r => String(r[0]).trim() && String(r[3]).trim())
          .map(r => ({ id: String(r[0]).trim(), text: String(r[3]).trim() }));
}
function addFix_(d) {   // {id, g, item, text} – לא מוסיף כפילות
  const lock = LockService.getScriptLock(); lock.waitLock(20000);
  try {
    const sh = getFixSheet_();
    const exists = readFixes_().some(r => r.id === d.id && normKey_(r.text) === normKey_(d.text));
    if (!exists && d.id && d.text) sh.appendRow([d.id, d.g || '', d.item || '', d.text]);
    return { status: 'ok', added: !exists };
  } finally { lock.releaseLock(); }
}
function seedFixes_(rows) {   // רשימת הפתיחה – רק אם הלשונית ריקה
  const lock = LockService.getScriptLock(); lock.waitLock(20000);
  try {
    const sh = getFixSheet_();
    if (sh.getLastRow() > 1 || !rows || !rows.length) return { status: 'ok', seeded: 0 };
    sh.getRange(2, 1, rows.length, 4).setValues(rows.map(r => [r.id, r.g || '', r.item || '', r.text]));
    return { status: 'ok', seeded: rows.length };
  } finally { lock.releaseLock(); }
}

/* ============================ אנשי קשר / אדריכלים (ללא שינוי) ============================ */

// גיליון האדריכלים: עמודות משרד אדריכלים | שם | טלפון | מייל
function getArchSheet() {
  const ss = SpreadsheetApp.openById(SHEET_ID);
  let sh = ss.getSheetByName(ARCH_SHEET_NAME);
  if (!sh) {
    sh = ss.insertSheet(ARCH_SHEET_NAME);
    sh.appendRow(['משרד אדריכלים', 'שם', 'טלפון', 'מייל']);
    sh.setRightToLeft(true);
    sh.getRange(1, 1, 1, 4).setFontWeight('bold');
  }
  return sh;
}

function json_(obj) {
  return ContentService.createTextOutput(JSON.stringify(obj)).setMimeType(ContentService.MimeType.JSON);
}

function doGet(e) {
  const p = (e && e.parameter) || {};

  // מעקב: ?type=trk&name=handover  (אופציונלי: &since=<ms> – רק מה שהשתנה מאז)
  if (p.type === 'trk') return json_(readTracker_(p.name, Number(p.since) || 0));

  // פרויקטים מהלוח (גרסה 7): ?type=projects
  if (p.type === 'projects') return json_(readProjects_());

  // דרכי תיקון לדוח סיור: ?type=fixes
  if (p.type === 'fixes') return json_(readFixes_());

  // קובץ מהדרייב (תמונת סיור): ?type=file&id=<fileId>
  if (p.type === 'file') return json_(readFile_(p.id));

  // אדריכלים – רק לטופס מסירת פרויקטים לתכנון
  if (p.type === 'architects') {
    const data = getArchSheet().getDataRange().getValues();
    // up:1 = הסקריפט מעדכן אדריכל קיים (גרסה 6) – הטפסים שולחים עדכוני טלפון/מייל רק כשהוא קיים
    const rows = data.slice(1).filter(row => row[0] || row[1]).map(row => ({ office: row[0], name: row[1], phone: row[2], email: row[3], up: 1 }));
    return json_(rows);
  }

  // אנשי קשר – בדיוק כמו קודם
  const sheet = SpreadsheetApp.openById(SHEET_ID).getSheetByName(SHEET_NAME);
  const data = sheet.getDataRange().getValues();
  // role תמיד קיים בתשובה (גם ריק) – כך הטפסים יודעים שהסקריפט תומך בתפקידים ובעדכון
  const rows = data.slice(1).filter(row => row[0] || row[1]).map(row => ({ company: row[0], name: row[1], phone: row[2], email: row[3], role: row[4] || '' }));
  return json_(rows);
}

// לשונית "פרויקטים": שורה 1 = כותרות
//   A–E (מהלוח): לקוח | פרויקט | מספר פרויקט (PR26-29) | מספר בפריוריטי (PR26000029) | עודכן
//   G–J (ידני – פרויקטים שאינם בלוח): לקוח | פרויקט | מספר פרויקט | נוסף
const PROJ_MAN_COL = 7;   // G
function readProjects_() {
  const sh = SpreadsheetApp.openById(SHEET_ID).getSheetByName(PROJ_SHEET_NAME);
  if (!sh || sh.getLastRow() < 2) return [];
  const n = sh.getLastRow() - 1, m = PROJ_MAN_COL - 1;
  const vals = sh.getRange(2, 1, n, Math.min(sh.getMaxColumns(), Math.max(sh.getLastColumn(), PROJ_MAN_COL + 3))).getValues().map(r => r.concat(Array(10).fill('')));
  const out = [], boardPr = {}, manual = [];
  vals.forEach(r => {
    if (String(r[1]).trim() && (String(r[2]).trim() || String(r[3]).trim())) {
      const pr = String(r[3]).trim() || String(r[2]).trim();
      out.push({ client: String(r[0]).trim(), project: String(r[1]).trim(), pr: pr, src: 'board' });
      boardPr[prKey_(pr)] = true;
    }
    if (String(r[m]).trim() || String(r[m + 1]).trim() || String(r[m + 2]).trim()) manual.push([r[m], r[m + 1], r[m + 2], r[m + 3]]);
  });
  // פרויקט ידני שנכנס בינתיים לדוח פריוריטי בלוח: השם מהלוח מחליף אותו – השורה הידנית יורדת (החלטת גיא 28.12)
  const keep = manual.filter(r => !(prKey_(r[2]) && boardPr[prKey_(r[2])]));
  if (keep.length !== manual.length) {
    const lock = LockService.getScriptLock();
    if (lock.tryLock(5000)) {
      try {
        const rows = keep.concat(Array(manual.length - keep.length).fill(['', '', '', '']));
        sh.getRange(2, PROJ_MAN_COL, n, 4).clearContent();
        if (rows.length) sh.getRange(2, PROJ_MAN_COL, rows.length, 4).setValues(rows);
      } finally { lock.releaseLock(); }
    }
  }
  keep.forEach(r => {
    if (String(r[1]).trim() && String(r[2]).trim())
      out.push({ client: String(r[0]).trim(), project: String(r[1]).trim(), pr: String(r[2]).trim(), src: 'manual' });
  });
  return out;
}

// מספר פרויקט בצורה אחידה: PR26000029 / PR26-29 / 26-29 → "26-29"
function prKey_(v) {
  const s = String(v || '').toUpperCase().replace(/\s/g, '').replace(/^PR/, '');
  let m = s.match(/^(\d{2})0*(\d{1,4})$/); if (m && s.length >= 6) return m[1] + '-' + Number(m[2]);
  m = s.match(/^(\d{2})-0*(\d{1,4})$/); if (m) return m[1] + '-' + Number(m[2]);
  m = s.match(/^(\d{2})(\d{2})$/); if (m) return m[1] + '-' + Number(m[2]);
  return '';
}

// פרויקט שנכתב ידנית בטופס ונשלח: נוסף לחלק הידני, אלא אם שם הפרויקט או המספר כבר ברשימה
function addProject_(d) {
  const pr = prKey_(d.pr), project = normKey_(d.project), client = normKey_(d.client);
  if (!pr || !project) return { status: 'skipped' };
  const lock = LockService.getScriptLock(); lock.waitLock(20000);
  try {
    const ss = SpreadsheetApp.openById(SHEET_ID);
    let sh = ss.getSheetByName(PROJ_SHEET_NAME);
    if (!sh) sh = ss.insertSheet(PROJ_SHEET_NAME);
    const m = PROJ_MAN_COL;
    if (sh.getMaxColumns() < m + 3) sh.insertColumnsAfter(sh.getMaxColumns(), m + 3 - sh.getMaxColumns());
    if (String(sh.getRange(1, m).getValue()).trim() === '')
      sh.getRange(1, m, 1, 4).setValues([['לקוח (ידני)', 'פרויקט (ידני)', 'מספר פרויקט', 'נוסף']]).setFontWeight('bold');
    const last = sh.getLastRow();
    const vals = last >= 2 ? sh.getRange(2, 1, last - 1, m + 2).getValues() : [];
    const key = s => normKey_(s).replace(/\s/g, '');
    for (const r of vals) {
      if (key(r[1]) === key(project) || prKey_(r[3] || r[2]) === pr) return { status: 'exists' };
      if (key(r[m]) === key(project) || prKey_(r[m + 1]) === pr) return { status: 'exists' };
    }
    // השורה הפנויה הראשונה בחלק הידני
    let row = 2;
    while (row <= last && String(sh.getRange(row, m + 1).getValue()).trim()) row++;
    const d8 = Utilities.formatDate(new Date(), 'Asia/Jerusalem', 'dd.MM.yyyy');
    sh.getRange(row, m, 1, 4).setValues([[client, project, 'PR' + pr, 'מטופס ' + d8]]);
    return { status: 'added' };
  } finally { lock.releaseLock(); }
}

// השוואת שמות: בלי רווחים מיותרים ובלי סימני כיוון בלתי נראים
function normKey_(s) {
  return String(s || '').replace(/[\u200B-\u200F\u202A-\u202E\u2060-\u206F\uFEFF]/g, '').replace(/\s+/g, ' ').trim();
}

function doPost(e) {
  const data = JSON.parse(e.postData.contents);

  // מעקב: רשומה אחת או כמה ({type:'trk', name, recs:[...]} או {type:'trk', name, rec:{...}})
  if (data.type === 'trk') {
    const recs = data.recs || (data.rec ? [data.rec] : []);
    return json_(writeTracker_(data.name, recs));
  }

  // דרכי תיקון: אפשרות חדשה / רשימת פתיחה
  if (data.type === 'fix') return json_(addFix_(data));
  if (data.type === 'fixes_seed') return json_(seedFixes_(data.rows));

  // פרויקט שאינו בלוח (נכתב ידנית בטופס ונשלח) → החלק הידני בלשונית "פרויקטים"
  if (data.type === 'project') return json_(addProject_(data));

  // קובץ לדרייב (תמונה / PDF): {type:'file', folder, filename, mime, b64}
  if (data.type === 'file') return json_(saveFile_(data));

  // אדריכל: אותו משרד + אותו שם → עדכון טלפון/מייל; אחרת מתחת לאדריכלים של אותו משרד; משרד חדש – בסוף אחרי 2 שורות רווח
  if (data.type === 'architect') {
    const lock = LockService.getScriptLock();
    lock.waitLock(20000);
    try {
      const sh = getArchSheet();
      const last = sh.getLastRow();
      const vals = last ? sh.getRange(1, 1, last, 4).getValues() : [];
      const of = normKey_(data.office), nm = normKey_(data.name);
      let lastMatchRow = -1, existRow = -1;
      for (let i = 1; i < vals.length; i++) {
        if (normKey_(vals[i][0]) === of) {
          lastMatchRow = i + 1;
          if (normKey_(vals[i][1]) === nm) existRow = i + 1;
        }
      }
      if (existRow !== -1) {
        const cur = vals[existRow - 1];
        sh.getRange(existRow, 1, 1, 4).setValues([[cur[0], cur[1], data.phone ? data.phone : cur[2], data.email ? data.email : cur[3]]]);
        return json_({status: 'updated'});
      }
      const row = [data.office || '', data.name || '', data.phone || '', data.email || ''];
      if (lastMatchRow === -1) putAfterGap_(sh, last, row);
      else { sh.insertRowAfter(lastMatchRow); sh.getRange(lastMatchRow + 1, 1, 1, 4).setValues([row]); }
      return json_({status: 'added'});
    } finally {
      lock.releaseLock();
    }
  }

  // איש קשר: אם כבר קיים (אותה חברה + אותו שם) – מעדכנים טלפון/מייל/תפקיד; אחרת מוסיפים ליד אנשי הקשר של אותה חברה
  const lock = LockService.getScriptLock();
  lock.waitLock(20000);   // שתי שמירות באותו רגע לא דורסות זו את זו
  try {
    const sheet = SpreadsheetApp.openById(SHEET_ID).getSheetByName(SHEET_NAME);
    if (sheet.getRange(1, 5).getValue() === '') sheet.getRange(1, 5).setValue('תפקיד').setFontWeight('bold');
    const last = sheet.getLastRow();
    const vals = last ? sheet.getRange(1, 1, last, 5).getValues() : [];
    const co = normKey_(data.company), nm = normKey_(data.name);
    let lastMatchRow = -1, existRow = -1;
    for (let i = 0; i < vals.length; i++) {
      if (normKey_(vals[i][0]) === co) {
        lastMatchRow = i + 1;
        if (normKey_(vals[i][1]) === nm) existRow = i + 1;
      }
    }
    if (existRow !== -1) {
      const cur = vals[existRow - 1];
      const row = [cur[0], cur[1],
        data.phone ? data.phone : cur[2],
        data.email ? data.email : cur[3],
        data.role  ? data.role  : cur[4]];   // תפקיד חדש דורס את הקודם
      sheet.getRange(existRow, 1, 1, 5).setValues([row]);
      return json_({status: 'updated'});
    }
    const row = [data.company, data.name, data.phone || '', data.email || '', data.role || ''];
    if (lastMatchRow === -1) {
      putAfterGap_(sheet, last, row);   // חברה חדשה: בסוף הגיליון, אחרי 2 שורות רווח מהחברה הקודמת
    } else {
      sheet.insertRowAfter(lastMatchRow);
      sheet.getRange(lastMatchRow + 1, 1, 1, 5).setValues([row]);
    }
    return json_({status: 'added'});
  } finally {
    lock.releaseLock();
  }
}

// שורת רשומה חדשה בסוף הגיליון, אחרי GAP שורות רווח (מיד אחרי הכותרת אם הגיליון ריק)
const GAP = 2;
function putAfterGap_(sh, last, row) {
  const target = last <= 1 ? 2 : last + GAP + 1;
  const max = sh.getMaxRows();
  if (target > max) sh.insertRowsAfter(max, target - max);
  sh.getRange(target, 1, 1, row.length).setValues([row]);
}

/* ============================ סידור חד-פעמי ============================
   organizeAll – מריצים פעם אחת מתוך עורך ה-Apps Script (בחירת הפונקציה בסרגל העליון → הפעלה).
   כל חברה (ובלשונית האדריכלים – כל משרד) מקובצת יחד, לפי סדר ההופעה הראשונה שלה בגיליון,
   עם 2 שורות רווח בין חברה לחברה. לפני הסידור נשמר עותק גיבוי של כל לשונית. */
function organizeAll() {
  const ss = SpreadsheetApp.openById(SHEET_ID);
  const done = [];
  [SHEET_NAME, ARCH_SHEET_NAME].forEach(name => {
    const sh = ss.getSheetByName(name);
    if (!sh || sh.getLastRow() < 2) return;
    const stamp = Utilities.formatDate(new Date(), Session.getScriptTimeZone(), 'dd.MM.yy HH:mm');
    sh.copyTo(ss).setName(name + ' – גיבוי ' + stamp);
    const cols = sh.getLastColumn(), last = sh.getLastRow();
    const rows = sh.getRange(2, 1, last - 1, cols).getValues().filter(r => r.some(c => String(c).trim() !== ''));
    const groups = [], idx = {};
    rows.forEach(r => {
      const k = normKey_(r[0]);
      if (!(k in idx)) { idx[k] = groups.length; groups.push([]); }
      groups[idx[k]].push(r);
    });
    const out = [];
    groups.forEach((g, i) => { if (i) for (let j = 0; j < GAP; j++) out.push(new Array(cols).fill('')); g.forEach(r => out.push(r)); });
    sh.getRange(2, 1, last - 1, cols).clearContent();
    const need = out.length + 1, max = sh.getMaxRows();
    if (need > max) sh.insertRowsAfter(max, need - max);
    if (out.length) sh.getRange(2, 1, out.length, cols).setValues(out);
    done.push(name + ': ' + groups.length + ' קבוצות, ' + rows.length + ' שורות');
  });
  Logger.log('סודר ✓ ' + done.join(' | '));
}

/* ============================ מעקבים ============================ */

function trackerSheet_(name) {
  const title = TRACKERS[name];
  if (!title) throw new Error('unknown tracker: ' + name);
  const ss = SpreadsheetApp.openById(SHEET_ID);
  let sh = ss.getSheetByName(title);
  if (!sh) {
    sh = ss.insertSheet(title);
    const head = ['מזהה', 'עודכן', 'נמחק'];
    for (let i = 0; i < VIEW_COLS; i++) head.push('');
    head.push('נתונים (לא לגעת)');
    sh.getRange(1, 1, 1, head.length).setValues([head]).setFontWeight('bold').setBackground('#fbe4e4');
    sh.setRightToLeft(true);
    sh.setFrozenRows(1);
  }
  return sh;
}

// כל הרשומות של מעקב (כולל מחוקות, כדי שכל מכשיר ידע למחוק אצלו)
function readTracker_(name, since) {
  const sh = trackerSheet_(name);
  const last = sh.getLastRow();
  if (last < 2) return [];
  const width = sh.getLastColumn();
  const vals = sh.getRange(2, 1, last - 1, width).getValues();
  const out = [];
  vals.forEach(r => {
    if (!r[0]) return;
    const updated = Number(r[1]) || 0;
    if (since && updated <= since) return;
    let txt = '';
    for (let c = DATA_COL - 1; c < width; c++) txt += (r[c] || '');
    let data = null;
    try { data = txt ? JSON.parse(txt) : null; } catch (err) { data = null; }
    out.push({ id: String(r[0]), updated: updated, deleted: r[2] === true || r[2] === 'כן', data: data });
  });
  return out;
}

// rec = {id, updated, deleted, cols:[[כותרת, ערך], ...], data:{...}}
// המעודכן ביותר מנצח: רשומה ישנה יותר ממה שכבר בגיליון לא דורסת אותה
function writeTracker_(name, recs) {
  const lock = LockService.getScriptLock();
  lock.waitLock(20000);
  try {
    const sh = trackerSheet_(name);
    const last = sh.getLastRow();
    const ids = last > 1 ? sh.getRange(2, 1, last - 1, 2).getValues() : [];
    const rowOf = {};
    ids.forEach((r, i) => { rowOf[String(r[0])] = { row: i + 2, updated: Number(r[1]) || 0 }; });
    const result = [];
    recs.forEach(rec => {
      const id = String(rec.id);
      const cur = rowOf[id];
      if (cur && cur.updated > (Number(rec.updated) || 0)) { result.push({ id: id, status: 'older' }); return; }
      // view columns: headers come from the app (first time each header is seen)
      const cols = (rec.cols || []).slice(0, VIEW_COLS);
      if (cols.length) {
        const head = sh.getRange(1, META_COLS + 1, 1, VIEW_COLS).getValues()[0];
        let changed = false;
        cols.forEach((c, i) => { if (!head[i] && c[0]) { head[i] = c[0]; changed = true; } });
        if (changed) sh.getRange(1, META_COLS + 1, 1, VIEW_COLS).setValues([head]).setFontWeight('bold').setBackground('#fbe4e4');
      }
      const txt = rec.data == null ? '' : JSON.stringify(rec.data);
      const chunks = [];
      for (let i = 0; i < txt.length; i += CHUNK) chunks.push(txt.substring(i, i + CHUNK));
      if (!chunks.length) chunks.push('');
      const row = [id, Number(rec.updated) || Date.now(), rec.deleted ? 'כן' : ''];
      for (let i = 0; i < VIEW_COLS; i++) row.push(cols[i] ? cols[i][1] : '');
      chunks.forEach(c => row.push(c));
      const r = cur ? cur.row : sh.getLastRow() + 1;
      // clear old data chunks that may be longer than the new ones
      if (cur && sh.getLastColumn() >= DATA_COL) sh.getRange(r, DATA_COL, 1, sh.getLastColumn() - DATA_COL + 1).clearContent();
      sh.getRange(r, 1, 1, row.length).setValues([row]);
      rowOf[id] = { row: r, updated: row[1] };
      result.push({ id: id, status: 'ok' });
    });
    return { status: 'ok', results: result };
  } finally {
    lock.releaseLock();
  }
}

/* ============================ קבצים בדרייב ============================ */

function folder_(sub) {
  const roots = DriveApp.getFoldersByName(ROOT_FOLDER);
  const root = roots.hasNext() ? roots.next() : DriveApp.createFolder(ROOT_FOLDER);
  if (!sub) return root;
  const it = root.getFoldersByName(sub);
  return it.hasNext() ? it.next() : root.createFolder(sub);
}

// {folder:'סיורים - תמונות', filename, mime, b64} -> {status, id, url}
function saveFile_(d) {
  const bytes = Utilities.base64Decode(d.b64);
  const blob = Utilities.newBlob(bytes, d.mime || 'application/octet-stream', d.filename || ('file-' + Date.now()));
  const folder = folder_(d.folder || 'כללי');
  if (d.replace) { const old = folder.getFilesByName(blob.getName()); while (old.hasNext()) old.next().setTrashed(true); }
  const f = folder.createFile(blob);
  return { status: 'ok', id: f.getId(), url: f.getUrl() };
}

function readFile_(id) {
  const f = DriveApp.getFileById(id);
  // מותר לקרוא רק קבצים שנמצאים בתוך התיקייה "שמדר – טפסים"
  const rootId = folder_().getId();
  let ok = false;
  const parents = f.getParents();
  while (parents.hasNext() && !ok) {
    const p = parents.next();
    if (p.getId() === rootId) ok = true;
    const up = p.getParents();
    while (up.hasNext()) if (up.next().getId() === rootId) ok = true;
  }
  if (!ok) return { status: 'denied' };
  const blob = f.getBlob();
  return { status: 'ok', mime: blob.getContentType(), b64: Utilities.base64Encode(blob.getBytes()) };
}

/* ============================ הפעלה ראשונה ============================ */
// להריץ פעם אחת מהעורך (▶ הפעלה) – יוצר את הלשוניות ואת התיקייה בדרייב, ומבקש הרשאה לדרייב
function setup() {
  Object.keys(TRACKERS).forEach(trackerSheet_);
  folder_('סיורים - תמונות');
  folder_('סיורים - דוחות');
  folder_('תלונות - תמונות');
  folder_('תלונות - דוחות');
  folder_('תלונות - סרטונים');
  Logger.log('מוכן ✓');
}
