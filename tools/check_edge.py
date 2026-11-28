from PIL import Image

base = r"D:\pen_programs\bili-downloader\src\assets\dl"
for name in ["wid_1120.png", "wid_1160.png", "wid_1200.png", "wid_1240.png", "wid_1280.png"]:
    im = Image.open(base + "\\" + name).convert("RGBA")
    w, h = im.size
    a = im.split()[3]
    px = a.load()
    # 从右侧找第一个有墨的列
    last_ink = -1
    for x in range(w - 1, -1, -1):
        if any(px[x, y] > 40 for y in range(h)):
            last_ink = x
            break
    print(name, "size", w, h, "last_ink_col", last_ink, "gap", w - 1 - last_ink, "bbox", a.point(lambda v: 255 if v > 40 else 0).getbbox())
