#!/usr/bin/env python3
"""돌보기 버튼용 도트 아이콘 (16x16 논리 픽셀, 2배 = 32x32 PNG).

#=윤곽, o=본색, l=밝은색, d=어두운색, .=투명
"""
from pathlib import Path

from PIL import Image

N = 16
SCALE = 2

ICONS = {
    # 물 마시기 — 물방울
    'water': {
        'colors': {'o': '#7fb8c6', 'l': '#d9eef2', 'd': '#5c97a6', '#': '#3d4f56'},
        'shape': [
            '......##......',
            '.....#oo#.....',
            '.....#oo#.....',
            '....#oloo#....',
            '....#oooo#....',
            '...#oolooo#...',
            '...#oloooo#...',
            '..#oolooooo#..',
            '..#oooooooo#..',
            '..#oooooood#..',
            '..#oooooood#..',
            '...#ooooood#..',
            '....#ooodd#...',
            '.....##dd#....',
            '.......##.....',
        ],
    },
    # 산책 — 발자국
    'walk': {
        'colors': {'o': '#c98f5f', 'l': '#e8c39c', 'd': '#a06f45', '#': '#4a3228'},
        'shape': [
            '................',
            '..#...#...#.....',
            '.#o#.#o#.#o#....',
            '.#o#.#o#.#o#....',
            '..#...#...#.....',
            '...#######......',
            '..#ooooooo#.....',
            '.#ooooooooo#....',
            '.#ooooooooo#....',
            '.#doooooood#....',
            '..#ooooooo#.....',
            '...#######......',
            '................',
        ],
    },
    # 쓰다듬기 — 하트
    'pet': {
        'colors': {'o': '#f0a89b', 'l': '#ffd7cd', 'd': '#d5806f', '#': '#4a3228'},
        'shape': [
            '................',
            '..###....###....',
            '.#olo#..#ool#...',
            '#ooooo##ooooo#..',
            '#olooooooooo o#.'.replace(' ', ''),
            '#oooooooooooo#..',
            '.#oooooooooood#.'.replace(' ', ''),
            '..#ooooooood#...',
            '...#ooooood#....',
            '....#ooodd#.....',
            '.....#ood#......',
            '......##........',
            '................',
        ],
    },
    # 쉬기 — 초승달과 Zzz
    'rest': {
        'colors': {'o': '#f2c65c', 'l': '#ffeda8', 'd': '#cf9c33', '#': '#4a3228'},
        'shape': [
            '................',
            '......####......',
            '....##oooo##....',
            '...#ooloooo#....',
            '..#oloo#####....',
            '..#oloo#..##....',
            '.#oloo#...##....',
            '.#oloo#.........',
            '.#oloo#.........',
            '..#oloo#........',
            '..#oolooo###....',
            '...#oooooood#...',
            '....##oooood#...',
            '......#######...',
            '................',
        ],
    },
}


def build(name):
    spec = ICONS[name]
    colors = spec['colors']
    img = Image.new('RGBA', (N, N), (0, 0, 0, 0))
    buf = img.load()
    for y, row in enumerate(spec['shape']):
        for x, ch in enumerate(row[:N]):
            if ch == '.' or y >= N:
                continue
            c = colors.get(ch)
            if not c:
                continue
            buf[x, y] = tuple(int(c[i:i + 2], 16) for i in (1, 3, 5)) + (255,)
    return img.resize((N * SCALE, N * SCALE), Image.NEAREST)


def main():
    out = Path('public/art/care')
    out.mkdir(parents=True, exist_ok=True)
    for name in ICONS:
        build(name).save(out / f'{name}.png')
    print('wrote', len(ICONS), 'icons ->', out)


if __name__ == '__main__':
    main()
