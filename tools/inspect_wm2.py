from PIL import Image

p = r"D:\pen_programs\bili-downloader\src\assets\bili_wordmark.png"
im = Image.open(p).convert("RGBA")
w, h = im.size
a = im.split()[3].load()

# 统计每列的墨量，找字形分组
cols = []
run = None
for x in range(w):
    ink = any(a[x, y] > 40 for y in range(h))
    if ink and run is None:
        run = x
    elif not ink and run is not None:
        cols.append((run, x - 1))
        run = None
if run is not None:
    cols.append((run, w - 1))
print("glyph groups:", len(cols))
print(cols)

tail = im.crop((max(0, w - 140), 0, w, h))
big = tail.resize((tail.size[0] * 3, tail.size[1] * 3), Image.LANCZOS)
bg = Image.new("RGBA", big.size, (20, 20, 20, 255))
bg.alpha_composite(big)
bg.save(r"D:\pen_programs\bili-downloader\src\assets\_tail.png")
print("tail saved")
