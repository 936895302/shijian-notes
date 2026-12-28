#!/usr/bin/env python3
"""生成拾笺 Android 启动图标（传统图标 + 自适应图标前景）。"""
from pathlib import Path
from PIL import Image, ImageDraw, ImageFilter

ROOT = Path(__file__).resolve().parent.parent
RES = ROOT / "res"
S = 1024  # 设计稿尺寸
SS = 2    # 超采样倍数


def scaled_box(box, k):
    return tuple(int(round(v * k)) for v in box)


def round_line(draw, p1, p2, width, fill):
    width = max(1, int(round(width)))
    draw.line([p1, p2], fill=fill, width=width)
    r = width / 2
    for x, y in (p1, p2):
        draw.ellipse((x - r, y - r, x + r, y + r), fill=fill)


def draw_paper(size, scale=1.0):
    """透明底上绘制便签纸，返回 RGBA 图像。设计坐标 1024，纸面约占安全区。"""
    big = size * SS
    k = big / S

    def P(v):
        return v * k

    paper = Image.new("RGBA", (big, big), (0, 0, 0, 0))

    x0, y0, x1, y1 = 286, 200, 738, 824
    fold = 122
    radius = 54
    bx0, by0, bx1, by1 = P(x0), P(y0), P(x1), P(y1)

    # 1) 带折角的纸张轮廓蒙版
    mask = Image.new("L", (big, big), 0)
    md = ImageDraw.Draw(mask)
    md.rounded_rectangle((bx0, by0, bx1, by1), radius=P(radius), fill=255)
    md.polygon([(P(x1 - fold), by0 - P(4)), (bx1 + P(4), by0 - P(4)), (bx1 + P(4), P(y0 + fold))], fill=0)

    # 2) 柔和阴影
    shadow = Image.new("RGBA", (big, big), (0, 0, 0, 0))
    sh_alpha = mask.filter(ImageFilter.GaussianBlur(P(24)))
    sh_alpha = sh_alpha.point(lambda a: int(a * 0.26))
    shadow.putalpha(sh_alpha)
    paper.alpha_composite(shadow, (0, int(P(28))))

    # 3) 纸张竖向渐变
    grad = Image.new("RGB", (1, big))
    top, bottom = (255, 253, 248), (251, 241, 226)
    for y in range(big):
        t = y / max(1, big - 1)
        grad.putpixel((0, y), tuple(int(top[i] * (1 - t) + bottom[i] * t) for i in range(3)))
    grad = grad.resize((big, big))
    paper.paste(grad, (0, 0), mask)

    d = ImageDraw.Draw(paper)

    # 4) 折角
    fold_poly = [(P(x1 - fold), by0), (bx1, P(y0 + fold)), (P(x1 - fold), P(y0 + fold))]
    d.polygon(fold_poly, fill=(235, 218, 195, 255))
    round_line(d, (P(x1 - fold), P(y0 + fold)), (P(x1 - fold), by0), P(4), (211, 191, 164, 255))
    round_line(d, (P(x1 - fold), P(y0 + fold)), (bx1 - P(10), P(y0 + fold) + P(3)), P(3), (218, 200, 174, 255))

    # 5) 标题与正文占位线
    ink = (45, 40, 35, 255)
    body = (180, 163, 141, 255)
    body_light = (199, 184, 164, 255)
    accent = (200, 92, 54, 255)

    d.rounded_rectangle((P(352), P(354), P(540), P(394)), radius=P(20), fill=ink)
    d.ellipse((P(562), P(358), P(592), P(388)), fill=accent)
    d.rounded_rectangle((P(352), P(440), P(672), P(464)), radius=P(12), fill=body)
    d.rounded_rectangle((P(352), P(496), P(606), P(520)), radius=P(12), fill=body)

    # 6) 待办清单
    # 已完成项
    cb = (352, 616, 406, 670)
    d.rounded_rectangle(scaled_box(cb, k), radius=P(14), fill=(88, 120, 100, 255))
    check_pts = [(P(366), P(644)), (P(375), P(653)), (P(392), P(632))]
    round_line(d, check_pts[0], check_pts[1], P(8), (255, 252, 246, 255))
    round_line(d, check_pts[1], check_pts[2], P(8), (255, 252, 246, 255))
    d.rounded_rectangle((P(426), P(630), P(672), P(654)), radius=P(12), fill=(169, 151, 129, 255))

    # 未完成项
    cb2 = (352, 716, 406, 770)
    d.rounded_rectangle(scaled_box(cb2, k), radius=P(14), fill=(255, 252, 246, 255), outline=(196, 178, 156, 255), width=max(1, int(round(P(8)))))
    d.rounded_rectangle((P(426), P(731), P(598), P(755)), radius=P(12), fill=body_light)

    # 缩放并居中
    if abs(scale - 1.0) > 1e-6:
        inner = int(round(big * scale))
        resized = paper.resize((inner, inner), Image.LANCZOS)
        canvas = Image.new("RGBA", (big, big), (0, 0, 0, 0))
        off = (big - inner) // 2
        canvas.alpha_composite(resized, (off, off))
        paper = canvas

    return paper.resize((size, size), Image.LANCZOS)


def make_background(size, rounded=True, circle=False):
    big = size * SS
    # 对角渐变
    grad = Image.new("RGB", (2, 2))
    grad.putpixel((0, 0), (225, 122, 79))
    grad.putpixel((1, 0), (210, 101, 62))
    grad.putpixel((0, 1), (204, 93, 56))
    grad.putpixel((1, 1), (185, 77, 43))
    bg = grad.resize((big, big), Image.BICUBIC).convert("RGBA")

    # 左上柔光
    glow = Image.new("RGBA", (big, big), (0, 0, 0, 0))
    gd = ImageDraw.Draw(glow)
    gd.ellipse((-big * 0.25, -big * 0.35, big * 0.75, big * 0.65), fill=(255, 205, 160, 46))
    glow = glow.filter(ImageFilter.GaussianBlur(big * 0.06))
    bg.alpha_composite(glow)

    mask = Image.new("L", (big, big), 0)
    md = ImageDraw.Draw(mask)
    if circle:
        md.ellipse((0, 0, big - 1, big - 1), fill=255)
    elif rounded:
        md.rounded_rectangle((0, 0, big - 1, big - 1), radius=big * 0.225, fill=255)
    else:
        md.rectangle((0, 0, big - 1, big - 1), fill=255)
    bg.putalpha(mask)
    return bg.resize((size, size), Image.LANCZOS)


def build():
    densities = {"mdpi": 1, "hdpi": 1.5, "xhdpi": 2, "xxhdpi": 3, "xxxhdpi": 4}

    # 自适应图标前景：108dp，纸面缩至 80% 以完整留在圆形安全区内
    for name, factor in densities.items():
        folder = RES / f"mipmap-{name}"
        folder.mkdir(parents=True, exist_ok=True)
        fg_size = int(round(108 * factor))
        fg = draw_paper(fg_size, scale=0.80)
        fg.save(folder / "ic_launcher_foreground.png", optimize=True)

        legacy_size = int(round(48 * factor))
        for fname, circle in (("ic_launcher.png", False), ("ic_launcher_round.png", True)):
            bg = make_background(legacy_size, rounded=True, circle=circle)
            paper = draw_paper(legacy_size, scale=0.84)
            bg.alpha_composite(paper)
            bg.save(folder / fname, optimize=True)

    # README / 文档用大图（不放进 APK 的 assets）
    docs = ROOT / "docs"
    docs.mkdir(parents=True, exist_ok=True)
    showcase = make_background(1024, rounded=True)
    showcase.alpha_composite(draw_paper(1024, scale=0.84))
    showcase.save(docs / "app-icon-1024.png", optimize=True)
    print("icons generated")


if __name__ == "__main__":
    build()
