"""把现成位图图标统一成「纯白 + 加粗」：不重绘图形，只提亮 alpha 并轻微膨胀。
   - 来源：LoliMedia 包内 images/*.png（真机同款图标），PenBili 的 folder。
   - 目的：解决笔屏上「笔画太细 / 发灰」的问题。
"""
from PIL import Image, ImageFilter

L = r"D:\pen_programs\bili-downloader\_probe\loliimg"
OUT = r"D:\pen_programs\bili-downloader\src\assets\icons"
SIZE = 128

MAP = {
    "ic_video.png":   (rf"{L}\e6af5f7db98ba9c27d38cde222956066.png", 2.2, 5),  # 实底小电视 + 播放
    "ic_search.png":  (rf"{L}\6d23ca6d1429442b9b0350322795d48c.png", 2.6, 5),  # 放大镜（原为灰色）
    "ic_gear.png":    (rf"{L}\6bfae076745f5efc5b48610271d0a3d6.png", 2.2, 5),  # 齿轮
    "ic_refresh.png": (rf"{L}\e6f58ef2e92b9db561c6877460a530a9.png", 2.2, 5),  # 环形箭头
    "ic_back.png":    (rf"{L}\61b392d40b2f8bcc24b2923a2be54892.png", 2.2, 5),  # chevron
    "ic_user.png":    (rf"{L}\dd9003b4bc37028405b34d9d1683deef.png", 1.0, 0),  # 头像占位（彩色，原样）
    "ic_folder.png":  (r"D:\pen_programs\PenBili-3.5.26\src\assets\icons\folder.png", 2.2, 3),
}


def whiten(path, boost, dilate):
    im = Image.open(path).convert("RGBA")
    w, h = im.size
    px = im.load()
    alpha = Image.new("L", (w, h), 0)
    ap = alpha.load()
    for y in range(h):
        for x in range(w):
            r, g, b, a = px[x, y]
            lum = max(r, g, b)
            al = int(min(255.0, lum * boost) * (a / 255.0))
            ap[x, y] = al
    if dilate:
        alpha = alpha.filter(ImageFilter.MaxFilter(dilate))
    bb = alpha.point(lambda v: 255 if v > 18 else 0).getbbox()
    if bb:
        alpha = alpha.crop(bb)
    canvas = Image.new("L", (SIZE, SIZE), 0)
    a2 = alpha.copy()
    a2.thumbnail((SIZE - 2, SIZE - 2), Image.LANCZOS)
    canvas.paste(a2, ((SIZE - a2.size[0]) // 2, (SIZE - a2.size[1]) // 2))
    out = Image.new("RGBA", (SIZE, SIZE), (255, 255, 255, 0))
    out.putalpha(canvas)
    return out


for dst, (src, boost, dil) in MAP.items():
    if dst == "ic_user.png":
        im = Image.open(src).convert("RGBA")
        im.thumbnail((SIZE, SIZE), Image.LANCZOS)
        im.save(rf"{OUT}\{dst}")
        print(dst, "<- user original", im.size)
        continue
    out = whiten(src, boost, dil)
    out.save(rf"{OUT}\{dst}")
    print(dst, "<-", src.split("\\")[-1], out.size)
