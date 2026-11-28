import sys
from PIL import Image

p = r"D:\pen_programs\bili-downloader\src\assets\dl\wm_960.png"
im = Image.open(p).convert("RGBA")
w, h = im.size
a = im.split()[3]
bbox = a.getbbox()
print("size", w, h, "alpha_bbox", bbox)

# 最右一列是否有不透明像素
cols = []
px = a.load()
for x in range(w - 1, w - 6, -1):
    n = sum(1 for y in range(h) if px[x, y] > 8)
    cols.append((x, n))
print("right cols", cols)

# 最左、最上、最下
rows_top = [y for y in range(min(10, h)) if sum(1 for x in range(w) if px[x, y] > 8) > 0]
print("top rows with ink", rows_top[:5])
print("bottom rows with ink", [y for y in range(max(0, h - 6), h) if sum(1 for x in range(w) if px[x, y] > 8) > 0])
