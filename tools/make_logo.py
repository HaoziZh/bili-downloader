import sys
from PIL import Image, ImageDraw

SRC = r"D:\pen_programs\bili-downloader\src\assets\dl\wm_960.png"
OUT_WM = r"D:\pen_programs\bili-downloader\src\assets\bili_wordmark.png"
OUT_LOGO = r"D:\pen_programs\bili-downloader\src\assets\bili_logo.png"
OUT_ICON = r"D:\pen_programs\bili-downloader\icon.png"

src = Image.open(SRC).convert("RGB")
w, h = src.size
px = src.load()

# 1) 白色版本：alpha = 255 - min(r,g,b)
white = Image.new("RGBA", (w, h), (0, 0, 0, 0))
wp = white.load()
for y in range(h):
    for x in range(w):
        r, g, b = px[x, y]
        m = min(r, g, b)
        a = 255 - m
        if a < 0:
            a = 0
        wp[x, y] = (255, 255, 255, a)

bbox = white.split()[3].point(lambda v: 255 if v > 40 else 0).getbbox()
print("ink bbox", bbox)
white = white.crop(bbox)
print("cropped", white.size)

white.save(OUT_WM)
print("wordmark saved", OUT_WM, white.size)

# 2) 小电视 logo：取左侧近正方形区域
cw = white.size[1]
tv = white.crop((0, 0, min(cw, white.size[0]), white.size[1]))
tv.save(OUT_LOGO)
print("logo saved", OUT_LOGO, tv.size)

# 3) 应用图标：粉色底 + 白色小电视
S = 192
icon = Image.new("RGBA", (S, S), (251, 114, 153, 255))
inner = int(S * 0.74)
tv2 = tv.resize((inner, inner), Image.LANCZOS)
icon.alpha_composite(tv2, ((S - inner) // 2, (S - inner) // 2))
icon.convert("RGB").save(OUT_ICON)
print("icon saved", OUT_ICON)
