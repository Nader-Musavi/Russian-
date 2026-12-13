
'use strict';
const APP_VERSION = '1.0';
const DB_NAME = 'russian-course-progress';
const DB_VERSION = 1;
const $app = document.getElementById('app');
let lesson, progress, currentCards = [], cardIndex = 0, currentTitle = '';

function todayKey() {
  const d = new Date();
  return [d.getFullYear(), String(d.getMonth()+1).padStart(2,'0'), String(d.getDate()).padStart(2,'0')].join('-');
}
function openDB() {
  return new Promise((resolve, reject) => {
    if (!('indexedDB' in window)) return reject(new Error('IndexedDB پشتیبانی نمی‌شود'));
    const req = indexedDB.open(DB_NAME, DB_VERSION);
    req.onupgradeneeded = () => {
      if (!req.result.objectStoreNames.contains('state')) req.result.createObjectStore('state', {keyPath:'id'});
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}
async function getState() {
  const db = await openDB();
  return new Promise((resolve, reject) => {
    const req = db.transaction('state','readonly').objectStore('state').get('main');
    req.onsuccess = () => resolve(req.result?.value || {cards:{}, practiceDays:[]});
    req.onerror = () => reject(req.error);
  });
}
async function saveState() {
  try {
    const db = await openDB();
    await new Promise((resolve,reject) => {
      const tx = db.transaction('state','readwrite');
      tx.objectStore('state').put({id:'main',value:progress});
      tx.oncomplete = resolve; tx.onerror = () => reject(tx.error);
    });
    db.close();
  } catch(e) { toast('ذخیره پیشرفت در این مرورگر ممکن نشد.'); }
}
function toast(message) {
  let el = document.querySelector('.toast');
  if (!el) { el = document.createElement('div'); el.className='toast'; document.body.appendChild(el); }
  el.textContent = message;
  clearTimeout(toast.timer);
  toast.timer = setTimeout(() => el.remove(), 3800);
}
function refreshSpeechVoices() {
  if (!('speechSynthesis' in window)) return [];
  return window.speechSynthesis.getVoices() || [];
}


function speakRussian(text, rate=0.80) {
  if (!('speechSynthesis' in window) || !('SpeechSynthesisUtterance' in window)) {
    toast('این مرورگر قابلیت تبدیل متن به گفتار را ندارد.');
    return;
  }

  const synth = window.speechSynthesis;
  const voices = refreshSpeechVoices();

  const voice = voices.find(v =>
    v.lang && v.lang.toLowerCase().replace('_','-').startsWith('ru')
  );

  synth.cancel();

  // تقسیم متن به کلمات و نشانه‌های نگارشی
  const parts = String(text).match(/[^,.!?;:]+[,.!?;:]?/g) || [];

  let index = 0;

  function speakNext() {
    if (index >= parts.length) return;

    const part = parts[index].trim();
    index++;

    if (!part) {
      speakNext();
      return;
    }

    const utter = new SpeechSynthesisUtterance(part);
    utter.lang = 'ru-RU';
    utter.rate = rate;
    utter.pitch = 1;

    if (voice) utter.voice = voice;

    utter.onend = () => {
      const punctuation = part.slice(-1);

      let pause = 150;

      if (punctuation === ',') pause = 350;
      if ('.!?'.includes(punctuation)) pause = 600;
      if (punctuation === ';' || punctuation === ':') pause = 450;

      setTimeout(speakNext, pause);
    };

    utter.onerror = (event) => {
      toast('پخش صدا انجام نشد. ' + (event.error || ''));
    };

    synth.speak(utter);
  }

  try {
    synth.resume();
    speakNext();
  } catch (error) {
    toast('مرورگر نتوانست صدا را پخش کند.');
  }
}

function shell(content) {
  $app.innerHTML = '<main class="shell"><header class="top"><div class="brand">آموزش زبان روسی</div><div class="version">نسخه '+APP_VERSION+'</div></header>'+content+'<div class="footer">آموزش تعاملی زبان روسی · پیشرفت روی همین دستگاه ذخیره می‌شود</div></main>';
}
function esc(value) {
  return String(value ?? '').replace(/[&<>"']/g, ch => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[ch]));
}
function cardState(id) {
  if (!progress.cards[id]) progress.cards[id] = {visits:0,repeats:0};
  return progress.cards[id];
}
function markDay() {
  const key = todayKey();
  if (!progress.practiceDays.includes(key)) progress.practiceDays.push(key);
}
function themeFor(section) {
  return ({alphabet:'theme-alphabet',words:'theme-word',numbers:'theme-number',phrases:'theme-phrase',dialogue:'theme-dialogue'})[section] || 'theme-phrase';
}
function home() {
  const learned = lesson.cards.filter(c => (progress.cards[c.id]?.visits || 0) >= 3).length;
  const seen = lesson.cards.filter(c => (progress.cards[c.id]?.visits || 0) > 0).length;
  shell(`
    <h1 class="page-title">خوش آمدید! 👋</h1>
    <p class="sub">یادگیری زبان روسی به صورت آفلاین، ساده و قدم‌به‌قدم.</p>
    <div class="section-label">درس‌ها</div>
    <button class="item" onclick="openLessonMenu()"><span class="item-main"><span class="item-icon">۱</span><span><span class="item-title">درس اول</span><span class="item-desc">الفبا و ترکیب‌خوانی، کلمات، اعداد، عبارات و دیالوگ</span></span></span><span class="badge good">شروع</span><span class="arrow">‹</span></button>
    <div class="section-label">تمرین و راهنما</div>
    <button class="item" onclick="startAllCards()"><span class="item-main"><span class="item-icon">↻</span><span><span class="item-title">مرور کل درس اول</span><span class="item-desc">تمرین تمام کارت‌های درس</span></span></span><span class="arrow">‹</span></button>
    <button class="item" onclick="openProgress()"><span class="item-main"><span class="item-icon">★</span><span><span class="item-title">پیشرفت من</span><span class="item-desc">مشاهده کارت‌های تمرین‌شده و روزهای فعالیت</span></span></span><span class="arrow">‹</span></button>
    <button class="item" onclick="openGuide()"><span class="item-main"><span class="item-icon">؟</span><span><span class="item-title">راهنمای صدای روسی آفلاین</span><span class="item-desc">تنظیم صدای روسی در گوشی</span></span></span><span class="arrow">‹</span></button>
    <div class="panel">
      <div class="list-row"><span>کارت‌های تثبیت‌شده</span><strong>${learned} از ${lesson.cards.length}</strong></div>
      <div class="list-row"><span>کارت‌های دیده‌شده</span><strong>${seen}</strong></div>
      <div class="list-row"><span>روزهای تمرین</span><strong>${progress.practiceDays.length}</strong></div>
    </div>`);
}
function openLessonMenu() {
  const icons = {alphabet:'АБ',words:'🏠',numbers:'۱۲۳',phrases:'💬',dialogue:'🗣'};
  const list = lesson.sections.map(s => {
    const count = lesson.cards.filter(c => c.section === s.id).length;
    return `<button class="item" onclick="openSection('${s.id}')"><span class="item-main"><span class="item-icon">${icons[s.id]||'•'}</span><span><span class="item-title">${esc(s.title)}</span><span class="item-desc">${esc(s.description)} (${count} کارت)</span></span></span><span class="arrow">‹</span></button>`;
  }).join('');
  shell(`<button class="back" onclick="home()">→ بازگشت به خانه</button><h1 class="page-title">درس اول</h1><p class="sub">پیشنهاد می‌کنیم از بخش الفبا و ترکیب‌خوانی شروع کنید.</p>${list}`);
}
function openSection(id) {
  const section = lesson.sections.find(s => s.id === id);
  currentCards = lesson.cards.filter(c => c.section === id);
  if (!currentCards.length) return;
  currentTitle = section.title; cardIndex = 0; markDay(); saveState(); renderCard();
}
function startAllCards() {
  currentCards = lesson.cards.slice(); currentTitle = 'مرور کل درس اول';
  cardIndex = 0; markDay(); saveState(); renderCard();
}
function renderCard() {
  const c = currentCards[cardIndex];
  if (!c) return;
  cardState(c.id).visits++;
  saveState();
  const tts = c.tts || c.ru;
  const meaning = c.fa ? `<div class="meaning">${esc(c.fa)}</div>` : '<div class="meaning" style="font-size:17px;opacity:.9">تمرین روان‌خوانی ترکیب حروف</div>';
  const note = c.note ? `<div class="note">${esc(c.note)}</div>` : '<div style="height:4px"></div>';
  shell(`
    <button class="back" onclick="openLessonMenu()">→ بازگشت به بخش‌ها</button>
    <div style="display:flex;justify-content:space-between;align-items:center"><div class="counter">${esc(currentTitle)}</div><div class="counter"><strong>${cardIndex+1}</strong> / ${currentCards.length}</div></div>
    <div class="flip-scene ${themeFor(c.section)}" onclick="toggleFlip()">
      <div class="flip-card" id="flashcard">
        <div class="card-face card-front">
          <div class="card-type-pill">${esc(c.label)}</div>
          <div class="russian-text" dir="ltr" lang="ru">${esc(c.ru)}</div>
          <div style="display:flex;flex-direction:column;align-items:center;gap:10px">
            <div class="audio-controls" onclick="event.stopPropagation()">
              <button class="sound" onclick="speakRussian('${esc(tts)}',0.80)" aria-label="پخش تلفظ عادی" title="پخش عادی">🔊</button>
              <button class="sound slow" onclick="speakRussian('${esc(tts)}',0.40)" aria-label="پخش آهسته" title="پخش آهسته">🐢</button>
            </div>
            <div class="flip-hint">برای دیدن تلفظ و معنی، روی کارت بزنید</div>
          </div>
        </div>
        <div class="card-face card-back">
          <div class="card-type-pill">${esc(c.label)}</div>
          <div class="russian-mini" dir="ltr" lang="ru">${esc(c.ru)}</div>
          <div class="pron">تلفظ: ${esc(c.pron)}</div>
          ${meaning}${note}
          <div class="flip-hint">برای بازگشت، روی کارت بزنید</div>
        </div>
      </div>
    </div>
    <div class="btn-row"><button class="btn secondary" onclick="speakRussian('${esc(tts)}',0.80)">🔊 شنیدن دوباره</button><button class="btn" onclick="nextCard()">${cardIndex===currentCards.length-1?'پایان بخش ✓':'کارت بعدی ←'}</button></div>
    <div class="btn-row"><button class="btn ghost" onclick="prevCard()" ${cardIndex===0?'disabled':''}>→ قبلی</button><button class="btn ghost" onclick="toggleFlip()">↻ چرخش کارت</button></div>`);
}
function toggleFlip() {
  const card = document.getElementById('flashcard');
  if (card) card.classList.toggle('is-flipped');
}
function nextCard() {
  if ('speechSynthesis' in window) window.speechSynthesis.cancel();
  if (cardIndex < currentCards.length-1) { cardIndex++; renderCard(); }
  else {
    shell(`<div class="panel" style="text-align:center;padding:28px 18px"><div style="font-size:44px">🌟</div><h1 class="page-title">آفرین! عالی بود!</h1><p class="sub">این بخش را به پایان رساندید.</p><button class="btn" onclick="openLessonMenu()">بازگشت به درس اول</button><div style="height:8px"></div><button class="btn ghost" onclick="home()">صفحه اصلی</button></div>`);
  }
}
function prevCard() { if (cardIndex>0) { cardIndex--; renderCard(); } }
function openProgress() {
  const seen = lesson.cards.filter(c => (progress.cards[c.id]?.visits||0)>0).length;
  const learned = lesson.cards.filter(c => (progress.cards[c.id]?.visits||0)>=3).length;
  const pct = Math.round(learned/lesson.cards.length*100);
  shell(`<button class="back" onclick="home()">→ بازگشت به خانه</button><h1 class="page-title">پیشرفت من</h1><p class="sub">پیشرفت شما روی همین دستگاه ذخیره می‌شود.</p>
    <div class="panel"><div class="list-row"><span>کارت‌های دیده‌شده</span><strong>${seen} از ${lesson.cards.length}</strong></div>
    <div class="list-row"><span>کارت‌های تثبیت‌شده</span><strong>${learned} از ${lesson.cards.length}</strong></div>
    <div class="progress-track"><div class="progress-fill" style="width:${pct}%"></div></div><div class="small">${pct}٪ از کارت‌ها با حداقل سه بار مشاهده تمرین شده‌اند.</div>
    <div class="list-row"><span>روزهای تمرین</span><strong>${progress.practiceDays.length}</strong></div></div>`);
}
function openGuide() {
  shell(`<button class="back" onclick="home()">→ بازگشت به خانه</button><h1 class="page-title">راهنمای صدای روسی</h1>
    <div class="panel"><strong>۱. استفاده بدون اینترنت</strong><p>پس از بارگذاری اولیه و ذخیره شدن برنامه، خود برنامه و کارت‌های درس بدون اینترنت باز می‌شوند.</p>
    <strong>۲. صدای روسی</strong><p>صدای کارت‌ها از قابلیت گفتار دستگاه یا مرورگر استفاده می‌کند. آفلاین بودن صدا به نصب بودن بسته صوتی روسی و پشتیبانی دستگاه بستگی دارد؛ در همه گوشی‌ها تضمین‌شده نیست.</p>
    <strong>۳. اندروید</strong><p>در تنظیمات گوشی، بخش Text-to-speech یا تبدیل متن به گفتار را پیدا کنید و در صورت امکان صدای Russian را دانلود کنید. نام منوها بسته به سازنده گوشی متفاوت است.</p>
    <strong>۴. آیفون</strong><p>در Settings به Accessibility و سپس Spoken Content یا بخش صداهای گفتار بروید و در صورت وجود، صدای روسی را دریافت کنید.</p>
    <p class="small">اگر دکمه صدا کار نکرد، ابتدا صدای روسی و سپس پشتیبانی مرورگر از گفتار را بررسی کنید.</p></div>`);
}
async function init() {
  try {
    if ('serviceWorker' in navigator && location.protocol !== 'file:') {
      navigator.serviceWorker.register('./sw.js').catch(() => {});
    }
    const [state, response] = await Promise.all([
      getState(),
      fetch('./data/lesson-01.json')
    ]);
    if (!response.ok) throw new Error('فایل درس پیدا نشد');
    lesson = await response.json();
    progress = state;
    if (!progress.cards) progress.cards = {};
    if (!Array.isArray(progress.practiceDays)) progress.practiceDays = [];
    home();
  } catch (error) {
    $app.innerHTML = '<main class="shell"><h1>بارگذاری برنامه ممکن نشد</h1><p>لطفاً اتصال اولیه به اینترنت و وجود فایل‌های برنامه را بررسی کنید و صفحه را دوباره باز کنید.</p><p class="small">'+esc(error.message)+'</p></main>';
  }
}
if ('speechSynthesis' in window) {
  refreshSpeechVoices();
  window.speechSynthesis.onvoiceschanged = refreshSpeechVoices;
}
init();
