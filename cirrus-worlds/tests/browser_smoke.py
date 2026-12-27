"""Run after npm run build. Requires Playwright, Chromium and Pillow."""
import gzip
from io import BytesIO
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
import os
from pathlib import Path
import struct
import tempfile
import threading

from PIL import Image
from playwright.sync_api import sync_playwright


def fixture(folder):
    # SPZ v2. Orange rectangle at z=-2.69, with a collision plane at z=-1.
    points = [(i * 400, j * 400, -11000) for i in range(-9, 10) for j in range(-5, 6)]
    n = len(points)
    xyz = b"".join(v.to_bytes(3, "little", signed=True) for p in points for v in p)
    header = struct.pack("<III4B", 0x5053474E, 2, n, 0, 12, 0, 0)
    data = (header + xyz + bytes([255]) * n + bytes([240, 120, 90]) * n
            + bytes([131] * 3) * n + bytes([128] * 3) * n)
    (folder / "grid.spz").write_bytes(gzip.compress(data))
    (folder / "position.json").write_text('{"up_direction":[0,1,0],"facing_direction":[0,0,-1]}')
    (folder / "collision.ply").write_text("""ply
format ascii 1.0
element vertex 3
property float x
property float y
property float z
element face 1
property list uchar int vertex_indices
end_header
-1 -1 -1
1 -1 -1
0 1 -1
3 0 1 2
""")


def orange_width(page):
    im = Image.open(BytesIO(page.screenshot())).convert("RGB")
    return sum(r > 200 and g < 150 and b < 120
               for r, g, b in (im.getpixel((x, 250)) for x in range(800)))


def check(browser, url, folder):
    page = browser.new_page(viewport={"width": 800, "height": 500})
    errors = []
    page.on("pageerror", lambda error: errors.append(str(error)))
    page.on("request", lambda r: errors.append(r.url) if r.url.startswith("http")
            and not r.url.startswith(url) else None)
    page.goto(url)
    page.locator("#reset").click()
    page.set_viewport_size({"width": 390, "height": 810})
    assert page.locator("#pad").is_visible()
    page.set_viewport_size({"width": 800, "height": 500})
    page.locator("#files").set_input_files(list(folder.iterdir()))
    page.get_by_text("grid", exact=True).wait_for()
    for _ in range(20):
        if orange_width(page) > 200:
            break
        page.wait_for_timeout(250)
    before = orange_width(page)
    assert 230 < before < 420, before
    page.keyboard.down("w")
    # At least 30 simulation frames. Without collision the camera crosses the wall.
    page.evaluate("async () => {for(let i=0;i<35;i++) await new Promise(requestAnimationFrame)}")
    page.wait_for_timeout(600)
    page.keyboard.up("w")
    after = orange_width(page)
    assert 425 < after < 590, (before, after)
    page.locator("#reset").click()
    page.wait_for_timeout(400)
    assert abs(orange_width(page) - before) < 10
    assert not errors, errors
    print("PASS • SPZ render, movement, collision, reset, mobile layout and offline loading")


if __name__ == "__main__":
    handler = partial(SimpleHTTPRequestHandler, directory="dist")
    with tempfile.TemporaryDirectory() as tmp, sync_playwright() as p, \
            ThreadingHTTPServer(("127.0.0.1", 0), handler) as server:
        fixture(Path(tmp))
        threading.Thread(target=server.serve_forever, daemon=True).start()
        browser = p.chromium.launch(executable_path=os.getenv("CHROMIUM_PATH"),
                                    args=["--enable-unsafe-swiftshader", "--use-angle=swiftshader"])
        try:
            check(browser, f"http://127.0.0.1:{server.server_port}/", Path(tmp))
        finally:
            browser.close()
            server.shutdown()
