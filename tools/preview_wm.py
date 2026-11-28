from PIL import Image

wm = Image.open(r"D:\pen_programs\bili-downloader\src\assets\bili_wordmark.png").convert("RGBA")
print("wm", wm.size)

# 模拟笔上 960 宽屏里 125x35 的显示效果，放大 3 倍看细节
bg = Image.new("RGBA", (420, 160), (0, 0, 0, 255))
small = wm.resize((375, int(375 * wm.size[1] / wm.size[0])), Image.LANCZOS)
bg.alpha_composite(small, (20, (160 - small.size[1]) // 2))
bg.save(r"D:\pen_programs\bili-downloader\src\assets\_preview_wm.png")
print("preview", small.size)
