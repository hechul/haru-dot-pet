#!/usr/bin/env python3
"""AI로 뽑은 펫 그림을 앱 규격(64x64 논리 픽셀, 384x384)으로 변환."""
import sys
from pathlib import Path

import numpy as np
from PIL import Image, ImageDraw, ImageFilter

W = H = 64
SCALE = 6


def key_background(img, tol=18):
    """가장자리에서 흰 배경을 flood fill로 지운다 (내부 흰색은 유지)."""
    img = img.convert('RGBA')
    w, h = img.size
    arr = np.array(img)
    seed = np.array([254, 254, 254, 255])
    bg = np.zeros((h, w), bool)

    def is_bg(x, y):
        px = arr[y, x]
        return px[3] > 0 and abs(int(px[0]) - seed[0]) + abs(int(px[1]) - seed[1]) + abs(int(px[2]) - seed[2]) <= tol * 3

    from collections import deque
    q = deque()
    for x in range(w):
        for y in (0, h - 1):
            if is_bg(x, y) and not bg[y, x]:
                bg[y, x] = True
                q.append((x, y))
    for y in range(h):
        for x in (0, w - 1):
            if is_bg(x, y) and not bg[y, x]:
                bg[y, x] = True
                q.append((x, y))
    while q:
        x, y = q.popleft()
        for dx, dy in ((1, 0), (-1, 0), (0, 1), (0, -1)):
            nx, ny = x + dx, y + dy
            if 0 <= nx < w and 0 <= ny < h and not bg[ny, nx] and is_bg(nx, ny):
                bg[ny, nx] = True
                q.append((nx, ny))
    arr[:, :, 3] = np.where(bg, 0, 255)
    return Image.fromarray(arr, 'RGBA')


def to_sprite(src, target_w=33, target_h=38, baseline=58, center=32, colors=20, pad=0):
    img = key_background(Image.open(src)) if isinstance(src, (str, Path)) else src
    bbox = img.getbbox()
    img = img.crop(bbox)
    scale = min(target_w / img.width, target_h / img.height)
    size = (max(1, round(img.width * scale)), max(1, round(img.height * scale)))
    small = img.resize(size, Image.LANCZOS)
    # 색 수 축소 -> 도트 팔레트 고정
    rgb = small.convert('RGB').quantize(colors=colors, method=Image.MEDIANCUT, dither=Image.NONE).convert('RGBA')
    alpha = small.getchannel('A').point(lambda a: 255 if a > 120 else 0)
    rgb.putalpha(alpha)
    cell = Image.new('RGBA', (W, H), (0, 0, 0, 0))
    cell.alpha_composite(rgb, (center - size[0] // 2, baseline - size[1]))
    return cell.resize((W * SCALE, H * SCALE), Image.NEAREST)


if __name__ == '__main__':
    src, out = sys.argv[1], sys.argv[2]
    kw = {}
    for arg in sys.argv[3:]:
        k, v = arg.split('=')
        kw[k] = int(v)
    to_sprite(src, **kw).save(out)
    print('saved', out)
