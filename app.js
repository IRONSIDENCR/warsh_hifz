// لوح: Warsh recitation checker. Word-by-word reveal, stop on the first wrong word.
(() => {
'use strict';
const $ = id => document.getElementById(id);
const M = window.Matcher;
const AR = n => String(n);
const esc = s => String(s).replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const STRICT = { easy:{thr:.6,lenient:true}, mid:{thr:.7,lenient:true}, hard:{thr:.82,lenient:false} };

// ---------- persistence ----------
const KEY = 'lawh-v2';
let P = { set:{strict:'mid',lang:'ar-SA',snd:'1',slots:'1'}, last:null };
try { const s = JSON.parse(localStorage.getItem(KEY) || 'null'); if (s) P = { set:{...P.set, ...s.set}, last:s.last || null }; } catch (e) {}
const save = () => { try { localStorage.setItem(KEY, JSON.stringify(P)); } catch (e) {} };

// ---------- data ----------
let Q = null;
const cache = new Map();
function words(s, a) {
  const k = s + ':' + a;
  if (cache.has(k)) return cache.get(k);
  const parts = Q[s-1].a[a-1].split(/[  ]+/).filter(Boolean);
  let num = '';
  if (/^[٠-٩]+$/.test(parts[parts.length-1])) num = parts.pop();
  // waqf segments: a new segment starts after every word that carries a stop sign (ۖ)
  const segs = [0];
  parts.forEach((w, k) => { if (/[\u06D6-\u06DB]/.test(w) && k + 1 < parts.length) segs.push(k + 1); });
  const r = { disp:parts, norm:parts.map(M.norm), num, segs };
  cache.set(k, r); return r;
}
async function load() {
  try {
    const r = await fetch('warsh.json');
    Q = await r.json();
  } catch (e) { $('loading').textContent = 'تعذّر تحميل المصحف. تأكد من الإنترنت وأعد فتح الصفحة.'; return; }
  renderSuras(''); renderResume();
}

// ---------- home ----------
const plain = s => M.norm(s);
function renderSuras(f) {
  const q = plain(f.trim()), qn = f.trim().replace(/[٠-٩]/g, d => '٠١٢٣٤٥٦٧٨٩'.indexOf(d));
  const list = Q.map((s, i) => ({ s, i:i+1 })).filter(({ s, i }) => !q && !qn || (q && plain(s.n).includes(q)) || (qn && String(i) === qn));
  $('suras').innerHTML = list.length ? list.map(({ s, i }) =>
    `<li><button class="sr" data-s="${i}"><span class="no"><span>${AR(i)}</span></span><span class="nm">سورة ${esc(s.n.trim())}</span><span class="ct">${AR(s.a.length)} آية</span></button></li>`).join('')
    : '<li class="loading">لا توجد سورة بهذا الاسم</li>';
}
$('q').addEventListener('input', e => Q && renderSuras(e.target.value));
$('suras').addEventListener('click', e => { const b = e.target.closest('[data-s]'); if (b) openRange(+b.dataset.s); });
function renderResume() {
  const L = P.last; const el = $('resume');
  if (!L || !Q) { el.hidden = true; return; }
  const n = Q[L.sura-1].a.length, from = L.done ? Math.min(L.to + 1, n) : L.from;
  const to = L.done ? Math.min(from + (L.to - L.from), n) : L.to;
  const finished = L.done && L.to >= n;
  el.hidden = false;
  el.innerHTML = `<div><b>${finished ? 'أعد' : 'تابع'}: سورة ${esc(Q[L.sura-1].n.trim())}</b><span>الآيات ${AR(finished ? 1 : from)}–${AR(finished ? Math.min(n, L.to - L.from + 1) : to)}</span></div><span class="go">ابدأ</span>`;
  el.onclick = () => finished ? startRecite(L.sura, 1, Math.min(n, L.to - L.from + 1)) : startRecite(L.sura, from, to);
}

// ---------- sheets ----------
let openSheet = null;
function sheet(id) {
  if (openSheet) $(openSheet).classList.remove('on');
  openSheet = id;
  $('scrim').classList.toggle('on', !!id);
  if (id) $(id).classList.add('on');
}
$('scrim').onclick = () => sheet(null);

let RS = { sura:1, from:1, to:7 };
function openRange(s) {
  const n = Q[s-1].a.length;
  RS = { sura:s, from:1, to:Math.min(n, 10) };
  if (P.last && P.last.sura === s) { RS.from = P.last.from; RS.to = P.last.to; }
  $('rsName').textContent = 'سورة ' + Q[s-1].n.trim();
  $('rsInfo').textContent = AR(n) + ' آية • اختر المقطع الذي تريد استظهاره';
  const opts = [['السورة كاملة', 1, n]];
  if (n > 5) opts.push(['أول 5 آيات', 1, 5]);
  if (n > 10) opts.push(['أول 10 آيات', 1, 10]);
  if (n > 20) opts.push(['آخر 10 آيات', n - 9, n]);
  $('quick').innerHTML = opts.map(([t, a, b]) => `<button data-a="${a}" data-b="${b}">${t}</button>`).join('');
  paintRange(); sheet('rangeSheet');
}
function paintRange() {
  if (document.activeElement !== $('from')) $('from').value = RS.from; if (document.activeElement !== $('to')) $('to').value = RS.to;
  for (const b of $('quick').children) b.classList.toggle('on', +b.dataset.a === RS.from && +b.dataset.b === RS.to);
}
$('quick').onclick = e => { const b = e.target.closest('button'); if (!b) return; RS.from = +b.dataset.a; RS.to = +b.dataset.b; paintRange(); };
function stepRange(k, d) {
  const n = Q[RS.sura-1].a.length;
  RS[k] = Math.min(n, Math.max(1, RS[k] + d));
  if (k === 'from' && RS.to < RS.from) RS.to = RS.from;
  if (k === 'to' && RS.from > RS.to) RS.from = RS.to;
  paintRange();
}
// tap = one step; press and hold = keeps stepping, faster and faster
document.querySelectorAll('.stp button').forEach(b => {
  const [k, d] = b.dataset.d.split(':'); let t = 0, n = 0;
  const stop = () => { clearTimeout(t); t = 0; };
  const tick = () => { n++; stepRange(k, +d * (n > 40 ? 10 : n > 15 ? 5 : 1)); t = setTimeout(tick, Math.max(45, 200 - n * 25)); };
  b.addEventListener('pointerdown', e => { e.preventDefault(); stop(); n = 0; stepRange(k, +d); t = setTimeout(tick, 420); });
  ['pointerup', 'pointerleave', 'pointercancel', 'blur'].forEach(ev => b.addEventListener(ev, stop));
  b.addEventListener('contextmenu', e => e.preventDefault());
  b.addEventListener('click', e => { if (e.detail === 0) stepRange(k, +d); }); // keyboard
});
// type a number directly
['from', 'to'].forEach(k => {
  const el = $(k);
  el.addEventListener('focus', () => el.select());
  el.addEventListener('keydown', e => { if (e.key === 'Enter') el.blur(); });
  el.addEventListener('change', () => {
    const n = Q[RS.sura-1].a.length, v = parseInt(String(el.value).replace(/[٠-٩]/g, x => '٠١٢٣٤٥٦٧٨٩'.indexOf(x)), 10);
    if (!isNaN(v)) { RS[k] = Math.min(n, Math.max(1, v)); if (k === 'from' && RS.to < RS.from) RS.to = RS.from; if (k === 'to' && RS.from > RS.to) RS.from = RS.to; }
    el.value = RS[k]; paintRange();
  });
  el.addEventListener('blur', () => { el.value = RS[k]; paintRange(); });
});
$('go').onclick = () => { document.activeElement && document.activeElement.blur(); sheet(null); startRecite(RS.sura, RS.from, RS.to); };

// settings
function paintSet() {
  document.querySelectorAll('.seg').forEach(g => { for (const b of g.children) b.classList.toggle('on', P.set[g.dataset.k] === b.dataset.v); });
  document.body.classList.toggle('noslots', P.set.slots === '0');
}
document.querySelectorAll('.seg').forEach(g => g.onclick = e => {
  const b = e.target.closest('button'); if (!b) return;
  P.set[g.dataset.k] = b.dataset.v; save(); paintSet();
  if (g.dataset.k === 'lang' && want) restartRec();
});
$('openSet').onclick = () => { diag(); sheet('setSheet'); };
$('closeSet').onclick = () => sheet(null);
$('typed').onsubmit = e => {
  e.preventDefault(); const t = $('tin').value.trim(); if (!t || !R) return;
  $('tin').value = ''; sheet(null);
  window.__lawh.advance(t); showHeard(t);
};

// ---------- recite state ----------
let R = null;
function startRecite(s, from, to) {
  R = { sura:s, from, to, cur:from, pos:0, prev:0, errs:{}, hints:0, peek:-1, bad:-1, showAll:false, active:true };
  P.last = { sura:s, from, to, done:false }; save();
  $('home').classList.remove('on'); $('rec').classList.add('on');
  $('tName').textContent = 'سورة ' + Q[s-1].n.trim();
  $('band').innerHTML = `<b>سورة ${esc(Q[s-1].n.trim())}</b>`;
  $('text').innerHTML = '';
  for (let a = from; a <= from; a++) appendAyah(a);
  paint(); progress();
  showHeard('');
  $('heardTx').textContent = 'اضغط على الميكروفون وابدأ من الآية ' + AR(from);
  window.scrollTo(0, 0);
}
function appendAyah(a) {
  const w = words(R.sura, a);
  const el = document.createElement('span');
  el.className = 'ay cur'; el.dataset.a = a;
  el.innerHTML = w.disp.map((d, k) => `<span class="w h" data-k="${k}">${esc(d)}</span>`).join(' ') + ` <span class="num">${esc(w.num)}</span> `;
  $('text').appendChild(el);
}
function curEl() { return $('text').querySelector(`.ay[data-a="${R.cur}"]`); }
function paint() {
  const el = curEl(); if (!el) return;
  const spans = el.querySelectorAll('.w');
  spans.forEach((s, k) => {
    const was = s.classList.contains('h') || s.classList.contains('pv') || s.classList.contains('bad');
    let c = 'w';
    if (R.showAll) c += k < R.pos ? '' : ' pv';
    else if (k < R.pos) c += (was || s.classList.contains('in')) ? ' in' : '';
    else if (k === R.bad) c += ' bad';
    else if (k < R.prev) c += ' pv';
    else if (k === R.peek) c += ' peek';
    else c += ' h' + (k === R.pos ? ' nx' : '');
    if (s.className !== c) s.className = c;
  });
}
function progress() {
  const total = R.to - R.from + 1, done = Math.min(R.cur, R.to + 1) - R.from;
  const pct = (done + (R.cur <= R.to ? R.pos / Math.max(1, words(R.sura, R.cur).norm.length) : 0)) / total * 100;
  $('progBar').style.width = pct.toFixed(1) + '%';
  const e = Object.values(R.errs).reduce((x, y) => x + y, 0);
  $('tSub').textContent = R.cur <= R.to
    ? `الآية ${R.cur}${R.from !== R.to ? ` • المقطع ${R.from} إلى ${R.to}` : ''}${e ? ' • الأخطاء ' + e : ''}`
    : 'تمّ المقطع';
}
function setPos(p) { if (p !== R.pos) { R.pos = p; R.prev = 0; R.peek = -1; R.bad = -1; paint(); progress(); } }
function setPreview(p) { const v = p > R.pos ? p : 0; if (v !== R.prev) { R.prev = v; paint(); } }

function completeAyah() {
  const el = curEl();
  R.pos = words(R.sura, R.cur).norm.length; R.prev = 0; paint();
  el.classList.remove('cur'); el.classList.add('done', 'fin');
  R.errs[R.cur] = R.errs[R.cur] || 0;
  beep('ok');
  R.cur++; R.pos = 0;
  if (R.cur > R.to) { progress(); finish(); return; }
  appendAyah(R.cur); paint(); progress();
  curEl().scrollIntoView({ block:'nearest', behavior:'smooth' });
}
function mistake(err) {
  const a = R.cur, W = words(R.sura, a);
  R.errs[a] = (R.errs[a] || 0) + 1;
  // go back only to the last waqf before the mistake, not to the start of the ayah
  let back = 0; for (const sg of W.segs) if (sg <= err.at) back = sg;
  R.bad = err.at; R.pos = back; R.prev = 0; R.peek = -1;
  paint(); progress();
  const where = back > 0 ? `أعد من بعد «${W.disp[back - 1].replace(/[\u06D6-\u06ED]/g, '')}»` : `أعد الآية ${a} من أولها`;
  toast('err', `توقف عند الكلمة ${err.at + 1}. ${where}`, 'سمعتُ: «' + err.raw + '»');
  beep('err');
  const m = $('mushaf'); m.classList.remove('shake'); void m.offsetWidth; m.classList.add('shake');
  setTimeout(() => { if (R && R.bad === err.at && R.pos === back) { R.bad = -1; paint(); } }, 1600);
  if (want) restartRec();
}
function finish() {
  R.active = false; stopRec();
  P.last.done = true; save();
  const bad = Object.entries(R.errs).filter(([, n]) => n > 0);
  const total = R.to - R.from + 1, clean = total - bad.length;
  $('medal').textContent = Math.round(clean / total * 100) + '%';
  $('dTitle').textContent = bad.length ? 'أتممت المقطع' : 'ما شاء الله، بلا خطأ';
  $('dSub').textContent = `${AR(clean)} من ${AR(total)} آيات استظهرتها من أول مرة${R.hints ? ' • ' + AR(R.hints) + ' تلميح' : ''}`;
  $('dList').innerHTML = bad.map(([a, n]) => `<li><span>الآية ${AR(a)} • ${AR(n)} ${n > 2 && n < 11 ? 'أخطاء' : 'خطأ'}</span><button data-a="${a}">أعدها</button></li>`).join('');
  const n = Q[R.sura-1].a.length;
  $('dNext').hidden = R.to >= n;
  setTimeout(() => sheet('doneSheet'), 700);
}
$('dList').onclick = e => { const b = e.target.closest('[data-a]'); if (b) { sheet(null); startRecite(R.sura, +b.dataset.a, +b.dataset.a); } };
$('dAgain').onclick = () => { sheet(null); startRecite(R.sura, R.from, R.to); };
$('dNext').onclick = () => { const n = Q[R.sura-1].a.length, len = R.to - R.from + 1; sheet(null); startRecite(R.sura, R.to + 1, Math.min(n, R.to + len)); };

$('back').onclick = () => { stopRec(); R = null; $('rec').classList.remove('on'); $('home').classList.add('on'); renderResume(); };
$('hint').onclick = () => {
  if (!R || !R.active) return;
  R.peek = R.pos; R.hints++; paint();
  setTimeout(() => { if (R && R.peek >= 0) { R.peek = -1; paint(); } }, 2200);
};
$('again').onclick = () => { if (!R || !R.active) return; R.pos = 0; R.prev = 0; paint(); progress(); toast('info', 'ابدأ الآية ' + AR(R.cur) + ' من أولها'); if (want) restartRec(); };
$('peekAll').onclick = () => { if (!R) return; R.showAll = !R.showAll; $('peekAll').classList.toggle('on', R.showAll); paint(); };

// ---------- feeding recognized words ----------
let cursor = 0;
function advance(all, finN, stableN, startAt) {
  if (!R || !R.active) return;
  if (startAt !== undefined) cursor = startAt;
  while (R.active && cursor < stableN) {
    const W = words(R.sura, R.cur), E = W.norm;
    const opt = { ...STRICT[P.set.strict], segs:W.segs };
    const r = M.consume(E, R.pos, all.slice(cursor, stableN), opt);
    cursor += r.used; setPos(r.pos);
    if (r.error) {
      const at = cursor; // index of the word that did not match
      // grace: if the very next word is the right one, the reciter corrected himself
      if (at + 1 < stableN) {
        const nx = all[at + 1], nx2 = all[at + 2] || '';
        if (M.same(nx, E[R.pos], opt.thr) || (at + 2 < stableN && M.same(nx + nx2, E[R.pos], opt.thr))) { cursor = at + 1; continue; }
        mistake({ at:r.error.at, raw:rawWord(all, at) }); cursor = all.length; return;
      }
      if (at < finN) { mistake({ at:r.error.at, raw:rawWord(all, at) }); cursor = all.length; return; } // he paused on the wrong word
      break; // wait for the next word before judging
    }
    if (r.done) { completeAyah(); continue; }
    break;
  }
  if (R.active) {
    const W = words(R.sura, R.cur);
    const pr = M.consume(W.norm, R.pos, all.slice(cursor), { ...STRICT[P.set.strict], segs:W.segs });
    setPreview(pr.pos);
  }
}
let rawTokens = [];
const rawWord = (all, i) => rawTokens[i] || all[i] || '';

// ---------- speech ----------
const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
let rec = null, want = false, sid = 0, lastErr = '', gotResult = false, watch = 0;
function onResult(e) {
  gotResult = true; clearTimeout(watch);
  const items = [];
  for (let i = 0; i < e.results.length; i++) {
    const r = e.results[i], t = (r[0] && r[0].transcript || '').trim();
    if (!t) continue;
    const last = items[items.length - 1];
    if (last && t.startsWith(last.t)) { last.t = t; last.fin = r.isFinal; } // Android repeats the whole phrase
    else items.push({ t, fin:r.isFinal });
  }
  let all = [], raw = [], finN = 0, sawInterim = false;
  for (const it of items) {
    const rw = it.t.split(/[\s ،.؟?!,]+/).filter(w => M.norm(w));
    raw.push(...rw); all.push(...rw.map(M.norm));
    if (!it.fin) sawInterim = true; else if (!sawInterim) finN = all.length;
  }
  rawTokens = raw;
  const lastFin = items.length && items[items.length - 1].fin;
  const stableN = lastFin ? all.length : Math.max(finN, all.length - 1);
  showHeard(raw.slice(-7).join(' '));
  advance(all, finN, stableN);
}
function startRec() {
  const my = ++sid; cursor = 0; rawTokens = []; gotResult = false;
  rec = new SR();
  rec.lang = P.set.lang; rec.continuous = true; rec.interimResults = true; rec.maxAlternatives = 1;
  rec.onstart = () => { if (my === sid) { micUI('on'); lvl('on'); } };
  rec.onspeechstart = () => { if (my === sid) lvl('sp'); };
  rec.onspeechend = () => { if (my === sid) lvl('on'); };
  rec.onresult = e => { if (my === sid) onResult(e); };
  rec.onerror = e => { if (my === sid) recError(e.error); };
  rec.onend = () => {
    if (my !== sid) return;
    if (want) setTimeout(() => { if (want && my === sid) safeStart(); }, 120);
    else { micUI('off'); lvl(''); }
  };
  try { rec.start(); } catch (e) { setTimeout(() => { if (want && my === sid) try { rec.start(); } catch (x) { recError('start-failed'); } }, 400); }
  clearTimeout(watch);
  watch = setTimeout(() => { if (want && !gotResult) $('heardTx').textContent = 'ما وصلني صوت بعد… تكلّم بصوت واضح، وتأكد أن الميكروفون مسموح'; }, 7000);
}
function safeStart() { try { startRec(); } catch (e) { recError('start-failed'); } }
function restartRec() {
  const old = rec; sid++;
  try { old && (old.onend = null, old.abort()); } catch (e) {}
  setTimeout(() => { if (want) safeStart(); }, 260);
}
function stopRec() {
  want = false; sid++; clearTimeout(watch);
  try { rec && rec.abort(); } catch (e) {}
  micUI('off'); lvl('');
}
const ERR = {
  'not-allowed':'المتصفح منع الميكروفون. اضغط على رمز القفل بجانب الرابط، واسمح بالميكروفون، ثم أعد المحاولة.',
  'service-not-allowed':'هذا المتصفح لا يسمح بخدمة التعرف الصوتي. استعمل Google Chrome (أو Safari على الآيفون).',
  'audio-capture':'لم أجد ميكروفونًا يعمل في جهازك.',
  'network':'التعرف الصوتي يحتاج اتصالًا بالإنترنت. تأكد من الاتصال ثم أعد المحاولة.',
  'language-not-supported':'لهجة التعرف المختارة غير مدعومة هنا، رجعت للفصحى.',
  'start-failed':'تعذّر تشغيل الميكروفون. أعد تحميل الصفحة ثم حاول.'
};
function recError(code) {
  lastErr = code;
  if (code === 'no-speech' || code === 'aborted') return;
  if (code === 'language-not-supported' && P.set.lang !== 'ar-SA') { P.set.lang = 'ar-SA'; save(); paintSet(); toast('info', ERR[code]); return; }
  want = false; micUI('off'); lvl('');
  toast('err', ERR[code] || ('خطأ في التعرف الصوتي: ' + code));
}
function micUI(s) { $('mic').classList.toggle('on', s === 'on'); $('mic').classList.toggle('wait', s === 'wait'); }
function lvl(s) { const l = $('lv'); l.className = 'lv' + (s ? ' on' : '') + (s === 'sp' ? ' sp' : ''); }
function showHeard(t) { $('heardTx').textContent = t ? t : (want ? 'أستمع إليك…' : 'اضغط على الميكروفون وابدأ التلاوة'); }

function unsupportedReason() {
  if (navigator.brave) return 'متصفح Brave لا يدعم التعرف الصوتي. افتح الرابط في Google Chrome.';
  if (/FBAN|FBAV|Instagram|Line\/|; wv\)/.test(navigator.userAgent)) return 'أنت داخل متصفح تطبيق آخر. افتح الرابط في Chrome أو Safari مباشرة.';
  if (!SR) return 'هذا المتصفح لا يدعم التعرف الصوتي. استعمل Google Chrome على الحاسوب أو أندرويد، أو Safari على الآيفون.';
  if (!window.isSecureContext) return 'الميكروفون يحتاج رابطًا آمنًا (https).';
  return '';
}
$('mic').onclick = () => {
  if (!R || !R.active) return;
  ensureAudio();
  if (want) { stopRec(); showHeard(''); return; }
  const why = unsupportedReason();
  if (why) { toast('err', why); return; }
  want = true; micUI('wait'); showHeard('');
  $('heardTx').textContent = 'جارٍ فتح الميكروفون…';
  safeStart();
};
function diag() {
  $('diag').textContent = `التشخيص: التعرف الصوتي ${SR ? 'متوفر' : 'غير متوفر'} في هذا المتصفح • ${window.isSecureContext ? 'رابط آمن' : 'رابط غير آمن'}${lastErr ? ' • آخر خطأ: ' + lastErr : ''}`;
}

// ---------- feedback ----------
let ac = null, tt = 0;
function ensureAudio() { if (!ac) try { ac = new (window.AudioContext || window.webkitAudioContext)(); } catch (e) {} if (ac && ac.state === 'suspended') ac.resume(); }
function beep(kind) {
  if (P.set.snd !== '1') return;
  if (kind === 'err') try { navigator.vibrate && navigator.vibrate([90, 60, 90]); } catch (e) {}
  if (!ac) return;
  try {
    const seq = kind === 'err' ? [[220, 0, .16], [175, .17, .24]] : [[784, 0, .12], [1047, .1, .2]];
    for (const [f, t0, d] of seq) {
      const o = ac.createOscillator(), g = ac.createGain(), t = ac.currentTime + t0;
      o.type = kind === 'err' ? 'triangle' : 'sine'; o.frequency.value = f;
      g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(kind === 'err' ? .22 : .12, t + .02); g.gain.exponentialRampToValueAtTime(.0001, t + d);
      o.connect(g).connect(ac.destination); o.start(t); o.stop(t + d + .02);
    }
  } catch (e) {}
}
function toast(kind, msg, sub) {
  const el = $('toast');
  el.className = 'toast ' + kind; el.innerHTML = esc(msg) + (sub ? `<small>${esc(sub)}</small>` : '');
  requestAnimationFrame(() => el.classList.add('on'));
  clearTimeout(tt); tt = setTimeout(() => el.classList.remove('on'), kind === 'err' ? 3800 : 2200);
}

paintSet(); load();

// ---------- install as an app ----------
if ('serviceWorker' in navigator) window.addEventListener('load', () => navigator.serviceWorker.register('sw.js').catch(() => {}));
const standalone = matchMedia('(display-mode: standalone)').matches || navigator.standalone;
const isIOS = /iPhone|iPad|iPod/.test(navigator.userAgent);
let deferred = null;
window.addEventListener('beforeinstallprompt', e => { e.preventDefault(); deferred = e; if (!standalone) $('install').hidden = false; });
window.addEventListener('appinstalled', () => { $('install').hidden = true; toast('ok', 'تم تثبيت «لوح» في هاتفك'); });
if (isIOS && !standalone) { $('install').hidden = false; $('instSub').textContent = 'من Safari: زر المشاركة ثم «إضافة إلى الشاشة الرئيسية»'; $('iosHelp').hidden = false; }
$('install').onclick = async () => {
  if (deferred) { deferred.prompt(); const r = await deferred.userChoice; deferred = null; if (r.outcome === 'accepted') $('install').hidden = true; }
  else if (isIOS) { $('openSet').click(); }
};
window.__lawh = { advance:(t) => { const k = M.tokenize(t); rawTokens = t.split(/\s+/); advance(k, k.length, k.length, 0); }, state:() => R, words };
})();
