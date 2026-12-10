"""Build the static share assets: og.png (link preview card) and qr-flyer.svg (QR for printed signs).
Run once when the wording changes:  python3 scripts/make_assets.py   (needs Pillow and segno)
"""
from pathlib import Path
from PIL import Image, ImageDraw, ImageFont
import segno

ROOT = Path(__file__).resolve().parent.parent
FONT = "/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf"
BOLD = "/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf"
TEAL, INK, MUTE = (15, 118, 110), (17, 24, 39), (75, 85, 99)


def og():
    im = Image.new("RGB", (1200, 630), "white")
    d = ImageDraw.Draw(im)
    d.rectangle([0, 0, 1200, 16], fill=TEAL)
    d.ellipse([80, 90, 130, 140], fill=TEAL)
    d.text((150, 88), "curbchecker", font=ImageFont.truetype(BOLD, 48), fill=INK)
    big = ImageFont.truetype(BOLD, 72)
    d.text((80, 210), "When is street sweeping", font=big, fill=INK)
    d.text((80, 300), "on my block?", font=big, fill=TEAL)
    d.text((80, 430), "Oakland & Berkeley. Free, no ads, no sign-up.", font=ImageFont.truetype(FONT, 38), fill=MUTE)
    d.text((80, 490), "Set a reminder before the sweeper comes.", font=ImageFont.truetype(FONT, 38), fill=MUTE)
    d.text((80, 560), "curbchecker.app", font=ImageFont.truetype(BOLD, 36), fill=TEAL)
    im.save(ROOT / "og.png", optimize=True)


def qr():
    segno.make("https://curbchecker.app/?src=flyer", error="m").save(
        ROOT / "qr-flyer.svg", scale=10, border=2, dark="#111827")


if __name__ == "__main__":
    og(); qr()
    print("wrote og.png, qr-flyer.svg")
