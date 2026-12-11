#!/usr/bin/env python3
"""하루몽글 펫 스프라이트 생성기.

64x64 논리 픽셀(방과 같은 6px 격자를 6배 확대한 384x384)로 모든 펫을 그린다.
- idle 포즈: public/art/diary/<form>.png
- rest 포즈: public/art/diary/<form>-rest.png (쉬기 애니메이션·당일 휴식 상태)

실행: python3 tools/pet-art.py [--out public/art/diary] [--sheet .tmp/pets-new.png]
"""
import math
import sys
from pathlib import Path

from PIL import Image

W = H = 64
SCALE = 6
GROUND = 58          # 발바닥이 닿는 마지막 줄

# 팔레트 — 방(호박빛 노을 다락방)과 같은 따뜻한 크림/청록 계열
INK = '#4a3228'
INK_SOFT = '#6d4a38'
CREAM = '#fbeed6'
CREAM_SH = '#eed9b7'
CREAM_LT = '#fffaf0'
PINK = '#f0b2a6'
PINK_DK = '#d98f86'
TEAL = '#6d9c88'
TEAL_DK = '#4f7a68'
TEAL_LT = '#a8c7b4'
GOLD = '#f2c65c'
GOLD_DK = '#c99a34'
ORANGE = '#f0b978'
ORANGE_SH = '#d99a5c'
BROWN = '#c08a5f'
BROWN_SH = '#a06f4a'
GREY = '#e7e0d2'
GREY_SH = '#cfc5b3'
WHITE = '#fffdf6'
MINT = '#bfdcc7'
MINT_SH = '#93bfa6'
MINT_DK = '#6a9c83'
DARK_EYE = '#3b2a23'


def _ell(cx, cy, rx, ry):
    """정수 픽셀 채움 판정용 좌표 집합 (픽셀 중심 기준)."""
    out = set()
    for y in range(int(cy - ry) - 1, int(cy + ry) + 2):
        for x in range(int(cx - rx) - 1, int(cx + rx) + 2):
            dx = (x + 0.5 - cx) / rx
            dy = (y + 0.5 - cy) / ry
            if dx * dx + dy * dy <= 1.0:
                out.add((x, y))
    return out


class Sprite:
    def __init__(self):
        self.px = [[None] * W for _ in range(H)]

    # --- 기본 조작 -------------------------------------------------
    def set(self, x, y, c):
        if 0 <= x < W and 0 <= y < H and c:
            self.px[y][x] = c

    def get(self, x, y):
        if 0 <= x < W and 0 <= y < H:
            return self.px[y][x]
        return None

    def rect(self, x, y, w, h, c):
        for j in range(y, y + h):
            for i in range(x, x + w):
                self.set(i, j, c)

    def ell(self, cx, cy, rx, ry, c):
        for x, y in _ell(cx, cy, rx, ry):
            self.set(x, y, c)

    def rrect(self, x, y, w, h, r, c):
        """모서리만 둥근 사각형."""
        r = min(r, w / 2, h / 2)
        for j in range(y, y + h):
            for i in range(x, x + w):
                cx = min(max(i + 0.5, x + r), x + w - r)
                cy = min(max(j + 0.5, y + r), y + h - r)
                dx, dy = i + 0.5 - cx, j + 0.5 - cy
                if dx * dx + dy * dy <= r * r:
                    self.set(i, j, c)

    def poly(self, pts, c):
        ys = [p[1] for p in pts]
        for y in range(int(min(ys)), int(max(ys)) + 1):
            xs = []
            for (x1, y1), (x2, y2) in zip(pts, pts[1:] + pts[:1]):
                if y1 == y2:
                    continue
                if min(y1, y2) <= y + 0.5 < max(y1, y2):
                    xs.append(x1 + (y + 0.5 - y1) * (x2 - x1) / (y2 - y1))
            xs.sort()
            for a, b in zip(xs[::2], xs[1::2]):
                for x in range(int(math.floor(a + 0.5)), int(math.floor(b - 0.5)) + 1):
                    self.set(x, y, c)

    def shaded_ell(self, cx, cy, rx, ry, base, shade=None, light=None, depth=1.6):
        """아래·오른쪽 가장자리에 그늘, 위·왼쪽 가장자리에 빛을 준 원."""
        body = _ell(cx, cy, rx, ry)
        inner = _ell(cx - depth, cy - depth * 0.9, rx, ry)
        lit = _ell(cx + depth * 0.7, cy + depth, rx, ry)
        for x, y in body:
            c = base
            if shade and (x, y) not in inner:
                c = shade
            if light and (x, y) not in lit:
                c = light
            self.set(x, y, c)

    def outline(self, color=INK):
        add = []
        for y in range(H):
            for x in range(W):
                if self.px[y][x]:
                    continue
                for dx, dy in ((1, 0), (-1, 0), (0, 1), (0, -1)):
                    if self.get(x + dx, y + dy):
                        add.append((x, y))
                        break
        for x, y in add:
            self.set(x, y, color)

    def to_image(self):
        img = Image.new('RGBA', (W, H), (0, 0, 0, 0))
        buf = img.load()
        for y in range(H):
            for x in range(W):
                c = self.px[y][x]
                if not c:
                    continue
                if c.startswith('#') and len(c) == 7:
                    buf[x, y] = (int(c[1:3], 16), int(c[3:5], 16), int(c[5:7], 16), 255)
                else:
                    buf[x, y] = c
        return img.resize((W * SCALE, H * SCALE), Image.NEAREST)


# ---------------------------------------------------------------------------
# 얼굴 · 공통 파츠
# ---------------------------------------------------------------------------
def eye(s, x, y, color=DARK_EYE, size=(3, 4), closed=False, sparkle=True):
    w, h = size
    if closed:
        for i in range(w + 1):
            s.set(x + i - 1, y + h // 2 + 1, color)
        s.set(x - 1, y + h // 2, color)
        s.set(x + w, y + h // 2, color)
        return
    s.rect(x, y, w, h, color)
    if sparkle:
        s.set(x + w - 1, y + 1, WHITE)
        s.set(x + w - 1, y + 2, CREAM_LT)
        s.set(x, y + h - 1, '#5b4238')


def blush(s, x, y, w=3, c=PINK):
    s.rect(x, y, w, 2, c)
    s.set(x + 1, y + 1, PINK_DK)


def chin_shadow(s, cx, cy, r, shade):
    """머리 아래 몸통에 지는 1~2px 그늘 — 머리와 몸을 구분해 준다."""
    for x in range(int(cx - r), int(cx + r) + 1):
        bottom = None
        for y in range(int(cy), int(cy + r * 1.2) + 1):
            if s.get(x, y):
                bottom = y
        if bottom is not None:
            for dy in (1, 2):
                if s.get(x, bottom + dy):
                    s.set(x, bottom + dy, shade)
                else:
                    break


def toe_lines(s, cy, xs, c):
    for x in xs:
        s.set(x, cy, c)


def mouth(s, cx, y, c=INK_SOFT, wide=False):
    if wide:
        s.rect(cx - 2, y, 5, 1, c)
        s.set(cx - 1, y + 1, c)
        s.set(cx + 1, y + 1, c)
    else:
        s.set(cx - 1, y, c)
        s.set(cx, y + 1, c)
        s.set(cx + 1, y, c)


def sparkle(s, x, y, c=GOLD, big=False):
    s.set(x, y, c)
    s.set(x - 1, y, c)
    s.set(x + 1, y, c)
    s.set(x, y - 1, c)
    s.set(x, y + 1, c)
    if big:
        for dx, dy in ((-2, 0), (2, 0), (0, -2), (0, 2)):
            s.set(x + dx, y + dy, GOLD_DK)


def scarf(s, cy, y_from, y_to, x0, x1, knot=True):
    """목 아래 두른 청록 스카프 + 앞쪽 매듭."""
    s.rect(x0, y_from, x1 - x0, y_to - y_from, TEAL)
    for x in range(x0, x1, 3):
        s.set(x, y_from, TEAL_LT)
    if knot:
        s.rect(cy, y_to - 1, 3, 3, TEAL_DK)
        s.set(cy + 1, y_to, TEAL_LT)


def crown(s, cx, y, w=13):
    base = y + 4
    s.rect(cx - w // 2, base, w, 3, GOLD)
    s.rect(cx - w // 2, base, w, 1, '#ffe39a')
    for i in range(3):
        x = cx - w // 2 + 1 + i * ((w - 2) // 2)
        s.poly([(x, base), (x + 2, y), (x + 4, base)], GOLD)
        s.set(x + 2, y, '#ffe39a')
    s.set(cx, base + 1, PINK)
    s.set(cx - 3, base + 1, TEAL_LT)
    s.set(cx + 3, base + 1, TEAL_LT)


def cape(s, neck_y, width, color=TEAL, edge=TEAL_DK):
    for i in range(6):
        w = width - i
        s.rect(32 - w // 2, neck_y + i, w, 1, color)
    s.rect(32 - width // 2, neck_y + 5, width, 1, edge)


# ---------------------------------------------------------------------------
# 종족별 그리기 — 모두 "동글동글 아기 체형"을 공유한다
# ---------------------------------------------------------------------------
def base_body(s, stage, fur, shade, light=None, body_w=None, lean=0):
    """몸통 · 앞발. 머리보다 살짝 작은 둥근 몸."""
    bw = body_w or (7.6 + stage * 0.65)
    body_cy = GROUND - 7.0
    s.shaded_ell(32 + lean, body_cy, bw, 7.0, fur, shade, light, depth=1.5)
    # 앞발
    for side in (-1, 1):
        fx = 32 + lean + side * 4.0
        s.ell(fx, GROUND - 1.6, 3.2, 2.0, light or fur)
        s.set(int(fx), GROUND - 1, shade)
    s.rect(31 + lean, GROUND - 8, 2, 6, shade if not light else fur)


def head_base(s, stage, fur, shade, light, cx=32, cy=None, r=None):
    r = r or (9.4 + stage * 0.75)
    cy = cy if cy is not None else 34.5 - stage * 0.4
    s.shaded_ell(cx, cy, r, r * 0.93, fur, shade, light, depth=1.8)
    return cx, cy, r


def draw_rabbit(s, stage, pose='idle'):
    fur, shade, light = CREAM, CREAM_SH, CREAM_LT
    if pose == 'rest':
        return draw_rabbit_rest(s, stage, fur, shade, light)
    head_cy = 33 - stage * 0.3
    head_r = 9.6 + stage * 0.55
    # --- 귀 (머리 뒤) ---
    ear_h = 10 + stage
    for side in (-1, 1):
        bx = 32 + side * (5.2 + stage * 0.25)
        tx = 32 + side * (7.4 + stage * 0.3)
        s.poly([(bx - 2.6, head_cy - head_r + 3), (tx - 2.6, head_cy - head_r - ear_h),
                (tx + 2.6, head_cy - head_r - ear_h), (bx + 2.6, head_cy - head_r + 3)], fur)
        s.poly([(bx - 1.0, head_cy - head_r + 2), (tx - 1.0, head_cy - head_r - ear_h + 2),
                (tx + 1.2, head_cy - head_r - ear_h + 2), (bx + 1.2, head_cy - head_r + 2)], PINK)
    # --- 몸 ---
    base_body(s, stage, fur, shade, light)
    # --- 꼬리 ---
    s.shaded_ell(32 + 10, GROUND - 8, 3.4, 3.0, light, '#efdcc0', WHITE, depth=1.0)
    # --- 머리 ---
    cx, cy, r = head_base(s, stage, fur, shade, light, cy=head_cy, r=head_r)
    ey = int(cy) - 2
    eye(s, int(cx) - 7, ey, size=(3, 4) if stage < 2 else (4, 5))
    eye(s, int(cx) + 4, ey, size=(3, 4) if stage < 2 else (4, 5))
    blush(s, int(cx) - 10, int(cy) + 2, 3)
    blush(s, int(cx) + 8, int(cy) + 2, 3)
    s.set(int(cx) - 1, int(cy) + 3, PINK_DK)
    s.set(int(cx), int(cy) + 3, PINK_DK)
    mouth(s, int(cx), int(cy) + 4)
    if stage >= 2:
        scarf(s, int(cx) - 1, int(cy) + int(r) - 2, int(cy) + int(r) + 1, int(cx) - 8, int(cx) + 9)
    if stage >= 3:
        sparkle(s, int(cx) + 14, GROUND - 24, GOLD, big=True)
    if stage >= 4:
        crown(s, int(cx), int(cy) - int(r) - 7)
        cape(s, int(cy) + int(r), 20)
        sparkle(s, int(cx) - 15, GROUND - 20, GOLD)


def draw_rabbit_rest(s, stage, fur, shade, light):
    # 옆으로 누워 눈을 감고 쉬는 모습 — 귀는 등 뒤로 눕는다
    s.shaded_ell(31, GROUND - 5.5, 12.5 + stage, 5.3, fur, shade, light, depth=1.4)
    # 누운 귀
    s.rrect(40, GROUND - 12, 9, 4, 2, fur)
    s.rect(42, GROUND - 11, 5, 2, PINK)
    # 얼굴
    s.shaded_ell(24, GROUND - 8.5, 8.4 + stage * 0.4, 7.0, fur, shade, light, depth=1.4)
    for x in (21, 27):
        for i in range(3):
            s.set(x + i, GROUND - 10, INK)
        s.set(x - 1, GROUND - 11, INK)
        s.set(x + 3, GROUND - 11, INK)
    blush(s, 17, GROUND - 7, 3)
    blush(s, 27, GROUND - 7, 3)
    mouth(s, 24, GROUND - 5, wide=True)
    # 앞발 모음
    s.ell(34, GROUND - 1.4, 4.2, 1.8, light)
    s.rect(32, GROUND - 2, 1, 1, shade)
    if stage >= 2:
        scarf(s, 28, GROUND - 6, GROUND - 3, 24, 36)
    if stage >= 4:
        crown(s, 24, GROUND - 22)
        cape(s, GROUND - 8, 22)
    if stage >= 3:
        sparkle(s, 12, GROUND - 18, GOLD)


def draw_cat(s, stage, pose='idle'):
    fur, shade, light = '#f7e4c4', '#e4c69c', '#fff8ea'
    if stage == 2:
        fur, shade, light = ORANGE, ORANGE_SH, '#ffe0b0'
    if stage == 3:
        fur, shade, light = '#f7e4c4', '#e0c39a', '#fffaf0'
    if pose == 'rest':
        s.shaded_ell(31, GROUND - 5.5, 13 + stage, 5.2, fur, shade, light, depth=1.4)
        s.shaded_ell(17, GROUND - 6.5, 7.4, 6.4, fur, shade, light, depth=1.2)
        # 눕힌 귀
        for dx in (13, 19):
            s.poly([(dx, GROUND - 13), (dx + 5, GROUND - 11), (dx + 1, GROUND - 8)], fur)
            s.poly([(dx + 1, GROUND - 12), (dx + 4, GROUND - 11), (dx + 1, GROUND - 9)], PINK)
        for x in (14, 20):
            for i in range(3):
                s.set(x + i, GROUND - 9, INK)
        blush(s, 11, GROUND - 6, 3)
        mouth(s, 17, GROUND - 5, wide=True)
        s.rect(24, GROUND - 3, 6, 1, shade)
        if stage >= 2:
            scarf(s, 24, GROUND - 5, GROUND - 3, 22, 32)
        if stage >= 4:
            crown(s, 17, GROUND - 22)
        if stage >= 3:
            sparkle(s, 8, GROUND - 17, GOLD)
        return
    # 꼬리
    tx = 32 + 11
    s.rrect(tx, GROUND - 12, 4, 10, 2, fur)
    s.set(tx + 2, GROUND - 12, light)
    base_body(s, stage, fur, shade, light)
    # 귀
    ear_h = 7 + stage
    for side in (-1, 1):
        ex = 32 + side * 8
        s.poly([(ex - 4, GROUND - 27), (ex + 0, GROUND - 27 - ear_h), (ex + 4, GROUND - 27)], fur)
        s.poly([(ex - 2, GROUND - 27), (ex, GROUND - 27 - ear_h + 3), (ex + 2, GROUND - 27)], PINK)
    cx, cy, r = head_base(s, stage, fur, shade, light)
    eye(s, int(cx) - 7, int(cy) - 2, size=(3, 4))
    eye(s, int(cx) + 4, int(cy) - 2, size=(3, 4))
    blush(s, int(cx) - 10, int(cy) + 2, 3)
    blush(s, int(cx) + 8, int(cy) + 2, 3)
    s.set(int(cx), int(cy) + 2, '#e79b9b')
    mouth(s, int(cx), int(cy) + 4)
    # 수염
    for dy in (0, 2):
        s.set(int(cx) - 12, int(cy) + 2 + dy, shade)
        s.set(int(cx) + 11, int(cy) + 2 + dy, shade)
    if stage >= 2:
        scarf(s, int(cx) - 1, GROUND - 12, GROUND - 9, int(cx) - 8, int(cx) + 9)
    if stage == 3:
        sparkle(s, int(cx) + 13, GROUND - 22, GOLD, big=True)
        sparkle(s, int(cx) - 13, GROUND - 18, '#ffe39a')
    if stage >= 4:
        crown(s, int(cx), int(cy) - int(r) - 6)
        cape(s, GROUND - 12, 20)


def draw_dog(s, stage, pose='idle'):
    fur, shade, light = '#f8e6c8', '#e2c79f', '#fffaf0'
    if stage == 2:
        fur, shade, light = '#e8a567', '#c97f3d', '#ffd7a4'
    if pose == 'rest':
        s.shaded_ell(31, GROUND - 5.5, 13 + stage, 5.2, fur, shade, light, depth=1.4)
        s.shaded_ell(17, GROUND - 6.5, 7.6, 6.4, fur, shade, light, depth=1.2)
        for dx in (12, 20):
            s.rrect(dx, GROUND - 13, 5, 6, 2, shade)
        for x in (14, 20):
            for i in range(3):
                s.set(x + i, GROUND - 9, INK)
        blush(s, 11, GROUND - 6, 3)
        s.set(17, GROUND - 6, INK)
        mouth(s, 17, GROUND - 5, wide=True)
        if stage >= 2:
            scarf(s, 24, GROUND - 5, GROUND - 3, 22, 32)
        if stage >= 4:
            crown(s, 17, GROUND - 22)
        return
    # 꼬리
    s.rrect(32 + 10, GROUND - 13, 4, 8, 2, fur)
    s.rect(32 + 11, GROUND - 12, 2, 1, light)
    base_body(s, stage, fur, shade, light)
    # 늘어진 귀
    for side in (-1, 1):
        ex = 32 + side * 9
        s.rrect(int(ex - 2.5), GROUND - 27, 5, 10 + stage, 2.4, shade)
        s.rect(int(ex - 1), GROUND - 25, 2, 4, fur)
    cx, cy, r = head_base(s, stage, fur, shade, light)
    eye(s, int(cx) - 7, int(cy) - 2, size=(3, 4))
    eye(s, int(cx) + 4, int(cy) - 2, size=(3, 4))
    blush(s, int(cx) - 10, int(cy) + 2, 3)
    blush(s, int(cx) + 8, int(cy) + 2, 3)
    # 주둥이
    s.ell(int(cx), int(cy) + 3, 4.2, 2.6, light)
    s.set(int(cx), int(cy) + 2, INK)
    mouth(s, int(cx), int(cy) + 4, wide=True)
    if stage >= 2:
        scarf(s, int(cx) - 1, GROUND - 12, GROUND - 9, int(cx) - 8, int(cx) + 9)
    if stage >= 4:
        crown(s, int(cx), int(cy) - int(r) - 6)
        cape(s, GROUND - 12, 20)
    if stage == 3:
        sparkle(s, int(cx) + 13, GROUND - 22, GOLD, big=True)


def draw_fox(s, stage, pose='idle'):
    fur, shade, light = '#f0a563', '#cf7f3f', '#ffd9a8'
    if pose == 'rest':
        s.shaded_ell(30, GROUND - 5.5, 13 + stage, 5.2, fur, shade, light, depth=1.4)
        s.ell(40, GROUND - 8, 5, 4, light)
        s.shaded_ell(17, GROUND - 6.5, 7.4, 6.4, fur, shade, light, depth=1.2)
        for dx in (13, 19):
            s.poly([(dx, GROUND - 14), (dx + 4, GROUND - 10), (dx + 1, GROUND - 8)], fur)
        s.ell(17, GROUND - 5, 3.4, 2.2, light)
        for x in (14, 20):
            for i in range(3):
                s.set(x + i, GROUND - 9, INK)
        blush(s, 11, GROUND - 6, 3)
        s.set(17, GROUND - 6, INK)
        if stage >= 4:
            crown(s, 17, GROUND - 22)
        if stage >= 2:
            scarf(s, 24, GROUND - 5, GROUND - 3, 22, 32)
        return
    # 꼬리 (흰 끝)
    s.rrect(32 + 10, GROUND - 14, 5, 11, 2.4, fur)
    s.shaded_ell(32 + 12.5, GROUND - 14, 3.0, 3.0, light, '#f3e2c6', WHITE)
    base_body(s, stage, fur, shade, light)
    # 뾰족 귀
    ear_h = 8 + stage
    for side in (-1, 1):
        ex = 32 + side * 8
        s.poly([(ex - 4, GROUND - 26), (ex, GROUND - 26 - ear_h), (ex + 4, GROUND - 26)], fur)
        s.poly([(ex - 2, GROUND - 26), (ex, GROUND - 26 - ear_h + 3), (ex + 2, GROUND - 26)], INK_SOFT)
    cx, cy, r = head_base(s, stage, fur, shade, light)
    # 흰 주둥이
    s.ell(int(cx), int(cy) + 3, 4.6, 2.8, light)
    eye(s, int(cx) - 7, int(cy) - 2, size=(3, 4))
    eye(s, int(cx) + 4, int(cy) - 2, size=(3, 4))
    blush(s, int(cx) - 11, int(cy) + 1, 3)
    blush(s, int(cx) + 9, int(cy) + 1, 3)
    s.set(int(cx), int(cy) + 2, INK)
    mouth(s, int(cx), int(cy) + 4, wide=True)
    if stage >= 2:
        scarf(s, int(cx) - 1, GROUND - 12, GROUND - 9, int(cx) - 8, int(cx) + 9)
    if stage >= 3:
        sparkle(s, int(cx) + 13, GROUND - 22, GOLD, big=True)
    if stage >= 4:
        crown(s, int(cx), int(cy) - int(r) - 6)
        cape(s, GROUND - 12, 20)


def draw_dragon(s, stage, pose='idle'):
    fur, shade, light = MINT, MINT_SH, '#dff0e2'
    if pose == 'rest':
        s.shaded_ell(31, GROUND - 5.5, 13 + stage, 5.2, fur, shade, light, depth=1.4)
        # 접힌 날개
        s.poly([(34, GROUND - 10), (44, GROUND - 16), (42, GROUND - 4)], MINT_DK)
        s.shaded_ell(17, GROUND - 6.5, 7.6, 6.4, fur, shade, light, depth=1.2)
        for dx in (12, 18):
            s.poly([(dx, GROUND - 13), (dx + 2, GROUND - 17), (dx + 4, GROUND - 13)], '#e0c98a')
        for x in (14, 20):
            for i in range(3):
                s.set(x + i, GROUND - 9, INK)
        blush(s, 11, GROUND - 6, 3)
        mouth(s, 17, GROUND - 5, wide=True)
        if stage >= 4:
            crown(s, 17, GROUND - 22)
        if stage >= 3:
            sparkle(s, 8, GROUND - 18, GOLD)
        return
    # 꼬리
    s.rrect(32 + 9, GROUND - 11, 5, 8, 2, fur)
    s.poly([(32 + 13, GROUND - 11), (32 + 16, GROUND - 13), (32 + 13, GROUND - 8)], MINT_DK)
    # 날개
    s.poly([(40, GROUND - 18), (48, GROUND - 24 - stage), (46, GROUND - 12)], '#bfe0cb')
    s.poly([(41, GROUND - 17), (46, GROUND - 21 - stage), (45, GROUND - 13)], MINT_DK)
    base_body(s, stage, fur, shade, light)
    # 뿔
    for side in (-1, 1):
        hx = 32 + side * 6
        s.poly([(hx - 1, GROUND - 26), (hx + 1, GROUND - 31 - stage), (hx + 3, GROUND - 26)], '#e6cf92')
    cx, cy, r = head_base(s, stage, fur, shade, light)
    eye(s, int(cx) - 7, int(cy) - 2, size=(3, 4))
    eye(s, int(cx) + 4, int(cy) - 2, size=(3, 4))
    blush(s, int(cx) - 11, int(cy) + 2, 3, '#a8cfb6')
    blush(s, int(cx) + 9, int(cy) + 2, 3, '#a8cfb6')
    s.set(int(cx), int(cy) + 3, MINT_DK)
    mouth(s, int(cx), int(cy) + 4, wide=True)
    if stage >= 2:
        s.rect(int(cx) - 8, GROUND - 12, 17, 2, TEAL_DK)
    if stage >= 3:
        sparkle(s, int(cx) + 15, GROUND - 22, GOLD, big=True)
    if stage >= 4:
        crown(s, int(cx), int(cy) - int(r) - 7)
        cape(s, GROUND - 12, 20, MINT_DK, TEAL_DK)


def draw_egg(s, pose='idle'):
    s.shaded_ell(32, GROUND - 12, 9.5, 11.5, CREAM, CREAM_SH, CREAM_LT, depth=1.8)
    # 청록 지그재그 무늬
    for i, y in enumerate((GROUND - 16, GROUND - 15)):
        for x in range(24, 41):
            phase = (x + i * 2) % 6
            if phase < 3:
                s.set(x, y, MINT)
    s.ell(28, GROUND - 19, 1.6, 1.0, WHITE)
    s.set(24, GROUND - 8, '#f3dcc0')
    s.set(38, GROUND - 11, '#f3dcc0')


def draw_blob(s, pose='idle'):
    fur, shade, light = '#f9e3c0', '#e8c79b', '#fff8ec'
    if pose == 'rest':
        s.shaded_ell(31, GROUND - 5, 13, 5.4, fur, shade, light, depth=1.4)
        s.ell(24, GROUND - 7, 6.4, 4.4, fur)
        for x in (22, 27):
            for i in range(3):
                s.set(x + i, GROUND - 8, INK)
        blush(s, 18, GROUND - 6, 3)
        mouth(s, 24, GROUND - 5, wide=True)
        return
    s.shaded_ell(32, GROUND - 9, 11.5, 9.0, fur, shade, light, depth=1.6)
    # 더듬이 같은 잔머리
    s.ell(32, GROUND - 20, 2.0, 2.4, fur)
    s.set(32, GROUND - 22, shade)
    eye(s, 27, GROUND - 12, size=(3, 4))
    eye(s, 36, GROUND - 12, size=(3, 4))
    blush(s, 22, GROUND - 9, 3)
    blush(s, 39, GROUND - 9, 3)
    mouth(s, 32, GROUND - 7)


DRAW = {
    'rabbit': draw_rabbit,
    'cat': draw_cat,
    'dog': draw_dog,
    'fox': draw_fox,
    'dragon': draw_dragon,
}


def render(form):
    pose = 'idle'
    stage = 0
    if form.endswith('-rest'):
        pose = 'rest'
        form = form[:-5]
    if form == 'egg':
        s = Sprite()
        draw_egg(s)
    elif form == 'blob':
        s = Sprite()
        draw_blob(s, pose)
    else:
        route = ''.join(ch for ch in form if not ch.isdigit())
        stage = int(form[-1]) if form[-1].isdigit() else 1
        s = Sprite()
        DRAW[route](s, stage, pose)
    s.outline()
    return s.to_image()


FORMS = ['egg', 'blob'] + [f'{r}{i}' for r in ('rabbit', 'cat', 'dog', 'fox', 'dragon') for i in (1, 2, 3, 4)]


def main():
    out = Path('public/art/diary')
    sheet_path = None
    args = sys.argv[1:]
    rest = False
    for i, a in enumerate(args):
        if a == '--out':
            out = Path(args[i + 1])
        elif a == '--sheet':
            sheet_path = Path(args[i + 1])
        elif a == '--rest':
            rest = True
    out.mkdir(parents=True, exist_ok=True)
    made = []
    for form in FORMS:
        for suffix in ([''] if not rest else ['-rest']):
            img = render(form + suffix)
            path = out / f'{form}{suffix}.png'
            img.save(path)
            made.append((form + suffix, img))
    if sheet_path:
        cols = 6
        cell = 96
        rows = (len(made) + cols - 1) // cols
        sheet = Image.new('RGBA', (cols * cell, rows * cell), (250, 240, 225, 255))
        for i, (_, img) in enumerate(made):
            sheet.alpha_composite(img.resize((cell, cell), Image.NEAREST), ((i % cols) * cell, (i // cols) * cell))
        sheet.save(sheet_path)
    print(f'wrote {len(made)} sprites -> {out}')


if __name__ == '__main__':
    main()
