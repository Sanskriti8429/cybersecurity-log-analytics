"""Capture dashboard screenshots and a demo GIF for the README.

Run with the dashboard server already running (python dashboard/serve.py):

    pip install playwright pillow
    playwright install chromium
    python docs/capture_demo.py                 # uses http://localhost:8000
    python docs/capture_demo.py http://localhost:8000

Writes docs/images/*.png and docs/demo.gif from whatever alerts your MongoDB holds.
"""
import io
import sys
from pathlib import Path

from PIL import Image
from playwright.sync_api import sync_playwright

URL = sys.argv[1] if len(sys.argv) > 1 else "http://localhost:8000"
HERE = Path(__file__).parent
IMG = HERE / "images"
IMG.mkdir(exist_ok=True)

PAGES = ["overview", "attackers", "detection", "ml", "pipeline", "experiments"]
frames, durations = [], []


def add_frame(page, ms):
    png = page.screenshot(clip={"x": 0, "y": 0, "width": 1500, "height": 860})
    im = Image.open(io.BytesIO(png)).convert("RGB")
    im = im.resize((1000, int(860 * 1000 / 1500)), Image.LANCZOS)
    frames.append(im.quantize(colors=256, method=Image.MEDIANCUT, dither=Image.FLOYDSTEINBERG))
    durations.append(ms)


with sync_playwright() as p:
    browser = p.chromium.launch()
    page = browser.new_page(viewport={"width": 1500, "height": 860})
    page.goto(URL + "/index.html")
    page.wait_for_timeout(1500)

    # full-page screenshots of every page
    for name in PAGES:
        page.evaluate(f"go('{name}')")
        page.wait_for_timeout(1200)
        page.screenshot(path=str(IMG / f"{name}.png"), full_page=True)

    # attacker drawer
    page.evaluate("go('overview')")
    page.wait_for_timeout(1000)
    page.click(".dot >> nth=3", force=True)
    page.wait_for_timeout(700)
    page.screenshot(path=str(IMG / "attacker_detail.png"))
    page.keyboard.press("Escape")

    # ---- demo GIF: overview, replay, drawer, then a tour of the other pages ----
    page.evaluate("go('overview')")
    page.wait_for_timeout(1200)
    add_frame(page, 1800)
    page.click("#replayBtn")
    for _ in range(9):
        page.wait_for_timeout(550)
        add_frame(page, 400)
    page.wait_for_timeout(800)
    add_frame(page, 1500)
    page.click(".dot >> nth=3", force=True)
    page.wait_for_timeout(700)
    add_frame(page, 2200)
    page.keyboard.press("Escape")
    for name in ["attackers", "detection", "ml", "pipeline", "experiments"]:
        page.evaluate(f"go('{name}')")
        page.wait_for_timeout(1100)
        add_frame(page, 1800)
        if name == "detection":  # flip the rule switch
            page.click("[data-act=rulemode][data-key=all]")
            page.wait_for_timeout(900)
            add_frame(page, 1800)
    browser.close()

frames[0].save(HERE / "demo.gif", save_all=True, append_images=frames[1:], duration=durations, loop=0, optimize=True)
print("wrote", len(list(IMG.glob("*.png"))), "screenshots and demo.gif")
