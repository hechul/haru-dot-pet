/* 펫과 방 PNG가 없을 때 사용하는 도트 렌더러 */
  'use strict';

  /* ------------------------------------------------------------------ *
   * 색 도구
   * ------------------------------------------------------------------ */
  function hex2rgb(h) {
    h = h.replace('#', '');
    if (h.length === 3) h = h[0] + h[0] + h[1] + h[1] + h[2] + h[2];
    return [parseInt(h.slice(0, 2), 16), parseInt(h.slice(2, 4), 16), parseInt(h.slice(4, 6), 16)];
  }
  function rgb2hex(r, g, b) {
    function p(v) { v = Math.max(0, Math.min(255, Math.round(v))); return (v < 16 ? '0' : '') + v.toString(16); }
    return '#' + p(r) + p(g) + p(b);
  }
  function mix(a, b, t) {
    var A = hex2rgb(a), B = hex2rgb(b);
    return rgb2hex(A[0] + (B[0] - A[0]) * t, A[1] + (B[1] - A[1]) * t, A[2] + (B[2] - A[2]) * t);
  }
  function lighten(c, t) { return mix(c, '#ffffff', t); }
  function darken(c, t) { return mix(c, '#2a1c19', t); }

  /* ------------------------------------------------------------------ *
   * 픽셀 표면
   * ------------------------------------------------------------------ */
  function Surf(w, h) {
    this.w = w; this.h = h;
    this.d = new Array(w * h).fill(null);
  }
  Surf.prototype.clone = function () {
    var s = new Surf(this.w, this.h);
    s.d = this.d.slice();
    return s;
  };
  Surf.prototype.set = function (x, y, c) {
    x = Math.round(x); y = Math.round(y);
    if (x < 0 || y < 0 || x >= this.w || y >= this.h) return;
    this.d[y * this.w + x] = c;
  };
  Surf.prototype.get = function (x, y) {
    x = Math.round(x); y = Math.round(y);
    if (x < 0 || y < 0 || x >= this.w || y >= this.h) return null;
    return this.d[y * this.w + x];
  };
  Surf.prototype.rect = function (x, y, w, h, c) {
    for (var j = 0; j < h; j++) for (var i = 0; i < w; i++) this.set(x + i, y + j, c);
  };
  Surf.prototype.span = function (y, x0, x1, c) {
    for (var x = x0; x <= x1; x++) this.set(x, y, c);
  };
  Surf.prototype.ellipse = function (cx, cy, rx, ry, c) {
    for (var y = Math.floor(cy - ry); y <= Math.ceil(cy + ry); y++) {
      var t = (y - cy) / ry;
      if (Math.abs(t) > 1) continue;
      var hw = rx * Math.sqrt(1 - t * t);
      this.span(y, Math.ceil(cx - hw), Math.floor(cx + hw), c);
    }
  };
  /** 둥근 사각(모서리 반경 r) */
  Surf.prototype.round = function (x, y, w, h, r, c) {
    for (var j = 0; j < h; j++) {
      var inset = 0;
      if (j < r) inset = Math.round(r - Math.sqrt(Math.max(0, r * r - (r - 1 - j) * (r - 1 - j))));
      else if (j >= h - r) inset = Math.round(r - Math.sqrt(Math.max(0, r * r - (r - 1 - (h - 1 - j)) * (r - 1 - (h - 1 - j)))));
      this.span(y + j, x + inset, x + w - 1 - inset, c);
    }
  };
  /** 통통한 사각형(모서리가 부드러운 초타원) */
  Surf.prototype.squircle = function (x, y, w, h, power, c) {
    var cx = x + (w - 1) / 2, cy = y + (h - 1) / 2;
    var rx = (w - 1) / 2, ry = (h - 1) / 2;
    for (var j = 0; j < h; j++) {
      var t = Math.abs((j - ry) / ry);
      if (t > 1) continue;
      var f = Math.pow(Math.max(0, 1 - Math.pow(t, power)), 0.62);
      this.span(y + j, Math.round(cx - rx * f), Math.round(cx + rx * f), c);
    }
  };
  Surf.prototype.outline = function (c) {
    var add = [];
    for (var y = 0; y < this.h; y++) {
      for (var x = 0; x < this.w; x++) {
        if (this.get(x, y)) continue;
        if (this.get(x - 1, y) || this.get(x + 1, y) || this.get(x, y - 1) || this.get(x, y + 1)) add.push([x, y]);
      }
    }
    for (var i = 0; i < add.length; i++) this.set(add[i][0], add[i][1], c);
  };
  Surf.prototype.bounds = function () {
    var x0 = this.w, y0 = this.h, x1 = -1, y1 = -1;
    for (var y = 0; y < this.h; y++) for (var x = 0; x < this.w; x++) {
      if (this.d[y * this.w + x]) {
        if (x < x0) x0 = x; if (x > x1) x1 = x;
        if (y < y0) y0 = y; if (y > y1) y1 = y;
      }
    }
    return { x0: x0, y0: y0, x1: x1, y1: y1, w: x1 - x0 + 1, h: y1 - y0 + 1 };
  };
  Surf.prototype.paint = function (ctx, ox, oy, scale, alpha) {
    if (alpha != null) ctx.globalAlpha = alpha;
    for (var y = 0; y < this.h; y++) {
      var x = 0;
      while (x < this.w) {
        var c = this.d[y * this.w + x];
        if (!c) { x++; continue; }
        var run = 1;
        while (x + run < this.w && this.d[y * this.w + x + run] === c) run++;
        ctx.fillStyle = c;
        const left = Math.round(ox + x * scale), top = Math.round(oy + y * scale);
        ctx.fillRect(left, top, Math.round(ox + (x + run) * scale) - left,
          Math.round(oy + (y + 1) * scale) - top);
        x += run;
      }
    }
    if (alpha != null) ctx.globalAlpha = 1;
  };

  /* ------------------------------------------------------------------ *
   * 펫 도감 정의
   * ------------------------------------------------------------------ */
  export const PET_BLOB_XP = 40;
  export const PET_ROUTE_XP = 100;
  export const PET_STAGE_XP = Object.freeze([180, 350, 600, 900]);
  export const PET_ROUTES = Object.freeze([
    { id: 'cat', name: '고양이', intro: '느긋하게 햇살을 모으는 친구' },
    { id: 'dog', name: '강아지', intro: '작은 모험도 신나게 떠나는 친구' },
    { id: 'rabbit', name: '토끼', intro: '포근한 하루를 좋아하는 친구' },
    { id: 'fox', name: '여우', intro: '활기찬 이야기를 모으는 친구' },
    { id: 'dragon', name: '아기 용', intro: '상상으로 구름을 그리는 친구' },
  ].map(Object.freeze));

  var FORMS = {
    egg:   { name: '알',          route: 'origin', stage: 0, xp: 0,   line: '아직 안에서 자고 있어요' },
    blob:  { name: '아기 몽글이', route: 'origin', stage: 1, xp: PET_BLOB_XP, line: '몽글몽글, 기분이 좋아' },

    cat1:  { name: '아기냥',      route: 'cat', stage: 1, xp: PET_STAGE_XP[0],  line: '야옹, 반가워' },
    cat2:  { name: '치즈냥',      route: 'cat', stage: 2, xp: PET_STAGE_XP[1],  line: '치즈 냄새 나? 히히' },
    cat3:  { name: '별빛냥',      route: 'cat', stage: 3, xp: PET_STAGE_XP[2], line: '별빛을 모아 왔어' },
    cat4:  { name: '왕관냥',      route: 'cat', stage: 4, xp: PET_STAGE_XP[3], line: '오늘도 나의 하루를 다스린다' },

    dog1:  { name: '아기멍',      route: 'dog', stage: 1, xp: PET_STAGE_XP[0],  line: '멍! 같이 놀자' },
    dog2:  { name: '시바멍',      route: 'dog', stage: 2, xp: PET_STAGE_XP[1],  line: '산책 가자! 산책!' },
    dog3:  { name: '구름멍',      route: 'dog', stage: 3, xp: PET_STAGE_XP[2], line: '구름 위를 걷는 기분이야' },
    dog4:  { name: '왕관멍',      route: 'dog', stage: 4, xp: PET_STAGE_XP[3], line: '너의 하루를 지켜 줄게' },

    rabbit1: { name: '아기토', route: 'rabbit', stage: 1, xp: PET_STAGE_XP[0], line: '내 옆에 폭신한 자리 하나 비워 뒀어.' },
    rabbit2: { name: '당근토', route: 'rabbit', stage: 2, xp: PET_STAGE_XP[1], line: '작은 당근 별 하나, 네 몫이야.' },
    rabbit3: { name: '보름토', route: 'rabbit', stage: 3, xp: PET_STAGE_XP[2], line: '달이 뜨면 구름 이불을 덮자.' },
    rabbit4: { name: '왕관토', route: 'rabbit', stage: 4, xp: PET_STAGE_XP[3], line: '오늘 하루에 달빛을 살짝 얹어 줄게.' },

    fox1: { name: '아기여우', route: 'fox', stage: 1, xp: PET_STAGE_XP[0], line: '있잖아, 오늘은 어디로 가 볼까?' },
    fox2: { name: '붉은여우', route: 'fox', stage: 2, xp: PET_STAGE_XP[1], line: '꼬리 끝에 작은 별이 따라왔어!' },
    fox3: { name: '구름여우', route: 'fox', stage: 3, xp: PET_STAGE_XP[2], line: '폭신한 구름 발자국을 따라와 봐.' },
    fox4: { name: '왕관여우', route: 'fox', stage: 4, xp: PET_STAGE_XP[3], line: '네가 들려준 이야기가 제일 반짝여.' },

    dragon1: { name: '아기용', route: 'dragon', stage: 1, xp: PET_STAGE_XP[0], line: '아직은 날개가 손바닥만 해.' },
    dragon2: { name: '물결용', route: 'dragon', stage: 2, xp: PET_STAGE_XP[1], line: '날개를 펴면 별빛이 물결처럼 일렁여.' },
    dragon3: { name: '별빛용', route: 'dragon', stage: 3, xp: PET_STAGE_XP[2], line: '구름 위에서 우리만의 별을 찾았어.' },
    dragon4: { name: '왕관용', route: 'dragon', stage: 4, xp: PET_STAGE_XP[3], line: '오늘의 상상도 하늘에 띄워 볼까?' },
  };

  var SKIN = {
    egg:  { fur: '#FFF3DC', shade: '#E7D3B4', light: '#FFFDF4', spot: '#C9DCC8', eye: '#3E2F2B', line: '#42312C' },
    blob: { fur: '#FCEBD0', shade: '#E8CDA8', light: '#FFFBF0', inner: '#F6BDB0', eye: '#3E2F2B', line: '#42312C' },

    cat1: { fur: '#EDE4D6', shade: '#D2C3AF', light: '#FEFBF4', inner: '#F3B7B0', eye: '#33404E', nose: '#E59B9B', line: '#42312C' },
    cat2: { fur: '#F5BE76', shade: '#DB9546', light: '#FDDCA9', inner: '#F5A9A0', mark: '#D4813A', eye: '#33404E', nose: '#E28A86', muzzle: '#FFF3DC', line: '#42312C' },
    cat3: { fur: '#4B5C82', shade: '#333F5B', light: '#6C7EA6', inner: '#F3B7B0', eye: '#F8E6A6', star: '#F8E6A6', nose: '#E8A1A1', muzzle: '#C9D3E8', line: '#20283A' },
    cat4: { fur: '#EFEAF7', shade: '#D6D0E6', light: '#FFFFFF', inner: '#F3B7B0', eye: '#33404E', nose: '#E59B9B', muzzle: '#FFFFFF', gold: '#F3C24D', jewel: '#DE5A6E', line: '#42312C' },

    dog1: { fur: '#F8E9CE', shade: '#E0CAA4', ear: '#EBD3AE', light: '#FFFCEE', inner: '#EFC3A6', eye: '#33404E', nose: '#4A3A34', muzzle: '#FFF8E9', line: '#42312C' },
    dog2: { fur: '#EAA65F', shade: '#C57B37', ear: '#D08A45', light: '#F9D3A3', inner: '#B9683F', eye: '#33404E', nose: '#3E2F2B', muzzle: '#FFF4E4', brow: '#FBE1C2', line: '#42312C' },
    dog3: { fur: '#FAFDFF', shade: '#D3E0F1', ear: '#E6EFFA', light: '#FFFFFF', inner: '#D7E3F4', eye: '#33404E', nose: '#8FA3BC', muzzle: '#F1F6FC', line: '#67758A' },
    dog4: { fur: '#FFFEF9', shade: '#E4DDCE', ear: '#F1E9DC', light: '#FFFFFF', inner: '#EFC3A6', eye: '#33404E', nose: '#4A3A34', muzzle: '#FFFFFF', gold: '#F3C24D', jewel: '#D9536B', collar: '#D9536B', line: '#42312C' }
  };

  /* ------------------------------------------------------------------ *
   * 고화질 픽셀아트 (public/art)
   * ------------------------------------------------------------------ */
  function isCat(f) { return f.indexOf('cat') === 0; }
  function isDog(f) { return f.indexOf('dog') === 0; }

  /* ------------------------------------------------------------------ *
   * 펫 스프라이트 40×40 (바닥 y=37, 중심 x=20)
   * ------------------------------------------------------------------ */
  var G = 37, CX = 20;

  /** 실루엣 안쪽 가장자리를 따라 그늘을 넣습니다(들쭉날쭉 없이). */
  function innerShade(s, y0, y1, side, color, width) {
    if (side === 'bottom') {
      for (var x = 0; x < s.w; x++) {
        var low = -1;
        for (var yy = y1; yy >= y0; yy--) { if (s.get(x, yy)) { low = yy; break; } }
        if (low >= 0) s.rect(x, low - width + 1, 1, width, color);
      }
      return;
    }
    for (var y = y0; y <= y1; y++) {
      if (side === 'left') {
        for (var x = 0; x < s.w; x++) if (s.get(x, y)) { s.rect(x, y, width, 1, color); break; }
      } else if (side === 'right') {
        for (var x2 = s.w - 1; x2 >= 0; x2--) if (s.get(x2, y)) { s.rect(x2 - width + 1, y, width, 1, color); break; }
      }
    }
  }

  const FANTASY_SKINS = {
    rabbit: { fur: '#f6dfb9', shade: '#dba989', light: '#fff3d7', inner: '#ebaca7', eye: '#46352d', line: '#8d624a', accent: '#b17466' },
    fox:    { fur: '#eea260', shade: '#ba6644', light: '#fff0d4', inner: '#d58570', eye: '#4a322b', line: '#8a533e', accent: '#749a8b' },
    dragon: { fur: '#85b5a2', shade: '#5e8d80', light: '#d5e7b9', inner: '#a4c9b0', eye: '#3e3832', line: '#695f4e', accent: '#cf9e56' },
  };

  /** Render a small species-specific backup when the packaged PNG is unavailable. */
  function fantasySprite(s, route, stage, opts) {
    const k = FANTASY_SKINS[route];
    const ground = G - (opts.bob ? 1 : 0);
    const head = ground - 14 - stage;
    const r = 6 + stage;
    const tail = (opts.tail || 0) % 3;
    const ear = opts.ear ? 1 : 0;

    if (route === 'rabbit') {
      s.ellipse(CX + r - 1, ground - 4 + tail, 3 + stage / 2, 3, k.light);
      for (const side of [-1, 1]) {
        const x = CX + side * (stage + 1) + ear;
        s.round(x - 2, head - 9 - stage, 5, 11 + stage, 2, k.fur);
        s.round(x - 1, head - 7 - stage, 3, 8 + stage, 1, k.inner);
      }
    } else if (route === 'fox') {
      s.ellipse(CX + r - 1, ground - 4, 5 + stage / 2, 3, k.shade);
      s.ellipse(CX + r + 2, ground - 7 + tail, 5, 3 + stage / 2, k.fur);
      s.ellipse(CX + r + 4, ground - 9 + tail, 3, 2, k.light);
      for (const side of [-1, 1]) {
        const x = CX + side * (r - 3) + ear;
        triUp(s, x, head, 7, 7 + stage, k.fur);
        triUp(s, x, head - 1, 4, 4 + stage, k.inner);
      }
    } else {
      // Tiny webbed wings behind the body, two pale horns above the brow.
      for (const side of [-1, 1]) {
        const left = side < 0 ? CX - r - 7 : CX + r - 2;
        s.round(left, ground - 12 - stage - ear, 9, 7 + stage, 3, k.shade);
        s.ellipse(left + 4, ground - 10 - stage - ear, 3, 2, k.inner);
        triUp(s, CX + side * (r - 3), head - 1, 5, 5 + stage, k.light);
      }
      s.ellipse(CX + r, ground - 4 + tail, 5, 2, k.fur);
      s.rect(CX + r + 4, ground - 7 + tail, 2, 3, k.shade);
    }

    s.ellipse(CX, ground - 5, r - 2, 5, k.shade);
    s.ellipse(CX - 1, ground - 5, r - 3, 4, k.light);
    s.ellipse(CX, head + 5, r, 8, k.shade);
    s.ellipse(CX - 1, head + 4, r - 1, 7, k.fur);
    s.rect(CX - 4, head, 4, 2, k.light);
    s.round(CX - 5, ground - 2, 4, 3, 1, k.light);
    s.round(CX + 2, ground - 2, 4, 3, 1, k.light);
    drawEye(s, CX - 5 - (stage >= 3 ? 1 : 0), head + 3, opts.eyes || 'open', 1, k);
    drawEye(s, CX + 1 + (stage >= 3 ? 1 : 0), head + 3, opts.eyes || 'open', 1, k);
    s.rect(CX - 1, head + 8, 2, 1, k.line);
    s.set(CX, head + 9, k.line);
    if (opts.pat || stage >= 2) {
      s.rect(CX - r + 1, head + 8, 3, 1, '#ebaca7');
      s.rect(CX + r - 3, head + 8, 3, 1, '#ebaca7');
    }
    drawCollar(s, { ...k, collar: k.accent, jewel: '#ebbf72' }, CX, ground - 5, route);
    if (stage === 2) {
      star(s, CX + r + 1, head - 5, '#eec981', opts.twinkle);
      s.set(CX - r, head - 2, '#eec981');
    }
    if (stage === 3) {
      s.ellipse(CX - r + 1, ground - 6, 4, 2, '#f8e7c8');
      s.ellipse(CX + r - 1, ground - 8, 4, 2, '#f8e7c8');
      s.ellipse(CX + r, ground - 9, 2, 2, '#fff3d7');
    }
    if (stage === 4) {
      drawCrown(s, { ...k, gold: '#efc56d', jewel: k.accent }, CX, head - 2);
      star(s, CX + r + 3, head - 4, '#eec981', opts.twinkle);
    }
    s.outline(k.line);
    return s;
  }

  function petSprite(form, opts) {
    opts = opts || {};
    var s = new Surf(40, 40);
    if (form === 'egg') return eggSprite(s, opts);
    if (form === 'blob') return blobSprite(s, opts);
    const data = FORMS[form];
    if (!data) return eggSprite(s, opts);
    if (Object.hasOwn(FANTASY_SKINS, data.route)) return fantasySprite(s, data.route, data.stage, opts);

    var k = SKIN[form];
    var st = FORMS[form].stage;
    var bob = opts.bob ? 1 : 0;
    var walk = opts.walk || 0;
    var ground = G - bob;

    var headW = [0, 18, 21, 22, 23][st];
    var headH = [0, 16, 18, 19, 20][st];
    var hx = CX - Math.round((headW - 1) / 2);
    var hy = ground - [0, 19, 22, 24, 25][st] + 1;
    var hcy = hy + headH / 2;

    /* --- 꼬리 (몸 뒤) --- */
    drawTail(s, form, k, headW, ground, opts.tail || 0, opts);

    /* --- 몸통 --- */
    var bodyW = headW - 6;
    var bodyTop = hy + headH - 4;
    var bx = CX - Math.round((bodyW - 1) / 2);
    s.round(bx, bodyTop, bodyW, ground - bodyTop + 1, 2, k.fur);
    /* 앞발 */
    s.round(CX - 5, ground - 1 + (walk ? 1 : 0), 4, 2, 1, k.light);
    s.round(CX + 1, ground - 1 + (walk ? 0 : 1), 4, 2, 1, k.light);
    s.set(CX - 4, ground - 1, k.shade);
    s.set(CX + 3, ground - 1 + (walk ? 0 : 1), k.shade);
    innerShade(s, bodyTop, ground, 'bottom', k.shade, 1);
    innerShade(s, bodyTop + 2, ground - 2, 'left', k.shade, 1);

    /* --- 귀 (머리 뒤) --- */
    if (isCat(form)) drawCatEars(s, k, hx, hy, headW, headH, st, opts);
    if (isDog(form)) drawDogEars(s, k, hx, hy, headW, headH, st, opts);

    /* --- 머리 --- */
    s.ellipse(CX, hcy, headW / 2, headH / 2, k.fur);

    /* --- 머리 명암 --- */
    innerShade(s, Math.round(hy + headH * 0.42), hy + headH - 1, 'left', k.shade, 1);
    innerShade(s, Math.round(hy + headH * 0.55), hy + headH - 1, 'bottom', k.shade, 1);
    s.rect(hx + 3, hy + 2, 4, 2, lighten(k.fur, 0.42));
    s.set(hx + 3, hy + 4, lighten(k.fur, 0.3));

    /* --- 무늬 --- */
    if (form === 'cat2') {
      s.rect(CX - 4, hy + 2, 1, 2, k.mark);
      s.rect(CX - 1, hy + 1, 2, 2, k.mark);
      s.rect(CX + 3, hy + 2, 1, 2, k.mark);
      innerShade(s, hy + 5, hy + 8, 'left', k.mark, 1);
      innerShade(s, hy + 5, hy + 8, 'right', k.mark, 1);
    }
    if (form === 'dog2') {
      s.rect(CX - 6, hy + 3, 3, 1, k.brow);
      s.rect(CX + 3, hy + 3, 3, 1, k.brow);
      s.rect(CX - 2, hy + 2, 3, 1, k.brow);
    }
    if (form === 'cat3') {
      star(s, CX + 4, hy + 4, k.star, opts.twinkle);
      star(s, hx + 3, hy + 9, lighten(k.star, 0.2));
      s.set(CX + 2, hy + 11, k.star);
      s.set(CX - 5, hy + 12, lighten(k.star, 0.2));
      s.rect(CX - 1, hy - 3, 1, 3, '#BFC9E0');
      star(s, CX - 1, hy - 6, k.star, opts.twinkle);
    }
    if (form === 'dog3') {
      s.ellipse(CX - 5, hy + 2, 3.0, 2.0, k.light);
      s.ellipse(CX + 5, hy + 2, 2.6, 1.8, k.light);
      s.ellipse(CX, hy + 1, 3.4, 2.0, k.light);
    }

    /* --- 눈 --- */
    var eyeY = Math.round(hcy) - 3;
    var eyeOff = st >= 2 ? 7 : 6;
    drawEye(s, CX - eyeOff, eyeY, opts.eyes || 'open', st, k);
    drawEye(s, CX + eyeOff - 4, eyeY, opts.eyes || 'open', st, k);

    /* --- 코·입 --- */
    var noseY = Math.round(hcy) + 3;
    if (isCat(form)) {
      s.rect(CX - 1, noseY, 2, 1, k.nose);
      s.set(CX - 2, noseY + 2, k.line);
      s.set(CX + 1, noseY + 2, k.line);
      s.set(CX, noseY + 3, k.line);
      if (opts.tongue) s.set(CX, noseY + 4, '#E8838E');
    } else {
      s.ellipse(CX, noseY + 2, 3.4, 2.2, k.muzzle);
      s.rect(CX - 1, noseY, 3, 2, k.nose);
      s.set(CX - 1, noseY, lighten(k.nose, 0.5));
      s.set(CX - 2, noseY + 3, k.line);
      s.set(CX + 1, noseY + 3, k.line);
      s.rect(CX - 1, noseY + 4, 3, 1, k.line);
      s.set(CX, noseY + 5, k.line);
      if (opts.tongue) { s.rect(CX - 1, noseY + 5, 2, 2, '#E8838E'); s.set(CX, noseY + 6, '#D96C7A'); }
    }

    /* --- 볼터치 --- */
    if (opts.pat || st >= 3) {
      var bc = form === 'cat3' ? '#E8A1A1' : '#F6BCB2';
      s.rect(hx + 1, noseY, 3, 1, bc);
      s.rect(hx + headW - 4, noseY, 3, 1, bc);
    }

    /* --- 목걸이 / 왕관 --- */
    if (st >= 3) drawCollar(s, k, CX, hy + headH - 2, form);
    if (st === 4) drawCrown(s, k, CX, hy);

    if (form === 'cat3') {
      for (const side of [-1, 1]) {
        const x = CX + side * 10, y = hy - 5 - (opts.ear || 0);
        s.rect(x, y - 2, 1, 5, '#ffd573');
        star(s, x, y, '#ffe6a0', opts.twinkle);
      }
    }
    if (form === 'dog3') {
      const y = ground - 9 + (opts.tail || 0);
      s.ellipse(CX + 13, y, 4, 3, '#cedbed');
      s.ellipse(CX + 15, y - 2, 3, 3, '#fff9eb');
      s.ellipse(CX + 12, y - 2, 2, 2, '#ffffff');
    }
    s.outline(k.line);
    return s;
  }

  function star(s, x, y, c, twinkle) {
    s.set(x, y, c);
    s.set(x - 1, y, c); s.set(x + 1, y, c);
    s.set(x, y - 1, c); s.set(x, y + 1, c);
    if (twinkle) s.set(x + 2, y + 1, lighten(c, 0.5));
  }

  /** 위로 뾰족한 삼각형 */
  function triUp(s, cx, baseY, baseW, h, c) {
    for (var i = 0; i < h; i++) {
      var w = Math.max(3, Math.round(baseW * (i + 1) / h));
      var y = baseY - h + 1 + i;
      var x0 = cx - Math.floor((w - 1) / 2);
      s.span(y, x0, x0 + w - 1, c);
    }
  }

  function drawCatEars(s, k, hx, hy, headW, headH, st, opts) {
    var h = 7 + (st >= 3 ? 1 : 0) + (st >= 4 ? 1 : 0);
    var sway = opts.ear || 0;
    var rx = headW / 2, ry = headH / 2, hcx = hx + (headW - 1) / 2, hcy = hy + (headH - 1) / 2;
    function topAt(x) {
      var t = (x - hcx) / rx;
      return hcy - ry * Math.sqrt(Math.max(0, 1 - t * t));
    }
    var lx = Math.round(hx + headW * (st >= 4 ? 0.20 : 0.23)) + sway;
    var rx2 = Math.round(hx + headW * (st >= 4 ? 0.80 : 0.77)) - sway;
    var lBase = Math.round(topAt(lx)) + 2;
    var rBase = Math.round(topAt(rx2)) + 2;
    triUp(s, lx, lBase, 7, h, k.fur);
    triUp(s, rx2, rBase, 7, h, k.fur);
    /* 귀 안쪽 */
    s.rect(lx - 1, lBase - h + 2, 2, 3, k.inner);
    s.rect(rx2 - 1, rBase - h + 2, 2, 3, k.inner);
  }

  function drawDogEars(s, k, hx, hy, headW, headH, st, opts) {
    var drop = 9 + Math.min(2, st);
    var sway = opts.ear || 0;
    var lx = hx - 1 + sway, rx = hx + headW - 2 - sway;
    var ec = k.ear || k.shade;
    s.round(lx, hy + 2, 4, drop, 2, ec);
    s.round(rx, hy + 2, 4, drop, 2, ec);
    s.rect(lx + 1, hy + 5, 1, drop - 6, darken(ec, 0.14));
    s.rect(rx + 2, hy + 5, 1, drop - 6, darken(ec, 0.14));
    s.rect(lx + 1, hy + 3, 2, 1, k.fur);
    s.rect(rx + 1, hy + 3, 2, 1, k.fur);
  }

  function drawTail(s, form, k, headW, ground, phase, opts) {
    var right = CX + Math.round((headW - 1) / 2) - 2;
    var baseY = ground - 9;
    var p = phase % 3;
    if (form === 'cat3') {
      s.rect(right, baseY + 3, 3, 4, k.fur);
      s.rect(right + 2, baseY - 1 + p, 3, 5, k.fur);
      s.rect(right + 4, baseY - 5 + p, 2, 5, k.fur);
      star(s, right + 5, baseY - 6 + p, k.star, opts.twinkle);
    } else if (form === 'dog2' || form === 'dog4') {
      s.ellipse(right + 4, baseY - 2 + p, 5.2, 4.6, k.fur);
      s.ellipse(right + 4, baseY - 2 + p, 2.4, 2.0, k.shade);
      s.round(right - 1, baseY + 2, 4, 4, 2, k.fur);
      s.set(right + 6, baseY - 5 + p, k.light);
    } else if (form === 'dog3') {
      s.ellipse(right + 1, baseY + 3, 3.6, 3.2, k.fur);
      s.ellipse(right + 4, baseY - 1 + p, 3.4, 3.0, k.light);
    } else if (isDog(form)) {
      s.round(right - 1, baseY + 3, 4, 4, 2, k.fur);
      s.rect(right + 2, baseY + p, 3, 5, k.fur);
      s.set(right + 3, baseY - 1 + p, k.light);
    } else {
      s.rect(right, baseY + 4, 3, 3, k.fur);
      s.rect(right + 2, baseY + 1 + p, 2, 5, k.fur);
      s.rect(right + 3, baseY - 3 + p, 2, 5, k.fur);
      s.set(right + 4, baseY - 4 + p, k.light);
    }
  }

  function drawEye(s, x, y, eyes, st, k) {
    var size = st >= 2 ? 5 : 4;
    if (eyes === 'blink') {
      s.rect(x, y + size - 2, size, 1, k.line);
      s.set(x - 1, y + size - 3, k.line);
      s.set(x + size, y + size - 3, k.line);
      return;
    }
    if (eyes === 'happy') {
      s.set(x - 1, y + 2, k.line);
      s.set(x, y + 1, k.line);
      s.set(x + 1, y + 1, k.line);
      s.set(x + 2, y + 2, k.line);
      s.set(x + 3, y + 1, k.line);
      s.set(x + 4, y + 2, k.line);
      return;
    }
    if (eyes === 'sleepy') {
      s.rect(x, y + 1, size, 1, k.line);
      s.set(x - 1, y + 2, k.line);
      return;
    }
    s.round(x, y, size, size, 1, k.eye);
    s.set(x, y, '#FFFFFF');
    s.set(x + 1, y, '#FFFFFF');
    s.set(x, y + 1, '#FFFFFF');
    s.set(x + 1, y + 1, k.eye);
    s.set(x + size - 1, y + size - 1, lighten(k.eye, 0.55));
    if (st >= 3) s.set(x + 2, y + size - 1, lighten(k.eye, 0.75));
  }

  function drawCollar(s, k, cx, y, form) {
    var col = k.collar || k.gold || '#E8B44F';
    s.rect(cx - 4, y, 9, 1, col);
    var tag = k.jewel || k.gold || '#E8B44F';
    s.rect(cx - 1, y + 1, 2, 1, tag);
  }

  function drawCrown(s, k, cx, hy) {
    var gold = k.gold || '#F3C24D';
    var dark = darken(gold, 0.2);
    var y = hy - 4;
    s.rect(cx - 4, y + 1, 9, 3, gold);
    s.rect(cx - 4, y + 3, 9, 1, dark);
    s.rect(cx - 4, y - 1, 1, 2, gold);
    s.rect(cx - 1, y - 2, 1, 3, gold);
    s.rect(cx + 3, y - 1, 1, 2, gold);
    s.set(cx - 4, y - 2, '#FFF3C4');
    s.set(cx, y - 3, '#FFF3C4');
    s.set(cx + 3, y - 2, '#FFF3C4');
    s.set(cx - 2, y + 2, k.jewel || '#E0576B');
    s.set(cx + 1, y + 2, k.jewel || '#E0576B');
  }

  function eggSprite(s, opts) {
    var k = SKIN.egg;
    var cx = CX + (opts.tilt ? 1 : 0), cy = 27;
    s.ellipse(cx, cy, 7.6, 9.6, k.fur);
    innerShade(s, cy + 2, cy + 10, 'left', k.shade, 2);
    s.rect(cx - 5, cy - 6, 3, 3, '#FFFFFF');
    s.set(cx - 3, cy - 2, k.spot); s.set(cx - 2, cy - 1, k.spot);
    s.set(cx + 3, cy + 2, k.spot); s.set(cx + 4, cy + 3, k.spot);
    s.set(cx + 2, cy - 4, k.spot); s.set(cx - 1, cy + 4, k.spot);
    // A seedling and soft wings give the shell a face even before hatching.
    s.rect(cx, cy-12, 2, 4, '#78925e');
    s.ellipse(cx+3, cy-13, 3, 1.5, '#b5c87c');
    s.ellipse(cx-2, cy-12, 2, 1.3, '#94af74');
    s.ellipse(cx-7, cy+4, 2.5, 2, '#fff6d9');
    s.ellipse(cx+7, cy+4, 2.5, 2, '#fff6d9');
    const eyeHeight = opts.eyes === 'blink' || opts.eyes === 'happy' ? 1 : 3;
    s.rect(cx-4, cy, 2, eyeHeight, k.eye);
    s.rect(cx+3, cy, 2, eyeHeight, k.eye);
    s.rect(cx-1, cy+3, 2, 1, '#aa6d53');
    s.rect(cx-6, cy+3, 2, 1, '#edaa97');
    s.rect(cx+5, cy+3, 2, 1, '#edaa97');
    if (opts.crack) {
      s.set(cx - 1, cy - 5, '#C2AE8C'); s.set(cx - 2, cy - 4, '#C2AE8C');
      s.set(cx - 2, cy - 3, '#C2AE8C'); s.set(cx - 3, cy - 2, '#C2AE8C');
      s.set(cx + 1, cy - 4, '#C2AE8C'); s.set(cx + 2, cy - 3, '#C2AE8C');
    }
    s.outline(k.line);
    return s;
  }

  function blobSprite(s, opts) {
    var k = SKIN.blob, bob = opts.bob ? 1 : 0;
    var ground = G - bob, cy = ground - 8;
    s.ellipse(CX, cy, 8.8, 7.8, k.fur);
    s.ellipse(CX - 6, cy - 3, 2.8, 2.6, k.fur);
    s.ellipse(CX + 6, cy - 2, 2.6, 2.4, k.fur);
    s.ellipse(CX, cy - 6, 3.4, 2.4, k.fur);
    /* 이파리 */
    s.rect(CX, cy - 9, 1, 3, '#7FA97C');
    s.ellipse(CX - 1, cy - 11, 2.2, 1.4, '#9AD2A0');
    s.ellipse(CX + 2, cy - 12, 1.8, 1.2, '#7FBE85');
    innerShade(s, cy + 2, cy + 7, 'left', k.shade, 2);
    s.rect(CX - 4, cy - 6, 3, 2, '#FFFFFF');
    s.round(CX - 6, ground - 2, 5, 3, 1, k.light);
    s.round(CX + 2, ground - 2, 5, 3, 1, k.light);
    var ey = cy;
    if (opts.eyes === 'blink') { s.rect(CX - 5, ey, 3, 1, k.eye); s.rect(CX + 3, ey, 3, 1, k.eye); }
    else if (opts.eyes === 'happy') {
      s.set(CX - 6, ey + 1, k.eye); s.set(CX - 5, ey, k.eye); s.set(CX - 4, ey + 1, k.eye);
      s.set(CX + 2, ey + 1, k.eye); s.set(CX + 3, ey, k.eye); s.set(CX + 4, ey + 1, k.eye);
    } else {
      s.round(CX - 5, ey - 2, 4, 4, 1, k.eye);
      s.round(CX + 2, ey - 2, 4, 4, 1, k.eye);
      s.set(CX - 5, ey - 2, '#FFFFFF'); s.set(CX + 2, ey - 2, '#FFFFFF');
      s.set(CX - 4, ey - 1, mix(k.eye, '#B7D4EE', 0.4)); s.set(CX + 3, ey - 1, mix(k.eye, '#B7D4EE', 0.4));
    }
    s.set(CX - 1, cy + 4, k.eye); s.set(CX, cy + 3, k.eye); s.set(CX + 1, cy + 4, k.eye);
    if (opts.pat) { s.rect(CX - 8, cy + 1, 2, 1, '#F2A79C'); s.rect(CX + 7, cy + 1, 2, 1, '#F2A79C'); }
    s.outline(k.line);
    return s;
  }

  /* ------------------------------------------------------------------ *
   * 방 — 96×64
   * ------------------------------------------------------------------ */
  var R = {
    wall: '#FCEEDB', stripe: '#F9E5CB', dot: '#F3DCC0',
    wainscot: '#F2DFC4', wainscotLine: '#E7CDAB',
    base: '#E3C098', baseDark: '#C79B70',
    floor: '#EFD3B2', floorAlt: '#E9C9A4', floorLine: '#D3AC83',
    wood: '#C78C59', woodDark: '#A87043', woodLight: '#DEAC74',
    rug: '#F2C0AE', rugLight: '#FBE2D5', rugTrim: '#D78A77',
    leaf: '#5E9E69', leaf2: '#7FBE85', leaf3: '#4A8556',
    pot: '#D9885F', potDark: '#B76A47',
    lamp: '#F1C14F',
    ink: '#4A3A34'
  };

  var WIN = { x: 4, y: 6, w: 36, h: 25, glass: { x: 7, y: 9, w: 30, h: 19 } };

  function roomSurface(unlocked) {
    var s = new Surf(96, 64);
    unlocked = unlocked || [];
    function has(id) { return unlocked.indexOf(id) >= 0; }

    s.rect(0, 0, 96, 34, R.wall);
    for (var x = 0; x < 96; x += 12) s.rect(x, 0, 2, 34, R.stripe);
    for (var y = 5; y < 33; y += 7) {
      for (var x2 = 4 + (y % 2 ? 3 : 0); x2 < 96; x2 += 12) {
        s.set(x2, y, R.dot); s.set(x2 + 1, y, R.dot); s.set(x2, y + 1, R.dot);
      }
    }
    s.rect(0, 34, 96, 1, '#E7C9A2');
    s.rect(0, 35, 96, 5, R.wainscot);
    for (var wx = 0; wx < 96; wx += 10) s.rect(wx, 36, 1, 4, R.wainscotLine);
    s.rect(0, 40, 96, 1, R.baseDark);
    s.rect(0, 41, 96, 2, R.base);

    s.rect(0, 43, 96, 21, R.floor);
    for (var fy = 43; fy < 64; fy += 5) {
      var alt = ((fy - 43) / 5) % 2 === 0;
      s.rect(0, fy, 96, 1, 'rgba(178,140,98,0.45)');
      if (alt) s.rect(0, fy + 1, 96, 4, R.floorAlt);
      for (var fx = (alt ? 7 : 22); fx < 96; fx += 30) s.rect(fx, fy + 1, 1, 4, 'rgba(178,140,98,0.30)');
    }
    s.rect(0, 43, 96, 2, 'rgba(150,110,70,0.13)');

    drawWindowFrame(s);
    if (has('shelf')) drawShelf(s);
    if (has('frame')) drawFrame(s);
    if (has('bunting')) drawBunting(s);
    if (has('rug')) drawRug(s);
    if (has('plant')) drawPlant(s);
    if (has('lamp')) drawLamp(s);
    drawBowl(s);
    return s;
  }

  function drawWindowFrame(s) {
    var x = WIN.x, y = WIN.y, w = WIN.w, h = WIN.h;
    var g = WIN.glass;
    /* 커튼 */
    s.rect(x - 3, y + 1, 3, h - 2, '#F7DCCB');
    s.rect(x - 3, y + 1, 1, h - 2, '#EFCBB6');
    s.rect(x + w, y + 1, 3, h - 2, '#F7DCCB');
    s.rect(x + w + 2, y + 1, 1, h - 2, '#EFCBB6');
    s.rect(x - 4, y - 2, w + 8, 2, R.woodDark);
    s.rect(x, y, w, h, R.wood);
    s.rect(x + 1, y + 1, w - 2, h - 2, R.woodLight);
    s.rect(g.x, g.y, g.w, g.h, '#C6DFEC');
    s.rect(g.x + 2, g.y + 2, 5, 1, 'rgba(255,255,255,0.55)');
    s.rect(g.x + 2, g.y + 3, 2, 3, 'rgba(255,255,255,0.35)');
    s.rect(x - 3, y + h, w + 6, 2, R.woodLight);
    s.rect(x - 3, y + h + 2, w + 6, 1, R.woodDark);
  }

  function drawRug(s) {
    var cx = 62, cy = 54;
    s.ellipse(cx, cy, 28, 7.6, R.rugTrim);
    s.ellipse(cx, cy, 26, 6.6, R.rug);
    s.ellipse(cx, cy, 20, 4.6, R.rugLight);
    s.ellipse(cx, cy, 12, 2.6, R.rug);
    for (var i = 0; i < 6; i++) {
      var px = cx - 15 + i * 6;
      s.set(px, cy - 4, R.rugLight);
      s.set(px, cy + 4, R.rugLight);
    }
  }

  function drawPlant(s) {
    /* 화분 */
    s.rect(9, 55, 11, 2, R.potDark);
    s.rect(8, 57, 13, 5, R.pot);
    s.rect(8, 61, 13, 1, R.potDark);
    s.rect(10, 58, 2, 1, '#E8A37C');
    /* 잎: 둥근 덩어리 3개 + 하이라이트 */
    s.ellipse(14, 50.5, 5.6, 4.4, R.leaf3);
    s.ellipse(10.5, 52.5, 3.6, 2.8, R.leaf);
    s.ellipse(17.5, 52.0, 3.4, 2.6, R.leaf2);
    s.ellipse(13, 47.0, 3.2, 2.6, R.leaf2);
    s.rect(13, 48, 2, 9, R.leaf3);
    s.set(12, 46, '#9AD2A0');
    s.set(16, 49, '#9AD2A0');
    s.set(11, 51, '#9AD2A0');
    s.outline('#3B5A40');
  }

  function drawLamp(s) {
    /* 스탠드: 받침 → 기둥 → 갓 */
    s.rect(84, 60, 9, 2, '#B9895E');
    s.rect(84, 61, 9, 1, '#9E7250');
    s.rect(88, 34, 2, 27, '#C09A6C');
    /* 갓 */
    s.rect(85, 27, 8, 1, '#FFE9B0');
    s.rect(84, 28, 10, 2, R.lamp);
    s.rect(83, 30, 12, 2, '#E0AC44');
    s.rect(83, 31, 12, 1, '#C2923A');
    s.set(88, 33, '#FFE9B0');
    s.outline('#7A5A3A');
  }

  function drawShelf(s) {
    s.rect(62, 18, 30, 2, R.wood);
    s.rect(62, 20, 30, 1, R.woodDark);
    s.rect(64, 12, 3, 6, '#8FB2A6');
    s.rect(68, 13, 2, 5, '#E2A0A0');
    s.rect(71, 11, 3, 7, '#F0C978');
    s.rect(75, 14, 4, 4, '#9BA6C9');
    s.rect(84, 14, 6, 4, '#D9885F');
    s.ellipse(87, 12, 3, 2.2, R.leaf);
    s.outline('#6E4E36');
  }

  function drawFrame(s) {
    s.rect(45, 10, 14, 12, R.wood);
    s.rect(47, 12, 10, 8, '#FDF6EA');
    s.rect(49, 15, 2, 2, '#E9A0A8');
    s.rect(51, 16, 3, 1, '#E9A0A8');
    s.set(55, 14, '#8FB2A6');
    s.rect(45, 10, 14, 1, R.woodLight);
    s.outline('#6E4E36');
  }

  function drawBunting(s) {
    s.rect(0, 1, 96, 1, '#B98A63');
    for (var i = 0; i < 10; i++) {
      var x = 3 + i * 10;
      var y = 2 + (i % 2);
      s.rect(x, y, 4, 1, '#E3A0A0');
      s.rect(x + 1, y + 1, 2, 2, i % 3 === 0 ? '#8FB2A6' : (i % 3 === 1 ? '#F0C978' : '#A9B6DC'));
    }
  }

  function drawBowl(s) {
    /* 물그릇 */
    s.rect(28, 57, 11, 1, '#B99B7F');
    s.rect(29, 54, 9, 3, '#E4D2BE');
    s.rect(30, 53, 7, 1, '#F7EDE0');
    s.rect(31, 53, 5, 1, '#9CC7DC');
    s.rect(30, 55, 7, 1, '#D3BCA4');
    s.outline('#6E6257');
  }

  export const Pixel = { FORMS, petSprite, roomSurface };
