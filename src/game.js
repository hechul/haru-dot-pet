import { Pixel } from './pixel.js';
import { fresh, today, dayDiff, rollDay, recordMood, care, progress, unlockRewards } from './state.js';
import { createStore } from './storage.js';
import { Storage, sharePet } from './toss';
const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)');
let returnFocus;
var $ = function (s) { return document.querySelector(s); };
var FORMS = Pixel.FORMS, DECOR = Pixel.DECOR;

var MOODS = {
  happy: { emo: '😊', label: '좋아요', badge: '☀️ 맑은 하루' },
  soso: { emo: '😐', label: '그저그래요', badge: '⛅ 그럭저럭' },
  tired: { emo: '😴', label: '피곤해요', badge: '🌙 푹 쉬는 밤' },
  angry: { emo: '😤', label: '속상해요', badge: '🌧️ 비 오는 마음' }
};

var S = fresh();
var particles = [];
var scene = null;
var sheetOpen = null;
var pendingEvolve = [];

const store = createStore(Storage);
function save() { void store.save(S); }
function normaliseDay() {
  if (rollDay(S, today())) { save(); render(); }
}
function dayNo() { return Math.max(1, dayDiff(S.start, today()) + 1); }
function level() { return Math.min(99, 1 + Math.floor(S.xp / 50)); }
/* ---------------- 씬 ---------------- */
function initScene() {
  var c = $('#scene');
  scene = new Pixel.Scene(c, { scale: 4 });
  fit();
  window.addEventListener('resize', fit);
}
function fit() {
  var w = $('#roomWrap').clientWidth;
  var scale = Math.max(3, Math.min(7, Math.round(w / 96 * 2) / 2));
  if (scene) scene.setScale(scale);
}

var anim = {
  t0: performance.now(),
  lastBlink: 0, blinkUntil: 0,
  jumpUntil: 0, jumpStart: 0,
  walkUntil: 0, walkStart: 0,
  patUntil: 0,
  tail: 0
};

function petState(t) {
  var now = t;
  var b = Math.sin((now - anim.t0) / 900) > 0 ? 1 : 0;
  var eyes = 'open';
  if (now < anim.blinkUntil) eyes = 'blink';
  else if (now - anim.lastBlink > 2600 + Math.random() * 2000) {
    anim.lastBlink = now; anim.blinkUntil = now + 140;
    eyes = 'blink';
  }
  if (S.mood === 'tired' && now - anim.lastBlink > 5200) eyes = 'sleepy';
  var jump = 0, walking = 0, jumpT = 0;
  if (now < anim.jumpUntil) {
    jumpT = (now - anim.jumpStart) / (anim.jumpUntil - anim.jumpStart);
    jump = Math.sin(jumpT * Math.PI) * 4;
  }
  var x = 62;
  if (now < anim.walkUntil) {
    var k = (now - anim.walkStart) / (anim.walkUntil - anim.walkStart);
    x = 62 + Math.sin(k * Math.PI) * 14;
    walking = Math.floor(now / 140) % 2;
  }
  var eyesOut = eyes;
  if (now < anim.patUntil) eyesOut = 'happy';
  return {
    form: S.form, x: x, bob: b, eyes: eyesOut, tail: Math.floor(now / 320) % 3,
    jump: jump, pat: now < anim.patUntil, tongue: now < anim.patUntil,
    ear: Math.floor(now / 1400) % 2, walk: walking,
    sparkle: FORM_STAGE(S.form) >= 3
  };
}
function FORM_STAGE(f) { return FORMS[f] ? FORMS[f].stage : 0; }

function sceneState(t) {
  var hour = new Date().getHours();
  return {
    period: Pixel.sceneForMood(null, hour),
    scene: Pixel.sceneForMood(S.mood, hour),
    unlocked: S.decor,
    lampOn: S.decor.indexOf('lamp') >= 0,
    pet: petState(t)
  };
}

/* ---------------- 파티클 ---------------- */
function spawnHearts(n) {
  for (var i = 0; i < n; i++) {
    particles.push({
      kind: 'heart', x: 62 + (Math.random() - .5) * 16, y: 46 + Math.random() * 6,
      vy: -14 - Math.random() * 10, vx: (Math.random() - .5) * 8,
      life: 900 + Math.random() * 500, born: performance.now()
    });
  }
}
function spawnStars(n) {
  for (var i = 0; i < n; i++) {
    particles.push({
      kind: 'star', x: 62 + (Math.random() - .5) * 30, y: 24 + Math.random() * 26,
      vy: -4 - Math.random() * 12, vx: (Math.random() - .5) * 14,
      life: 1000 + Math.random() * 800, born: performance.now()
    });
  }
}
function drawParticles(ctx, S_, t) {
  var now = t;
  particles = particles.filter(function (p) { return now - p.born < p.life; });
  for (var i = 0; i < particles.length; i++) {
    var p = particles[i];
    var k = (now - p.born) / 1000;
    var x = p.x + p.vx * k;
    var y = p.y + p.vy * k;
    var a = 1 - (now - p.born) / p.life;
    ctx.globalAlpha = Math.max(0, Math.min(1, a));
    if (p.kind === 'heart') {
      ctx.fillStyle = '#F07C86';
      var px = Math.round(x) * S_, py = Math.round(y) * S_;
      ctx.fillRect(px, py, S_, S_);
      ctx.fillRect(px + 2 * S_, py, S_, S_);
      ctx.fillRect(px - S_, py + S_, 4 * S_, S_);
      ctx.fillRect(px, py + 2 * S_, 2 * S_, S_);
    } else {
      ctx.fillStyle = '#FFE9A8';
      var sx = Math.round(x) * S_, sy = Math.round(y) * S_;
      ctx.fillRect(sx, sy - S_, S_, 3 * S_);
      ctx.fillRect(sx - S_, sy, 3 * S_, S_);
      ctx.fillStyle = '#FFFFFF';
      ctx.fillRect(sx, sy, S_, S_);
    }
  }
  ctx.globalAlpha = 1;
}

/* ---------------- 렌더 루프 ---------------- */
function loop(t) {
  if (!scene) return;
  if (reducedMotion.matches) {
    const state = sceneState(t);
    state.pet = { form: S.form, x: 62, eyes: 'open' };
    scene.draw(state, 0);
    particles.length = 0;
  } else {
    scene.draw(sceneState(t), t);
    drawParticles(scene.ctx, scene.scale, t);
  }
  requestAnimationFrame(loop);
}

/* ---------------- UI 갱신 ---------------- */
function render() {
  $('#hudDay').textContent = 'D+' + dayNo();
  $('#hudLv').textContent = 'Lv.' + level();
  $('#affBar').style.width = Math.max(0, Math.min(100, S.aff)) + '%';
  $('#affNum').textContent = Math.round(S.aff) + '%';
  $('#footName').textContent = S.name;
  $('#footDays').textContent = dayNo();
  $('#decorChip').textContent = '소품 ' + S.decor.length + '/' + DECOR.length;
  updateXpBar();
  var md = S.mood ? MOODS[S.mood] : null;
  $('#moodBadge').textContent = md ? md.badge : '🌤️ 오늘은 어떤 하루?';

  document.querySelectorAll('.mood').forEach(function (b) {
    var on = S.mood === b.getAttribute('data-mood');
    b.setAttribute('aria-pressed', on ? 'true' : 'false');
    b.querySelector('.tick').textContent = on ? '✓ 기록됨' : '';
  });

  var left = 0;
  document.querySelectorAll('.act').forEach(function (b) {
    var key = b.getAttribute('data-act');
    var isPet = key === 'pet';
    var done = !!S.done[key];
    if (isPet) done = !!S.done[key];
    b.classList.toggle('done', done);
    b.disabled = done && !isPet ? true : false;
    if (isPet) b.disabled = S.pets >= 12;
    var mark = b.querySelector('.doneMark');
    if (done && !isPet) { if (!mark) { mark = document.createElement('span'); mark.className = 'doneMark'; mark.textContent = '✓'; b.appendChild(mark); } }
    else if (mark) mark.remove();
    if (!done) left++;
  });
  $('#careLeft').textContent = left > 0 ? left + '개 남았어요' : '오늘 돌보기 완료!';
  $('#btnDex').textContent = '📖 진화 도감 ' + unlockedCount() + '/' + Object.keys(FORMS).length;
}
function unlockedCount() { return S.unlocked.length; }

function updateXpBar() {
  const { target, percent, remaining } = progress(S.xp, S.route);
  $('#xpLabel').textContent = target ? '다음 진화 · ' + target : '최종 진화 완료';
  $('#xpFill').style.width = percent + '%';
  $('#xpNeed').textContent = target ? remaining + ' XP' : '👑';
}
function unlock(id) {
  if (S.unlocked.indexOf(id) < 0) S.unlocked.push(id);
}

function toast(msg) {
  var el = $('#toast');
  el.textContent = msg;
  el.classList.add('show');
  clearTimeout(el._t);
  el._t = setTimeout(function () { el.classList.remove('show'); }, 2200);
}
function bubble(msg, ms) {
  var el = $('#bubble');
  el.textContent = msg;
  el.classList.add('show');
  clearTimeout(el._t);
  el._t = setTimeout(function () { el.classList.remove('show'); }, ms || 2200);
}

/* ---------------- 돌보기 ---------------- */
var REACT = {
  water: ['물 마셔 줘서 고마워!', '벌컥벌컥, 시원하다', '물은 하루에 한 잔 더!'],
  walk: ['산책 최고야!', '바람이 좋다~', '같이 걸어서 신나'],
  rest: ['쉬는 것도 중요해', '잠깐 눈 붙이자', '충전 완료!'],
  pet: ['히히, 간지러워', '한 번 더!', '너 손이 좋아']
};
function rand(a) { return a[Math.floor(Math.random() * a.length)]; }

function hideHint() { var h = $('#hint'); if (h) h.style.opacity = '0'; }


function doAct(key) {
  normaliseDay();
  if (!care(S, key)) return;
  anim.patUntil = performance.now() + 900;
  if (key === 'walk') {
    anim.walkStart = performance.now();
    anim.walkUntil = anim.walkStart + 1400;
  }
  if (key === 'pet') {
    anim.jumpStart = performance.now();
    anim.jumpUntil = anim.jumpStart + 700;
  }
  spawnHearts(key === 'walk' ? 5 : 3);
  hideHint();
  checkUnlocks();
  bubble(rand(REACT[key]), 1800);
  save(); render();
}

function pickMood(m) {
  normaliseDay();
  if (recordMood(S, m, today())) {
    checkUnlocks();
    bubble(MOODS[m].emo + ' ' + rand({
      happy: ['오늘 기분 최고야!', '좋은 하루 같이 보내자'],
      soso: ['그럭저럭, 그런 날도 있지', '잠깐 같이 쉬어 갈까?'],
      tired: ['오늘은 푹 쉬어도 괜찮아', '내가 옆에 있어 줄게'],
      angry: ['속상했구나, 다 토해 내자', '내가 안아 줄게']
    }[m]), 2200);
  } else {
    bubble(MOODS[m].emo + ' 기분을 다시 골랐어', 1600);
  }
  save(); render();
}

/* ---------------- 해금 ---------------- */
function checkUnlocks() {
  const { newly, newDecor } = unlockRewards(S);
  if (newDecor.length) {
    var d0 = newDecor[newDecor.length - 1];
    var show = function () {
      toast('새 소품 · ' + d0.name + ' 해금!');
      bubble(d0.line, 2200);
    };
    /* 모달이 떠 있으면 닫힌 뒤에 알린다 */
    setTimeout(function () { if (sheetOpen) setTimeout(show, 900); else show(); }, 500);
  }

  if (newly.length) queueEvolve(newly);
}

function queueEvolve(list) {
  list.sort(function (a, b) { return FORM_STAGE(a) - FORM_STAGE(b); });
  pendingEvolve = pendingEvolve.concat(list);
  if (!sheetOpen) runEvolve();
}

function runEvolve() {
  if (!pendingEvolve.length) return;
  var id = pendingEvolve.shift();
  var f = FORMS[id];
  if (f.route !== 'origin' && !S.route) {
    pendingEvolve = pendingEvolve.filter(other => FORMS[other].xp !== f.xp);
    runRouteChoice();
    return;
  }
  if (f.route !== 'origin' && f.route !== S.route) { runEvolve(); return; }
  evolveModal(id);
}

function runRouteChoice() {
    showRouteChoice(function () {
      S.form = S.route === 'cat' ? 'cat1' : 'dog1';
      unlock(S.form);
      evolveModal(S.form);
    });
}

function evolveModal(id) {
  var f = FORMS[id];
  S.form = id;
  S.aff = Math.min(100, S.aff + 4);
  anim.jumpStart = performance.now();
  anim.jumpUntil = anim.jumpStart + 700;
  spawnStars(18);
  spawnHearts(6);
  save();
  render();
  openSheet(
    '<div class="evo">' +
      '<span class="tag">' + (f.stage >= 4 ? '👑 최종 진화' : '✨ 진화!') + '</span>' +
      '<div class="glowbox"><canvas id="evoCanvas" width="200" height="200"></canvas></div>' +
      '<h4>' + f.name + '</h4>' +
      '<p>' + f.line + '</p>' +
    '</div>' +
    '<button class="btn primary" data-close style="width:100%">좋아, 계속 돌볼게!</button>',
    '진화'
  );
  var c = document.getElementById('evoCanvas');
  var ctx = c.getContext('2d');
  ctx.imageSmoothingEnabled = false;
  var ox = 100 - 20 * 5, oy = 100 - 20 * 5;
  Pixel.petSprite(id, { eyes: 'happy', pat: true }).paint(ctx, ox, oy, 5);
}

function showRouteChoice(after) {
  openSheet(
    '<h3 id="modalTitle">어떤 친구로 자라 볼까?</h3>' +
    '<p class="sub">한 번 고른 루트도 도감에서 언제든 바꿀 수 있어요.</p>' +
    '<div class="routes">' +
      '<button class="route" data-route="cat"><canvas width="112" height="112"></canvas><b>🐱 고양이</b><span>도도하고 포근한 냥이</span></button>' +
      '<button class="route" data-route="dog"><canvas width="112" height="112"></canvas><b>🐶 강아지</b><span>신나고 다정한 멍이</span></button>' +
    '</div>' +
    '<p class="dexnote">나중에 다른 루트도 함께 자라요</p>',
    '루트 선택'
  );
  var btns = document.querySelectorAll('.route');
  btns.forEach(function (b) {
    var r = b.getAttribute('data-route');
    var ctx = b.querySelector('canvas').getContext('2d');
    ctx.imageSmoothingEnabled = false;
    Pixel.petSprite(r === 'cat' ? 'cat1' : 'dog1', { eyes: 'open' }).paint(ctx, 0, 0, 2.8);
    b.addEventListener('click', function () {
      btns.forEach(function (x) { x.classList.remove('sel'); });
      b.classList.add('sel');
      S.route = r;
      S.seenRoute = true;
      S.form = r === 'cat' ? 'cat1' : 'dog1';
      unlock(S.form);
      save();
      closeSheet();
      setTimeout(function () { if (after) after(); render(); }, 260);
    });
  });
}

/* ---------------- 도감 ---------------- */
function openDex() {
  var total = Object.keys(FORMS).length;
  var html = '<h3 id="modalTitle">진화 도감</h3>' +
    '<p class="sub">해금한 모습은 언제든 변신할 수 있어요 · ' + S.unlocked.length + '/' + total + '</p>';

  function cell(id) {
    var f = FORMS[id];
    var isUnlocked = S.unlocked.indexOf(id) >= 0;
    var cur = S.form === id;
    return '<button class="dex ' + (isUnlocked ? '' : 'locked') + (cur ? ' cur' : '') + '" data-form="' + id + '" ' +
      (isUnlocked ? 'aria-label="' + f.name + '로 변신"' : 'aria-label="잠긴 모습, XP ' + f.xp + '에서 해금"') + '>' +
      (isUnlocked ? '' : '<span class="lock">🔒</span>') +
      '<canvas width="54" height="54" data-pix="' + id + '" data-lock="' + (isUnlocked ? 0 : 1) + '"></canvas>' +
      '<b>' + (isUnlocked ? f.name : '???') + '</b>' +
      '<em>' + (isUnlocked ? (f.stage === 0 ? '태어나기 전' : 'XP ' + f.xp) : 'XP ' + f.xp) + '</em>' +
      '</button>';
  }

  html += '<div class="dexflat" style="grid-template-columns:1fr 1fr;max-width:230px;margin:0 auto 12px">' +
    cell('egg') + cell('blob') + '</div>';

  html += '<div class="dexwrap">' +
    '<div class="branch"><h4>🐱 고양이 루트</h4><div class="dexlist">' +
      cell('cat1') + cell('cat2') + cell('cat3') + cell('cat4') +
    '</div></div>' +
    '<div class="branch"><h4>🐶 강아지 루트</h4><div class="dexlist">' +
      cell('dog1') + cell('dog2') + cell('dog3') + cell('dog4') +
    '</div></div>' +
    '</div>';

  html += '<p class="dexnote">' + (S.route ? '' : '아직 루트를 고르지 않았어요 · XP 30에서 선택') + '</p>';

  openSheet(html, '도감');

  document.querySelectorAll('.dex').forEach(function (b) {
    var id = b.getAttribute('data-form');
    var cv = b.querySelector('canvas');
    var ctx = cv.getContext('2d');
    ctx.imageSmoothingEnabled = false;
    var locked = cv.getAttribute('data-lock') === '1';
    var sp = Pixel.petSprite(id, { eyes: locked ? 'sleepy' : 'open' });
    if (locked) {
      sp.paint(ctx, 0, 0, 54 / 40, 0.16);
      ctx.fillStyle = 'rgba(120,100,85,.45)';
      ctx.font = '700 10px sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText('?', 27, 32);
    } else {
      sp.paint(ctx, 0, 0, 54 / 40);
    }
    b.addEventListener('click', function () {
      if (locked) { toast('XP ' + FORMS[id].xp + '에서 만날 수 있어요'); return; }
      if (S.form === id) { toast('지금 이 모습이에요'); return; }
      transform(id);
    });
  });
}

function transform(id) {
  var f = FORMS[id];
  spawnStars(12);
  S.form = id;
  save(); render();
  closeSheet();
  setTimeout(function () {
    toast(f.name + '(으)로 변신!');
    bubble(f.name + '! 반가워 ✨', 2000);
  }, 240);
}

/* ---------------- 설정 ---------------- */
function openSettings() {
  openSheet(
    '<h3 id="modalTitle">설정</h3>' +
    '<p class="sub"><span id="settingsName"></span>의 방 · D+' + dayNo() + '</p>' +
    '<div class="setrow"><div><div class="t">펫 이름</div><div class="d">방 안에서 불리는 이름</div></div>' +
      '<input class="nameinput" id="nameInput" maxlength="8" aria-label="펫 이름"></div>' +
    '<div class="setrow"><div><div class="t">매일 돌보기 알림</div><div class="d">이 기기에 설정을 저장해요</div></div>' +
      '<button class="switch" id="notifySwitch" aria-label="매일 돌보기 알림" role="switch" aria-checked="' + (S.notify ? 'true' : 'false') + '"><i></i></button></div>' +
    '<div class="setrow"><div><div class="t">함께한 기록</div><div class="d">' + dayNo() + '일 · 연속 ' + S.streak + '일 · 쓰다듬기 ' + S.pets + '회</div></div>' +
      '<span style="font-size:20px">🐾</span></div>' +
    '<div class="setrow"><div><div class="t">데이터</div><div class="d">기록은 기기에만 저장돼요</div></div>' +
      '<button class="btn ghost" style="height:38px;padding:0 12px;font-size:12px" id="resetBtn">처음부터</button></div>' +
    '<p class="dexnote" style="margin-top:14px">하루도트펫 v1.0 · 토스 미니앱</p>',
    '설정'
  );
  var ni = document.getElementById('nameInput');
  $('#settingsName').textContent = S.name;
  ni.value = S.name;
  ni.addEventListener('change', function () {
    var v = (ni.value || '').trim().slice(0, 8);
    if (v) { S.name = v; save(); render(); toast('이름을 ' + v + '(으)로 바꿨어요'); }
  });
  var sw = document.getElementById('notifySwitch');
  sw.addEventListener('click', function () {
    S.notify = !S.notify;
    sw.setAttribute('aria-checked', S.notify ? 'true' : 'false');
    save();
    toast(S.notify ? '알림 설정을 켰어요' : '알림을 껐어요');
  });
  document.getElementById('resetBtn').addEventListener('click', function () {
    if (confirm('기록을 모두 지우고 알부터 다시 시작할까요?')) {
      var name = S.name, notify = S.notify;
      S = fresh();
      S.name = name; S.notify = notify; S.unlocked = ['egg'];
      save(); render(); closeSheet(); toast('알부터 다시 시작해요');
    }
  });
}

/* ---------------- 모달 ---------------- */
function openSheet(html, label) {
  var m = $('#modal');
  var tst = $('#toast'); if (tst) tst.classList.remove('show');
  $('#sheetBody').innerHTML = html;
  if (!sheetOpen) returnFocus = document.activeElement;
  $('.app').inert = true;
  var h = document.querySelector('#sheetBody h3, #sheetBody h4');
  if (h) h.id = 'modalTitle';
  m.classList.add('open');
  sheetOpen = label || 'sheet';
  var first = m.querySelector('button, input');
  if (first) first.focus({ preventScroll: true });
}
function closeSheet() {
  var m = $('#modal');
  m.classList.remove('open');
  $('.app').inert = false;
  returnFocus?.focus();
  sheetOpen = null;
  setTimeout(function () {
    if (!sheetOpen) {
      $('#sheetBody').innerHTML = '';
      if (pendingEvolve.length) runEvolve();
    }
  }, 320);
}

/* ---------------- 자랑하기 ---------------- */
async function share() {
  var f = FORMS[S.form] || FORMS.blob;
  var msg = '내 하루도트펫은 ' + f.name + '! D+' + dayNo() + ' · 애정도 ' + Math.round(S.aff) + '% 🐾';

  const result = await sharePet(msg);
  if (result.via === 'manual') {
    openSheet('<h3>직접 복사하기</h3><textarea class="share-text" aria-label="공유 메시지" readonly></textarea>', '공유');
    const field = $('.share-text');
    field.value = result.text;
    field.focus(); field.select();
  } else {
    toast(result.via === 'clipboard' ? '자랑 메시지를 복사했어요' : '공유 창을 열었어요');
  }
}

/* ---------------- 이벤트 ---------------- */
function bind() {
  document.getElementById('tapzone').addEventListener('click', function () {
    doAct('pet');
    $('#hint').style.opacity = '0';
  });
  document.querySelectorAll('.mood').forEach(function (b) {
    b.addEventListener('click', function () { pickMood(b.getAttribute('data-mood')); });
  });
  document.querySelectorAll('.act').forEach(function (b) {
    b.addEventListener('click', function () { doAct(b.getAttribute('data-act')); });
  });
  document.getElementById('btnDex').addEventListener('click', openDex);
  document.getElementById('btnSettings').addEventListener('click', openSettings);
  document.getElementById('btnShare').addEventListener('click', share);
  document.getElementById('modal').addEventListener('click', function (e) {
    if (e.target.hasAttribute('data-close')) closeSheet();
  });
  document.addEventListener('keydown', function (e) {
    if (!sheetOpen) return;
    if (e.key === 'Escape') closeSheet();
    if (e.key === 'Tab') {
      const controls = $('#modal').querySelectorAll('button, input, textarea');
      const first = controls[0], last = controls[controls.length - 1];
      if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last.focus(); }
      else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
    }
  });
}

export async function boot() {
  const app = $('.app');
  app.inert = true;
  S = await store.load();
  if (rollDay(S, today())) save();
  initScene();
  bind();
  render();
  app.inert = false;
  requestAnimationFrame(loop);
  setInterval(normaliseDay, 1000);
  if (!S.mood) bubble('안녕! 나는 ' + S.name + '. 오늘 기분을 알려 줘 🐾', 3200);
  setTimeout(hideHint, 9000);
  if (S.xp >= 30 && !S.route) runRouteChoice();
}
