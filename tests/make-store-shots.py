from PIL import Image
import os

RAW = '/workspace/downloads/haru-monggeul-20261211/raw'
OUT = '/workspace/downloads/haru-monggeul-20261211'
W, H = 636, 1048
CROP_H = round(W and 780 * H / W)  # 780 * 1048/636 = 1285


def make(src, top, name):
    im = Image.open(os.path.join(RAW, src))
    box = (0, top, im.width, min(top + CROP_H, im.height))
    crop = im.crop(box)
    if crop.height < CROP_H:  # pad with the page background at the bottom
        bg = crop.getpixel((5, crop.height - 5))
        canvas = Image.new('RGB', (crop.width, CROP_H), bg)
        canvas.paste(crop, (0, 0))
        crop = canvas
    crop.resize((W, H), Image.LANCZOS).save(os.path.join(OUT, name))
    print(name, crop.size, '->', (W, H), 'from', src, 'top', top)


make('home-full-390.png', 0, 'store-1-home.png')
make('shop-full-390.png', 0, 'store-2-shop.png')
make('room-full-390.png', 800, 'store-3-room.png')
