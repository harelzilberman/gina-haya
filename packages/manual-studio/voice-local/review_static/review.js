// Voice review page (served by review.py). Data comes only from the JSON endpoints.
let data = [];
const $ = s => document.querySelector(s);
const esc = s => (s ?? '').replace(/[&<>"]/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]));
async function api(path, body) {
  const r = await fetch(path, {method:'POST', headers:{'Content-Type':'application/json'}, body: JSON.stringify(body)});
  return r.json();
}
async function load() {
  data = await (await fetch('/api/lines')).json();
  const ms = [...new Set(data.map(l => l.manual))];
  const fm = $('#fm'); const cur = fm.value;
  fm.innerHTML = '<option value="">הכול</option>' + ms.map(m => `<option>${esc(m)}</option>`).join('');
  fm.value = cur;
  render();
}
function render() {
  const fl = $('#fl').value, fm = $('#fm').value, fu = $('#fu').checked;
  const shown = data.filter(l => (!fl || l.lang === fl) && (!fm || l.manual === fm) && (!fu || l.chosen == null));
  const chosen = data.filter(l => l.chosen != null).length;
  $('#stats').textContent = `${chosen}/${data.length} שורות נבחרו`;
  $('#list').innerHTML = shown.map(card).join('');
}
function card(l) {
  const dir = l.lang === 'he' ? 'rtl' : 'ltr';
  const spoken = l.spokenGenerated ?? l.spokenPreview;
  const changed = l.spokenGenerated && l.spokenGenerated.replace(/[֑-ׇ]/g,'') !== l.spokenPreview;
  const takes = l.takes.length
    ? l.takes.map(t => `<div class="take ${l.chosen === t.n ? 'chosen' : ''}">
        <span>#${t.n}</span><audio controls preload="none" src="${t.url}"></audio>
        <span class="msg">${t.seconds}s · seed ${t.seed}</span>
        <button class="${l.chosen === t.n ? 'on' : ''}" onclick="choose('${l.key}', ${l.chosen === t.n ? 'null' : t.n})">${l.chosen === t.n ? '✓ נבחר' : 'בחירה'}</button>
      </div>`).join('')
    : '<span class="msg">אין טייקים עדיין — "יצירה מחדש" או voice:gen</span>';
  return `<section class="card ${l.chosen != null ? 'done' : ''}" id="c-${esc(l.key)}">
    <div class="head"><b>${esc(l.title)}</b><span class="tag">${l.manual} / ${l.step}</span><span class="tag">${l.lang}</span>
      ${l.staleChoice ? '<span class="warn">הבחירה הקודמת כבר לא תקפה (הטקסט/ההגדרות השתנו)</span>' : ''}
      ${l.published ? '<span class="tag">מפורסם</span>' : ''}</div>
    <div class="row" dir="${dir}"><span class="lbl">מוצג</span>${esc(l.displayed)}</div>
    <div class="row spoken" dir="${dir}"><span class="lbl">נאמר${changed ? ' <span class="warn">(הטקסט השתנה מאז היצירה)</span>' : ''}</span>${esc(spoken)}</div>
    <div class="takes">${takes}</div>
    <div class="row"><span class="lbl">voiceText (ריק = קוראים את השורה המוצגת)</span>
      <textarea dir="${dir}" id="t-${esc(l.key)}">${esc(l.voiceText)}</textarea>
      <div class="actions">
        <button onclick="saveText('${l.key}')">שמירת voiceText</button>
        <button onclick="regen('${l.key}')">↻ יצירה מחדש</button>
        <span class="msg" id="m-${esc(l.key)}"></span>
      </div></div>
  </section>`;
}
const byKey = k => data.find(l => l.key === k);
const msg = (k, s) => { const e = document.getElementById('m-' + k); if (e) e.textContent = s; };
async function choose(k, n) {
  const l = byKey(k); await api('/api/choose', {manual:l.manual, step:l.step, lang:l.lang, take:n}); await load();
}
async function saveText(k) {
  const l = byKey(k); const text = document.getElementById('t-' + k).value;
  await api('/api/voicetext', {manual:l.manual, step:l.step, lang:l.lang, text}); msg(k, 'נשמר ✓'); await load(); msg(k, 'נשמר ✓');
}
async function regen(k) {
  const l = byKey(k); const c = document.getElementById('c-' + k);
  const text = document.getElementById('t-' + k).value;
  if (text !== (l.voiceText ?? '')) await api('/api/voicetext', {manual:l.manual, step:l.step, lang:l.lang, text});
  c.classList.add('busy'); msg(k, 'מייצר… (טעינת המודל לוקחת זמן)');
  const r = await api('/api/regenerate', {manual:l.manual, step:l.step, lang:l.lang});
  await load();
  msg(k, r.ok ? 'נוצר ✓' : 'שגיאה — ראו את הטרמינל');
}
['#fl', '#fm', '#fu'].forEach(s => $(s).addEventListener('change', render));
// ── Reference voice ──
async function loadRef() {
  const r = await (await fetch('/api/ref')).json();
  const cur = r.current;
  const curHtml = cur.exists
    ? `<div class="card current"><div class="head"><b>הקול הנוכחי</b><span class="tag" dir="ltr">${esc(cur.clip)}</span></div>
        <div class="row"><audio controls preload="none" src="${cur.url}"></audio></div>
        ${cur.source ? `<div class="row msg" dir="ltr">${esc(cur.source)}</div>` : ''}</div>`
    : `<div class="card"><span class="warn">אין עדיין קול ייחוס (${esc(cur.clip)}) — בחרו מועמד למטה.</span></div>`;
  const cands = r.candidates.length ? r.candidates.map(c => `
    <div class="card ${c.isCurrent ? 'current' : ''}">
      <div class="head"><b>${esc(c.file)}</b>
        <span class="tag" dir="ltr">${c.start.toFixed(1)}–${c.end.toFixed(1)} s · ${c.duration.toFixed(1)} s</span>
        <span class="tag">ציון ${c.score}</span><span class="tag" dir="ltr">sim ${c.similarityMin} · music ${c.musicBleedDb} dB</span>
        ${c.overlapsOther ? '<span class="tag">חופף מועמד אחר</span>' : ''}${c.isCurrent ? '<span class="tag">✓ בשימוש</span>' : ''}</div>
      <div class="row" dir="auto">${esc(c.text)}</div>
      <div class="row msg" dir="ltr">${c.sourceKind === 'file' ? '📁' : '▶'} ${esc(c.sourceTitle || '')} · ${esc(c.language || '?')}</div>
      <div class="takes"><div class="take"><span>מקור</span><audio controls preload="none" src="${c.url}"></audio></div>
        ${c.test ? `<div class="take"><span>בדיקה (${r.testLine.manual}/${r.testLine.step}, ${r.testLine.lang})</span><audio controls preload="none" src="${c.test.url}"></audio><span class="msg">${c.test.seconds}s</span></div>` : ''}</div>
      <div class="actions">
        <button onclick="testRef('${esc(c.file)}', this)">▶ בדיקת הקול הזה</button>
        <button onclick="useRef('${esc(c.file)}', this)" ${c.isCurrent ? 'disabled' : ''}>זה הקול של צ'ופצ'ו</button>
        <span class="msg"></span></div>
    </div>`).join('') : '<div class="card msg">אין מועמדים — הריצו voice:ref -- --url &lt;youtube&gt;</div>';
  $('#ref').innerHTML = `<h2>🎤 קול הייחוס</h2><div class="sub">${r.candidates.length} מועמדים</div><div style="display:grid;gap:10px">${curHtml}${cands}</div>`;
}
async function testRef(file, btn) {
  const card = btn.closest('.card'); const m = card.querySelector('.actions .msg');
  card.classList.add('busy'); m.textContent = 'מייצר שלב 1 בעברית עם הקול הזה…';
  const r = await (await fetch('/api/ref/test', {method:'POST', headers:{'Content-Type':'application/json'}, body: JSON.stringify({file})})).json();
  await loadRef();
  if (!r.ok) alert('שגיאה:\n' + r.log.slice(-800));
}
async function useRef(file, btn) {
  if (!confirm(`להשתמש ב-${file} כקול של צ'ופצ'ו? כל השורות ייוצרו מחדש ב-voice:gen הבא.`)) return;
  const r = await (await fetch('/api/ref/use', {method:'POST', headers:{'Content-Type':'application/json'}, body: JSON.stringify({file})})).json();
  await loadRef(); await load();
  if (!r.ok) alert('שגיאה: ' + r.log);
}
loadRef();
load();
