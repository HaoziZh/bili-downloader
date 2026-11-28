from PIL import Image, ImageFilter

BASE = r"D:\pen_programs\bili-downloader\_probe\loliimg"
OUT = r"D:\pen_programs\bili-downloader\src\assets\icons"

# 源图 -> 目标名（全部统一成纯白 + 加粗笔画，解决"发灰/太细"）
SRC = {
    "ic_video.png": "dbc8ce4f5814c3bdff0d60a6aebcf62a.png",   # 圆角电视 + 播放三角
    "ic_search.png": "6d23ca6d1429442b9b0350322795d48c.png",  # 放大镜（原来是灰的）
    "ic_gear.png": "6bfae076745f5efc5b48610271d0a3d6.png",    # 齿轮
    "ic_refresh.png": "e6f58ef2e92b9db561c6877460a530a9.png", # 环形箭头
    "ic_back.png": "61b392d40b2f8bcc24b2923a2be54892.png",    # 返回
}

SIZE = 128
DILATE = 3  # 加粗：MaxFilter 半径


def to_white(img, dilate=DILATE):
    img = img.convert("RGBA")
    w, h = img.size
    px = img.load()
    out = Image.new("RGBA", (w, h), (0, 0, 0, 0))
    op = out.load()
    for y in range(h):
        for x in range(w):
            r, g, b, a = px[x, y]
            # 用亮度当 alpha：越亮的笔画越实，灰笔画也能拉成纯白
            lum = max(r, g, b)
            al = int(min(255, lum) * (a / 255.0))
            if al < 12:
                al = 0
            op[x, y] = (255, 255, 255, al)
    if dilate > 0:
        alpha = out.split()[3].filter(ImageFilter.MaxFilter(dilate * 2 + 1))
        out.putalpha(alpha)
    # 裁剪到内容再等比缩放，避免四周留白导致视觉变小
    bb = out.split()[3].point(lambda v: 255 if v > 16 else 0).getbbox()
    if bb:
        out = out.crop(bb)
    canvas = Image.new("RGBA", (SIZE, SIZE), (0, 0, 0, 0))
    art = out.copy()
    art.thumbnail((SIZE - 4, SIZE - 4), Image.LANCZOS)
    canvas.alpha_composite(art, ((SIZE - art.size[0]) // 2, (SIZE - art.size[1]) // 2))
    return canvas


for dst, src in SRC.items():
    im = Image.open(rf"{BASE}\{src}")
    out = to_white(im)
    out.save(rf"{OUT}\{dst}")
    print(dst, "<-", src, out.size)

# 文件夹图标也统一白一点（详情页按钮用）
f = Image.open(rf"{BASE}\d87790deb6afe099108bd5e144a6d01d.png").convert("RGBA")
f.thumbnail((96, 96), Image.LANCZOS)
f.save(rf"{OUT}\ic_folder_red.png")
print("ic_folder_red.png")
