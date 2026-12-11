#!/usr/bin/env python3
"""AI로 뽑은 펫 원화를 하루몽글 스프라이트 규격으로 변환해 public/art/diary에 쓴다.

- 64x64 논리 픽셀(6배 확대 384x384), 발바닥 baseline y=58, 가로 중앙 x=32
- 앱 팔레트로 색을 고정해 도트 느낌과 톤 통일
- idle: <form>.png / rest: <form>-rest.png
"""
import sys
from pathlib import Path

import numpy as np
from PIL import Image
from collections import deque

W = H = 64
SCALE = 6
BASELINE = 58
CENTER = 32

PALETTE = [
    '#3d2116', '#4a2813', '#6d3f22', '#793d16', '#a8734a', '#c99a6d', '#e3c39a',
    '#fefaf0', '#fef6df', '#fef0d8', '#feeed1', '#fadcb2', '#f5e6c8', '#e3dbc6', '#ac9678',
    '#f7b58a', '#f1985a', '#d9743a', '#cd672a', '#a8501f',
    '#f5be67', '#d99b3f', '#ffe08a',
    '#f8c9ae', '#ee9f92', '#d97f6f', '#c96e63',
    '#cbecd3', '#a7d6b4', '#72b58e', '#518f73', '#285955', '#1d4741',
    '#294259', '#1c262d', '#3c5474', '#8fa6c4', '#ffffff',
]

PAL = np.array([[int(p[1:3], 16), int(p[3:5], 16), int(p[5:7], 16)] for p in PALETTE])


def key_background(img, tol=20):
    """가장자리에서 흰 배경을 flood fill로 지운다 (내부 흰색은 그대로)."""
    img = img.convert('RGBA')
    w, h = img.size
    arr = np.array(img)
    bg = np.zeros((h, w), bool)
    rgb = arr[:, :, :3].astype(int)
    near = np.abs(rgb - 253).sum(axis=2) <= tol * 3

    q = deque()
    for x in range(w):
        for y in (0, h - 1):
            if near[y, x] and not bg[y, x]:
                bg[y, x] = True
                q.append((x, y))
    for y in range(h):
        for x in (0, w - 1):
            if near[y, x] and not bg[y, x]:
                bg[y, x] = True
                q.append((x, y))
    while q:
        x, y = q.popleft()
        for dx, dy in ((1, 0), (-1, 0), (0, 1), (0, -1)):
            nx, ny = x + dx, y + dy
            if 0 <= nx < w and 0 <= ny < h and not bg[ny, nx] and near[ny, nx]:
                bg[ny, nx] = True
                q.append((nx, ny))
    arr[:, :, 3] = np.where(bg, 0, 255)
    return Image.fromarray(arr, 'RGBA')


def to_sprite(path, height, max_width=46, pad_bottom=0):
    img = key_background(Image.open(path))
    bbox = img.getbbox()
    img = img.crop(bbox)
    scale = min(height / img.height, max_width / img.width)
    size = (max(1, round(img.width * scale)), max(1, round(img.height * scale)))
    small = img.resize(size, Image.LANCZOS)
    arr = np.array(small).astype(int)
    dist = ((arr[:, :, None, :3] - PAL[None, None, :, :]) ** 2).sum(axis=3)
    idx = dist.argmin(axis=2)
    out = np.zeros(arr.shape, dtype='uint8')
    out[:, :, :3] = PAL[idx]
    # 반투명 테두리 제거: 알파는 0/255 두 값만
    out[:, :, 3] = np.where(arr[:, :, 3] > 110, 255, 0)
    small = Image.fromarray(out, 'RGBA')
    cell = Image.new('RGBA', (W, H), (0, 0, 0, 0))
    cell.alpha_composite(small, (CENTER - size[0] // 2, BASELINE - pad_bottom - size[1]))
    return cell.resize((W * SCALE, H * SCALE), Image.NEAREST)


# form -> (원본, 높이, 최대 폭)
IDLE = {
    'egg': ('egg', 27, 22),
    'blob': ('blob', 31, 40),
}
for route in ('rabbit', 'cat', 'dog', 'fox', 'dragon'):
    for stage in (1, 2, 3, 4):
        IDLE[f'{route}{stage}'] = (f'{route}{stage}', [35, 37, 39, 41][stage - 1], 44)

REST = {
    'blob': ('blob-rest', 22, 46),
}
for route in ('rabbit', 'cat', 'dog', 'fox', 'dragon'):
    for stage in (1, 2, 3, 4):
        REST[f'{route}{stage}'] = (f'{route}-rest', [26, 28, 30, 32][stage - 1], 46)


def main():
    src_dir = Path(sys.argv[1] if len(sys.argv) > 1 else '/workspace/.tmp')
    out = Path('public/art/diary')
    out.mkdir(parents=True, exist_ok=True)
    made = []
    # 앱은 '블롭'의 그림 파일을 baby.png로 찾는다(imageFor 참고).
    OUT_NAME = {'blob': 'baby'}
    for table, suffix in ((IDLE, ''), (REST, '-rest')):
        for form, (name, height, max_w) in table.items():
            path = src_dir / f'{name}-ai.png'
            if not path.exists():
                print('missing', path)
                continue
            img = to_sprite(path, height, max_w)
            out_name = OUT_NAME.get(form, form) + suffix
            img.save(out / f'{out_name}.png')
            made.append((out_name, img))
    print(f'wrote {len(made)} sprites')

    sheet = Image.new('RGBA', (8 * 110, ((len(made) + 7) // 8) * 110), (250, 240, 225, 255))
    for i, (_, img) in enumerate(sorted(made)):
        sheet.alpha_composite(img.resize((104, 104), Image.NEAREST), ((i % 8) * 110, (i // 8) * 110))
    sheet.save('/workspace/.tmp/new-art-sheet.png')


if __name__ == '__main__':
    main()
