/* 하루도트펫 — 픽셀아트 엔진
 * 고화질 2D 픽셀아트 방(attic-sunset) + 펫 10종 PNG를 캔버스에 얹고,
 * 시간대·기분 색감/날씨 오버레이와 소품 이펙트를 그립니다.
 * 그림 로딩 실패 시에는 같은 도트 코드로 그린 스프라이트로 대체합니다.
 */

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
  var FORMS = {
    egg:   { name: '알',          route: 'origin', stage: 0, xp: 0,   line: '아직 안에서 자고 있어요' },
    blob:  { name: '아기 몽글이', route: 'origin', stage: 1, xp: 10,  line: '몽글몽글, 기분이 좋아' },

    cat1:  { name: '아기냥',      route: 'cat', stage: 1, xp: 30,  line: '야옹, 반가워' },
    cat2:  { name: '치즈냥',      route: 'cat', stage: 2, xp: 80,  line: '치즈 냄새 나? 히히' },
    cat3:  { name: '별빛냥',      route: 'cat', stage: 3, xp: 160, line: '별빛을 모아 왔어' },
    cat4:  { name: '왕관냥',      route: 'cat', stage: 4, xp: 280, line: '오늘도 나의 하루를 다스린다' },

    dog1:  { name: '아기멍',      route: 'dog', stage: 1, xp: 30,  line: '멍! 같이 놀자' },
    dog2:  { name: '시바멍',      route: 'dog', stage: 2, xp: 80,  line: '산책 가자! 산책!' },
    dog3:  { name: '구름멍',      route: 'dog', stage: 3, xp: 160, line: '구름 위를 걷는 기분이야' },
    dog4:  { name: '왕관멍',      route: 'dog', stage: 4, xp: 280, line: '너의 하루를 지켜 줄게' }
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
  var ART = {
    room: 'art/attic-sunset.png',
    egg: 'art/pet-egg.png', blob: 'art/pet-baby.png',
    cat1: 'art/pet-cat1.png', cat2: 'art/pet-cat2.png', cat3: 'art/pet-cat3.png', cat4: 'art/pet-cat4.png',
    dog1: 'art/pet-dog1.png', dog2: 'art/pet-dog2.png', dog3: 'art/pet-dog3.png', dog4: 'art/pet-dog4.png'
  };
  var artCache = {};
  var artPromise = null;

  function loadArt() {
    if (artPromise) return artPromise;
    if (typeof Image == 'undefined') return Promise.resolve(artCache);
    artPromise = Promise.all(Object.keys(ART).map(function (id) {
      return new Promise(function (resolve) {
        var img = new Image();
        img.decoding = 'async';
        img.onload = function () { artCache[id] = img; resolve(); };
        img.onerror = function () { resolve(); };
        img.src = ART[id];
      });
    })).then(function () { return artCache; });
    return artPromise;
  }
  function artPath(id) { return ART[id] || ART.blob; }
  function artImage(id) { return artCache[id] || null; }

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

  function petSprite(form, opts) {
    opts = opts || {};
    var s = new Surf(40, 40);
    if (form === 'egg') return eggSprite(s, opts);
    if (form === 'blob') return blobSprite(s, opts);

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

  var DECOR = [
    { id: 'rug',    name: '러그',   xp: 20,  line: '방에 포근한 러그가 깔렸어요' },
    { id: 'plant',  name: '화분',   xp: 60,  line: '초록 화분이 인사해요' },
    { id: 'lamp',   name: '스탠드', xp: 120, line: '따뜻한 조명이 켜졌어요' },
    { id: 'shelf',  name: '책장',   xp: 200, line: '작은 책장이 생겼어요' },
    { id: 'frame',  name: '액자',   xp: 300, line: '우리 사진을 걸었어요' },
    { id: 'bunting',name: '가랜드', xp: 420, line: '방이 축제 분위기예요' }
  ];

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

  /* ------------------------------------------------------------------ *
   * 창밖 풍경
   * ------------------------------------------------------------------ */
  var SKIES = {
    sunny:  { top: '#8CCDEA', mid: '#BCE5F3', bottom: '#E3F4F9', sun: '#FFD978', cloud: '#FFFFFF', hill: '#A8CFA0', hill2: '#8CBE8C', ink: '#6E8F6B' },
    cloudy: { top: '#AFC5D4', mid: '#CBDDE7', bottom: '#E4EEF3', sun: '#F6E7BE', cloud: '#FAFCFE', hill: '#9DB8A0', hill2: '#87A38C', ink: '#758C7B' },
    night:  { top: '#27324E', mid: '#39466A', bottom: '#556389', sun: '#F5EBC2', cloud: '#5A6A92', hill: '#37445D', hill2: '#2E3A52', ink: '#232C40' },
    rain:   { top: '#7B90A4', mid: '#9DB2C2', bottom: '#C2D2DC', sun: '#D5E0E6', cloud: '#D3DFE7', hill: '#7E948A', hill2: '#6B827A', ink: '#5B6E66' },
    dawn:   { top: '#F3B99F', mid: '#FAD6B5', bottom: '#FDEEE0', sun: '#FFE0A0', cloud: '#FFF4E6', hill: '#B7BFA0', hill2: '#A0B098', ink: '#8C8C6E' },
    dusk:   { top: '#7E6DA3', mid: '#C08BAF', bottom: '#F3B79A', sun: '#FFD59A', cloud: '#F7D7C6', hill: '#7A6E8E', hill2: '#6A5F7C', ink: '#4E4459' }
  };

  function sceneForMood(mood, hour) {
    if (mood === 'happy') return 'sunny';
    if (mood === 'soso') return 'cloudy';
    if (mood === 'tired') return 'night';
    if (mood === 'angry') return 'rain';
    if (hour >= 5 && hour < 8) return 'dawn';
    if (hour >= 8 && hour < 16) return 'sunny';
    if (hour >= 16 && hour < 19) return 'dusk';
    return 'night';
  }

  function drawOutside(ctx, t, scene, S, period) {
    var g = WIN.glass;
    var X = g.x * S, Y = g.y * S, W = g.w * S, H = g.h * S;
    var sky = SKIES[scene] || SKIES.sunny;
    if (period && period !== scene) {
      sky = Object.fromEntries(Object.entries(sky).map(([key, color]) =>
        [key, mix(color, SKIES[period][key], 0.36)]));
    }
    ctx.save();
    ctx.beginPath(); ctx.rect(X, Y, W, H); ctx.clip();

    var grad = ctx.createLinearGradient(0, Y, 0, Y + H);
    grad.addColorStop(0, sky.top); grad.addColorStop(0.6, sky.mid); grad.addColorStop(1, sky.bottom);
    ctx.fillStyle = grad; ctx.fillRect(X, Y, W, H);

    var night = scene === 'night';
    var sunX = X + W * 0.7, sunY = Y + H * 0.26;
    if (scene === 'dusk' || scene === 'dawn') sunY = Y + H * 0.54;

    if (night) {
      for (var i = 0; i < 16; i++) {
        var sx = X + ((i * 67 + 9) % 97) / 97 * W;
        var sy = Y + ((i * 41 + 5) % 58) / 58 * H;
        if (sy > Y + H * 0.62) continue;
        var tw = 0.45 + 0.55 * Math.abs(Math.sin(t * 1.4 + i * 1.9));
        ctx.globalAlpha = tw; ctx.fillStyle = '#FFF7DD';
        ctx.fillRect(Math.round(sx / S) * S, Math.round(sy / S) * S, S, S);
      }
      ctx.globalAlpha = 1;
      /* 보름달 */
      ctx.fillStyle = sky.sun;
      ctx.beginPath(); ctx.arc(sunX, sunY, 4.4 * S, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = 'rgba(214,196,150,0.55)';
      ctx.fillRect(Math.round(sunX / S - 2) * S, Math.round(sunY / S - 1) * S, S * 2, S * 2);
      ctx.fillRect(Math.round(sunX / S) * S, Math.round(sunY / S + 2) * S, S, S);
      ctx.fillStyle = 'rgba(255,255,255,0.5)';
      ctx.fillRect(Math.round(sunX / S - 3) * S, Math.round(sunY / S - 3) * S, S, S);
    } else {
      ctx.globalAlpha = 0.16; ctx.fillStyle = sky.sun;
      ctx.beginPath(); ctx.arc(sunX, sunY, 8.5 * S, 0, Math.PI * 2); ctx.fill();
      ctx.globalAlpha = 1;
      ctx.beginPath(); ctx.arc(sunX, sunY, 3.8 * S, 0, Math.PI * 2); ctx.fill();
    }

    var speed = (scene === 'rain' || scene === 'cloudy') ? 1.2 : 2.4;
    for (var c = 0; c < 3; c++) {
      var cw = (10 + c * 3) * S;
      var cxp = X - cw + ((t * speed + c * 40) % (W + cw * 1.6));
      var cyp = Y + H * (0.16 + c * 0.13);
      var puffs = [[0, 0.5], [0.28, 0.05], [0.58, 0.22], [0.78, 0.6]];
      ctx.fillStyle = sky.cloud;
      ctx.globalAlpha = c === 0 ? 0.95 : 0.7;
      for (var p = 0; p < puffs.length; p++) {
        ctx.fillRect(Math.round(cxp + cw * puffs[p][0]), Math.round(cyp + cw * puffs[p][1] * 0.3), Math.round(cw * 0.36), Math.round(S * 1.6));
      }
      ctx.fillRect(Math.round(cxp), Math.round(cyp + S * 1.2), Math.round(cw * 0.92), Math.round(S * 1.2));
      ctx.globalAlpha = 1;
    }

    ctx.fillStyle = sky.hill2;
    ctx.fillRect(X, Y + H * 0.76, W, H * 0.24);
    /* 언덕 두 개 */
    ctx.fillStyle = sky.hill;
    ctx.beginPath();
    ctx.arc(X + W * 0.24, Y + H * 0.82, W * 0.30, Math.PI, 0);
    ctx.fill();
    ctx.beginPath();
    ctx.arc(X + W * 0.72, Y + H * 0.84, W * 0.26, Math.PI, 0);
    ctx.fill();
    /* 작은 집 */
    function house(hx, hy, hw, hh) {
      ctx.fillStyle = night ? '#F6DC93' : '#FBF0DC';
      ctx.fillRect(hx, hy, hw, hh);
      ctx.fillStyle = sky.ink;
      ctx.beginPath();
      ctx.moveTo(hx - S, hy);
      ctx.lineTo(hx + hw / 2, hy - hh * 0.9);
      ctx.lineTo(hx + hw + S, hy);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = night ? '#F8C96B' : '#D9A46B';
      ctx.fillRect(hx + hw * 0.42, hy + hh * 0.35, hw * 0.26, hh * 0.34);
    }
    house(X + W * 0.10, Y + H * 0.80, W * 0.11, H * 0.10);
    house(X + W * 0.55, Y + H * 0.83, W * 0.09, H * 0.08);
    /* 나무 */
    ctx.fillStyle = night ? '#2A3852' : '#7FA97E';
    ctx.fillRect(X + W * 0.40, Y + H * 0.79, S * 1.6, H * 0.10);
    ctx.beginPath();
    ctx.arc(X + W * 0.40 + S * 0.8, Y + H * 0.77, W * 0.055, 0, Math.PI * 2);
    ctx.fill();

    if (scene === 'rain') {
      ctx.strokeStyle = 'rgba(232,245,255,0.8)';
      ctx.lineWidth = Math.max(1, S * 0.5);
      for (var r = 0; r < 18; r++) {
        var rx = X + ((r * 53 + t * 34) % W);
        var ry = Y + ((r * 31 + t * 110) % H);
        ctx.beginPath(); ctx.moveTo(rx, ry); ctx.lineTo(rx - S * 1.2, ry + 3 * S); ctx.stroke();
      }
    }
    if (scene === 'sunny' || scene === 'dawn') {
      var bx = X + ((t * 5) % (W + 24)) - 12;
      var by = Y + H * 0.3 + Math.sin(t * 2) * S;
      ctx.fillStyle = '#6B7A86';
      ctx.fillRect(Math.round(bx), Math.round(by), S, S);
      ctx.fillRect(Math.round(bx + S), Math.round(by - S), S, S);
      ctx.fillRect(Math.round(bx + 2 * S), Math.round(by), S, S);
    }
    ctx.restore();

    /* 창살 */
    ctx.fillStyle = R.wood;
    ctx.fillRect(Math.round(g.x + g.w / 2) * S, Y, S, H);
    ctx.fillRect(X, Math.round(g.y + g.h / 2) * S, W, S);
    ctx.fillStyle = 'rgba(255,255,255,0.22)';
    ctx.fillRect(Math.round(g.x + g.w / 2) * S, Y, S, S);
  }

  /* ------------------------------------------------------------------ *
   * 씬 렌더러 (고화질 아트 + 시간대/날씨 오버레이)
   * ------------------------------------------------------------------ */
  var STARS = [
    [0.10, 0.14], [0.24, 0.07], [0.38, 0.20], [0.55, 0.10], [0.70, 0.24], [0.86, 0.12],
    [0.16, 0.36], [0.31, 0.46], [0.48, 0.33], [0.63, 0.43], [0.80, 0.52], [0.92, 0.30],
    [0.22, 0.58], [0.42, 0.60], [0.58, 0.55], [0.74, 0.64], [0.88, 0.50]
  ];
  const roomWidth = 96;
  const roomHeight = 72;
  // Bounds sit just within the six panes, leaving the mullions and sill exposed.
  const glassColumns = [[29.4, 40.8], [42.3, 53.7], [55.1, 66.6]];
  const glassRows = [[13.1, 22.9], [24.2, 33.5]];
  const WINBOX = { x: 29.4, y: 13.1, w: 37.2, h: 20.4 };
  var TINT = {
    sunny: { color: '#FFF3D8', alpha: 0.05, warm: 0.12 },
    dawn: { color: '#FFD3B4', alpha: 0.10, warm: 0.16 },
    dusk: { color: '#FFB07A', alpha: 0.13, warm: 0.18 },
    cloudy: { color: '#A9C0CF', alpha: 0.12, warm: 0 },
    rain: { color: '#73899F', alpha: 0.25, warm: 0 },
    night: { color: '#28325C', alpha: 0.46, warm: 0 }
  };

  function drawWeather(ctx, scene, period, t, S) {
    var W = roomWidth * S, H = roomHeight * S;
    var ts = t / 1000;
    var look = TINT[scene] || TINT.sunny;
    var mixp = TINT[period];
    var alpha = look.alpha;
    var color = look.color;
    if (mixp && period !== scene) {
      alpha = (alpha + mixp.alpha * 0.45) / 1.45;
      color = mix(look.color, mixp.color, 0.4);
    }
    if (alpha > 0) {
      ctx.save();
      ctx.globalCompositeOperation = 'multiply';
      ctx.globalAlpha = alpha;
      ctx.fillStyle = color;
      ctx.fillRect(0, 0, W, H);
      ctx.restore();
    }
    if (look.warm > 0) {
      ctx.save();
      ctx.globalCompositeOperation = 'screen';
      var g = ctx.createLinearGradient(0, 0, 0, H);
      g.addColorStop(0, 'rgba(255,' + (scene === 'dusk' ? '168' : '226') + ',' + (scene === 'dusk' ? '108' : '186') + ',' + look.warm + ')');
      g.addColorStop(0.65, 'rgba(255,224,178,' + (look.warm * 0.35) + ')');
      g.addColorStop(1, 'rgba(255,220,170,0)');
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, W, H);
      ctx.restore();
    }

    ctx.save();
    ctx.beginPath();
    for (const [left, right] of glassColumns) {
      for (const [top, bottom] of glassRows) {
        ctx.rect(left * S, top * S, (right - left) * S, (bottom - top) * S);
      }
    }
    ctx.clip();
    if (scene === 'rain' || scene === 'night' || scene === 'cloudy') {
      ctx.fillStyle = scene === 'night' ? 'rgba(30,42,78,.62)' :
        scene === 'rain' ? 'rgba(72,100,122,.48)' : 'rgba(191,200,196,.38)';
      ctx.fillRect(0, 0, W, H);
    }
    var wx = WINBOX.x * S, wy = WINBOX.y * S, ww = WINBOX.w * S, wh = WINBOX.h * S;
    if (scene === 'night') {
      ctx.save();
      ctx.beginPath(); ctx.rect(wx, wy, ww, wh); ctx.clip();
      for (var i = 0; i < STARS.length; i++) {
        var tw = 0.35 + 0.65 * Math.abs(Math.sin(ts * 1.3 + i * 1.7));
        ctx.globalAlpha = tw;
        ctx.fillStyle = i % 5 === 0 ? '#FFF3C4' : '#FFFFFF';
        var sx = Math.round((wx + STARS[i][0] * ww) / S) * S;
        var sy = Math.round((wy + STARS[i][1] * wh) / S) * S;
        ctx.fillRect(sx, sy, S, S);
        if (i % 6 === 0) {
          ctx.globalAlpha = tw * 0.8;
          ctx.fillRect(sx - S, sy, 3 * S, S);
          ctx.fillRect(sx, sy - S, S, 3 * S);
        }
      }
      ctx.globalAlpha = 1;
      /* 달 */
      var mx = wx + ww * 0.76, my = wy + wh * 0.2;
      ctx.fillStyle = 'rgba(255,246,214,0.20)';
      ctx.beginPath(); ctx.arc(mx, my, 7.2 * S, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#FFF6D6';
      ctx.beginPath(); ctx.arc(mx, my, 4.1 * S, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = 'rgba(232,220,184,0.85)';
      ctx.beginPath(); ctx.arc(mx - 1.1 * S, my - 0.8 * S, 0.9 * S, 0, Math.PI * 2); ctx.fill();
      ctx.beginPath(); ctx.arc(mx + 1.3 * S, my + 1.2 * S, 0.6 * S, 0, Math.PI * 2); ctx.fill();
      ctx.restore();
    }

    if (scene === 'rain') {
      ctx.save();
      ctx.beginPath(); ctx.rect(wx, wy, ww, wh); ctx.clip();
      ctx.strokeStyle = 'rgba(228,242,252,0.9)';
      ctx.lineWidth = Math.max(1, S * 0.55);
      for (var r = 0; r < 32; r++) {
        var rx = wx + ((r * 37 + ts * 22) % ww);
        var ry = wy + ((r * 61 + ts * 170) % wh);
        ctx.globalAlpha = 0.22 + 0.28 * ((r * 7) % 3) / 2;
        ctx.beginPath();
        ctx.moveTo(rx, ry);
        ctx.lineTo(rx - 1.3 * S, ry + (2.4 + (r % 3) * 0.7) * S);
        ctx.stroke();
      }
      ctx.globalAlpha = 1;
      /* 유리 물방울 */
      ctx.fillStyle = 'rgba(240,248,255,0.5)';
      for (var d = 0; d < 9; d++) {
        var dx = wx + ((d * 53 + 17) % (ww - 4 * S));
        var dy = wy + ((d * 31 + 9) % (wh - 6 * S));
        ctx.fillRect(Math.round(dx / S) * S, Math.round(dy / S) * S, S, S * 2);
      }
      ctx.restore();
      /* 창가 번짐 */
      ctx.save();
      ctx.globalCompositeOperation = 'screen';
      ctx.globalAlpha = 0.10;
      ctx.fillStyle = '#DCEBF5';
      ctx.fillRect(wx, wy, ww, wh);
      ctx.restore();
    }

    if (scene === 'sunny' || scene === 'dawn' || scene === 'dusk') {
      /* 햇살 먼지 */
      for (var m = 0; m < 7; m++) {
        var a = ts * 0.16 + m * 1.7;
        var px = 50 + Math.sin(a * 3.1 + m) * 26;
        var py = 12 + Math.cos(a * 2.3 + m * 1.3) * 9 + m * 1.4;
        ctx.globalAlpha = 0.10 + 0.10 * Math.abs(Math.sin(a * 4 + m));
        ctx.fillStyle = '#FFF6DE';
        ctx.fillRect(Math.round(px / S) * S, Math.round(py / S) * S, S, S);
      }
      ctx.globalAlpha = 1;
    }
    ctx.restore();
  }

  /* 해금 소품: 방 안 이펙트/배지 */
  function drawDecorFx(ctx, unlocked, t, S) {
    var has = function (id) { return unlocked.indexOf(id) >= 0; };
    if (has('rug')) {
      var rg = ctx.createRadialGradient(48 * S, 61 * S, 2, 48 * S, 61 * S, 20 * S);
      rg.addColorStop(0, 'rgba(255,240,214,0.20)');
      rg.addColorStop(1, 'rgba(255,240,214,0)');
      ctx.fillStyle = rg;
      ctx.fillRect(28 * S, 51 * S, 40 * S, 20 * S);
    }
    if (has('plant')) {
      for (var i = 0; i < 3; i++) {
        var a = t * 0.0009 + i * 2.1;
        ctx.globalAlpha = 0.35 + 0.3 * Math.abs(Math.sin(a));
        ctx.fillStyle = i % 2 ? '#BFE3A8' : '#8FC97C';
        var lx = 8 + Math.sin(a) * 2.4, ly = 27 + Math.cos(a * 1.4) * 2.2 + i * 1.2;
        ctx.fillRect(Math.round(lx) * S, Math.round(ly) * S, S, S * 2);
      }
      ctx.globalAlpha = 1;
    }
    if (has('lamp')) {
      var lg = ctx.createRadialGradient(11 * S, 31 * S, 1, 11 * S, 31 * S, 26 * S);
      lg.addColorStop(0, 'rgba(255,214,140,0.34)');
      lg.addColorStop(0.5, 'rgba(255,206,130,0.14)');
      lg.addColorStop(1, 'rgba(255,206,130,0)');
      ctx.fillStyle = lg;
      ctx.fillRect(0, 8 * S, 36 * S, 48 * S);
    }
    if (has('shelf')) {
      var sg = ctx.createRadialGradient(14 * S, 41 * S, 1, 14 * S, 41 * S, 12 * S);
      sg.addColorStop(0, 'rgba(255,226,160,0.16)');
      sg.addColorStop(1, 'rgba(255,226,160,0)');
      ctx.fillStyle = sg;
      ctx.fillRect(2 * S, 28 * S, 28 * S, 26 * S);
    }
    if (has('frame')) {
      var fa = t * 0.0022;
      ctx.globalAlpha = 0.5 + 0.5 * Math.abs(Math.sin(fa));
      ctx.fillStyle = '#FFE9AE';
      var fx = Math.round(17 + Math.sin(fa) * 0.6), fy = Math.round(25 + Math.cos(fa) * 0.6);
      ctx.fillRect(fx * S, fy * S, S, S * 3);
      ctx.fillRect((fx - 1) * S, (fy + 1) * S, 3 * S, S);
      ctx.globalAlpha = 1;
    }
    if (has('bunting')) {
      var colors = ['#EFA0A0', '#F3C86A', '#8FCFC2', '#B9A6DE', '#F3A98C', '#9FD3A8'];
      ctx.strokeStyle = 'rgba(120,96,72,0.55)';
      ctx.lineWidth = Math.max(1, S * 0.5);
      ctx.beginPath();
      for (var x = 6; x <= 90; x += 1) {
        var y = 2.4 + Math.sin((x - 6) / 84 * Math.PI) * 1.5;
        x === 6 ? ctx.moveTo(x * S, y * S) : ctx.lineTo(x * S, y * S);
      }
      ctx.stroke();
      for (var k = 0; k < 9; k++) {
        var bx = 9 + k * 9.4;
        var by = 3.2 + Math.sin((bx - 6) / 84 * Math.PI) * 1.5;
        var sway = Math.sin(t * 0.0016 + k) * 0.5;
        ctx.fillStyle = colors[k % colors.length];
        ctx.beginPath();
        ctx.moveTo((bx - 1.7) * S, by * S);
        ctx.lineTo((bx + 1.7) * S, by * S);
        ctx.lineTo((bx + sway) * S, (by + 3.1) * S);
        ctx.closePath(); ctx.fill();
      }
    }
  }

  function Scene(canvas, opts) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d');
    this.scale = (opts && opts.scale) || 4;
    this.W = roomWidth; this.H = roomHeight;
    this.setScale(this.scale);
    this.cache = null; this.cacheKey = '';
    this.spriteCache = {};
    this.glow = null;
  }
  Scene.prototype.setScale = function (scale) {
    this.scale = scale;
    this.canvas.width = this.W * scale;
    this.canvas.height = this.H * scale;
    this.ctx.imageSmoothingEnabled = false;
    this.cache = null; this.cacheKey = ''; this.glow = null;
  };
  Scene.prototype.sprite = function (form, opts) {
    var key = form + '|' + [opts.eyes || 'open', opts.tail || 0, opts.bob || 0, opts.pat ? 1 : 0,
      opts.twinkle ? 1 : 0, opts.crack ? 1 : 0, opts.tilt ? 1 : 0, opts.tongue ? 1 : 0, opts.ear || 0, opts.walk || 0].join(',');
    if (!this.spriteCache[key]) this.spriteCache[key] = petSprite(form, opts);
    return this.spriteCache[key];
  };
  Scene.prototype.room = function (unlocked) {
    var key = unlocked.join('+') + '@' + this.scale;
    if (this.cacheKey !== key) {
      this.cache = roomSurface(unlocked);
      this.cacheKey = key;
      this.roomCanvas = document.createElement('canvas');
      this.roomCanvas.width = this.W * this.scale;
      this.roomCanvas.height = 64 * this.scale;
      var rc = this.roomCanvas.getContext('2d');
      rc.imageSmoothingEnabled = false;
      this.cache.paint(rc, 0, 0, this.scale);
    }
    return this.roomCanvas;
  };
  Scene.prototype.draw = function (state, t) {
    var ctx = this.ctx, S = this.scale;
    var W = this.W * S, H = this.H * S;
    var bg = artImage('room');
    ctx.clearRect(0, 0, W, H);

    if (bg) {
      ctx.save();
      ctx.imageSmoothingEnabled = true;
      ctx.imageSmoothingQuality = 'high';
      ctx.drawImage(bg, 0, 0, W, H);
      ctx.restore();
      ctx.imageSmoothingEnabled = false;
    } else {
      ctx.drawImage(this.room(state.unlocked || []), 0, 0, W, H);
    }

    drawWeather(ctx, state.scene || 'sunny', state.period || state.scene, t, S);
    drawDecorFx(ctx, state.unlocked || [], t, S);

    var pet = state.pet || {};
    var groundY = 61;
    var px = pet.x == null ? 48 : pet.x;
    var jump = pet.jump || 0;

    ctx.fillStyle = 'rgba(120,86,52,0.18)';
    var sw = Math.max(7, 10.5 - jump * 1.6);
    ctx.beginPath();
    ctx.ellipse(px * S, (groundY + 0.4) * S, sw * S, 1.9 * S, 0, 0, Math.PI * 2);
    ctx.fill();

    const sprite = this.sprite(pet.form || 'egg', pet);
    const pixelSize = S * 0.83;
    const hover = pet.form === 'dog3' ? Math.sin(t / 560) * 0.8 : 0;
    const offset = (pet.bob ? 0.48 : 0) + jump + hover;
    sprite.paint(ctx, Math.round(px * S - 20 * pixelSize),
      Math.round((groundY - offset) * S - 37 * pixelSize), pixelSize);
    if (pet.sparkle) {
      for (var i = 0; i < 5; i++) {
        var a = t / 520 + i * 1.9;
        var sx = px + Math.sin(a) * 14;
        var sy = groundY - 19 + Math.cos(a * 1.3) * 9;
        ctx.globalAlpha = 0.2 + 0.5 * Math.abs(Math.sin(a * 2));
        ctx.fillStyle = i % 2 ? '#FFF0B8' : '#FFFFFF';
        ctx.fillRect(Math.round(sx) * S, Math.round(sy) * S, S, S);
        ctx.fillRect(Math.round(sx) * S, Math.round(sy - 1) * S, S, S * 2);
        ctx.fillRect(Math.round(sx - 1) * S, Math.round(sy) * S, S * 2, S);
      }
      ctx.globalAlpha = 1;
    }
  };

  export const Pixel = {
    Surf: Surf, FORMS: FORMS, SKIN: SKIN, DECOR: DECOR, WIN: WIN,
    petSprite: petSprite, roomSurface: roomSurface, Scene: Scene,
    sceneForMood: sceneForMood, loadArt: loadArt, artPath: artPath, artImage: artImage, ART: ART,
    color: { mix: mix, lighten: lighten, darken: darken },
    R: R
  };
