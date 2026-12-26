"""Exercise the standalone web studio offline. Requires Python 3, Playwright and Chromium.

    python -m pip install "playwright>=1.45"
    python -m playwright install chromium
    python check-studio.py [path/to/Blinkpress-Studio.html]

Set CHROMIUM to test an existing browser. No camera, account, server or SDK needed.
"""
import argparse
import base64
import os
import struct
from pathlib import Path

from playwright.sync_api import sync_playwright

PNG = b"\x89PNG\r\n\x1a\n"
HEROES = ("Pip", "Inky", "Juniper")


def require(condition, message):
    if not condition:
        raise AssertionError(message)


def check_png(page, hero, digits):
    with page.expect_download() as pending:
        page.locator("#save").click()
    download = pending.value
    name = f"Blinkpress-{hero}-{digits}.png"
    require(download.suggested_filename == name, f"Unexpected filename for {name}")
    data = download.path().read_bytes()
    require(data.startswith(PNG), f"{name} is not PNG")
    # Decode the actual download. Sample the inside of each illustrated panel,
    # excluding the page heading, margins and caption beneath the artwork.
    stats = page.evaluate("""async url => {
      const image = new Image();
      image.src = url;
      await image.decode();
      const c = document.createElement('canvas');
      c.width = 32; c.height = 20;
      const g = c.getContext('2d');
      const spreads = [];
      for (const y of [200, 1060]) for (const x of [90, 1492]) {
        g.drawImage(image, x, y, 1290, 700, 0, 0, 32, 20);
        const px = g.getImageData(0, 0, 32, 20).data;
        const light = [];
        for (let i=0; i<px.length; i+=4) light.push((px[i]+px[i+1]+px[i+2])/3);
        spreads.push(Math.max(...light)-Math.min(...light));
      }
      return [image.naturalWidth, image.naturalHeight, Math.min(...spreads)];
    }""", "data:image/png;base64," + base64.b64encode(data).decode())
    require(stats[:2] == [2880, 1920] and stats[2] > 35, f"{name} dimensions or blank panel: {stats}")
    download.delete()


def read_panel(page, hero, digits):
    step = len(digits)
    label = f"{hero} {digits or 'cover'}"
    state = page.evaluate("""() => {
      const el = id => document.getElementById(id);
      return {
        hero: document.querySelector('#worlds [aria-pressed=true]').textContent.trim(),
        stage: el('progress').textContent,
        art: el('scene').getAttribute('aria-label'),
        captions: Array.from(document.querySelectorAll('#thumbs .inked'), b => b.title),
        lines: Array.from(document.querySelectorAll('#finalactions .line'), l => l.textContent),
        options: el('options').querySelectorAll('.pick').length
      };
    }""")
    require(state["hero"] == hero, f"Wrong book at {label}")
    target = f"Print {digits}" if step == 3 else f"Choice {step+1:02} / 03"
    require(state["stage"] == target, f"{label} showed {state['stage']!r}")
    captions = tuple(state["captions"])
    require(len(captions) == step+1 and all(captions), f"Missing caption at {label}")
    if step == 3:
        require(tuple(state["lines"]) == captions, f"Final lines differ at {label}")
        require(state["art"] == " ".join(captions), f"Missing print description at {label}")
    else:
        require(state["options"] == 3 and state["art"] == captions[-1], f"Missing choice or alt at {label}")
    return captions


def walk(page, hero, digits, stories):
    captions = read_panel(page, hero, digits)
    stories[hero, digits] = captions
    if len(digits) == 3:
        if digits == "221":
            check_png(page, hero, digits)
        return
    for digit in "123":
        page.locator("#options .pick").nth(int(digit)-1).click()
        walk(page, hero, digits + digit, stories)
        require(stories[hero, digits + digit][:-1] == captions, f"Story changed at {hero} {digits}")
        page.locator("#undo").click()
        require(read_panel(page, hero, digits) == captions, f"Undo failed at {hero} {digits}")


def narrow(page, stories):
    page.set_viewport_size({"width": 320, "height": 720})
    page.reload()
    require(page.locator("#artframe").evaluate("el => getComputedStyle(el).animationName") == "none",
            "Reduced motion should skip the reveal animation")
    require(not page.locator("#options .current s").is_visible(), "Progress bar still visible")
    page.keyboard.press("ArrowRight")
    for digits in ("", "2", "21", "211"):
        require(read_panel(page, "Pip", digits) == stories["Pip", digits], f"Enter failed at {digits}")
        require(page.evaluate("document.documentElement.scrollWidth <= window.innerWidth"),
                f"Horizontal overflow on a narrow screen at {digits}")
        if len(digits) < 3:
            page.keyboard.press("Enter")
    page.keyboard.press("Backspace")
    read_panel(page, "Pip", "21")


def switches(page, uri):
    # Use a virtual clock so processor speed cannot change the tested rhythm.
    page.goto("about:blank")
    page.clock.install(time="2026-01-01T00:00:00Z")
    page.clock.pause_at("2026-01-01T00:00:05Z")
    page.goto(uri)
    page.keyboard.press("Space")
    require(page.locator("#options .locked").count() == 1, "First tap did not hold")
    page.clock.fast_forward(1300)
    require(page.locator("#options .locked").count() == 0, "Single tap did not expire")
    read_panel(page, "Pip", "")
    page.keyboard.press("Space")
    page.clock.fast_forward(420)
    page.keyboard.press("Space")
    read_panel(page, "Pip", "1")
    page.clock.fast_forward(3500)
    page.keyboard.press("Enter")
    read_panel(page, "Pip", "12")


def handoff(page, uri, stories):
    root = "https://blinkpress-studio.pairedravioli32.chatgpt.site/#story/pip/"
    # Extra local query fields must never be copied into a link or a filename.
    page.goto(uri + "?test=private#story/pip/22")
    page.locator("#recap").click()
    require(tuple(page.locator("#readList p").all_text_contents()) == stories["Pip", "22"],
            "Reader did not describe all three received panels")
    page.keyboard.press("Escape")
    page.locator("#options .pick").nth(0).click()
    page.locator("#pass").click()
    for key, code in [("complete", "221"), ("invite", "22")]:
        page.locator("#" + key).click()
        field = page.locator("#letterLink")
        require(field.input_value() == root + code, "Unexpected story link")
        require(page.locator("#card").is_visible(), "No postcard preview")
        with page.expect_download() as pending:
            page.locator("#downloadCard").click()
        download = pending.value
        require(download.suggested_filename == f"Blinkpress-Postcard-pip-{code}.png", "Postcard filename")
        data = download.path().read_bytes()
        require(data.startswith(PNG) and struct.unpack(">II", data[16:24]) == (1800, 1200),
                "Unexpected postcard format")
        download.delete()
    page.keyboard.press("Escape")
    page.locator("#restorePage").click()
    require(read_panel(page, "Pip", "22") == stories["Pip", "22"], "Lost the original story")


def links(page, uri, stories):
    # Cover every handoff and completed print with the same independent input
    # paths that the pointer checks traversed. Compare the actual story text.
    cases = [(f"#story/{hero.lower()}/{digits}", hero, digits)
             for hero, digits in stories if digits]
    require(len(cases) == 117, "Missing a handoff or a full print")
    for fragment, hero, digits in cases + [
        ("?ending=22#play", "Pip", "22"),
        ("#story/pip/40", "Pip", ""),
        ("#story/pip/2223", "Pip", ""),
        ("#story/unknown/1", "Pip", ""),
        ("#story/pip/1%3Cinput%20id%3Dbadnode%3E", "Pip", ""),
    ]:
        # A recipient opens a new document and has no saved choices.
        page.goto("about:blank")
        page.goto(uri + fragment)
        require(read_panel(page, hero, digits) == stories[hero, digits], f"Wrong story at {fragment}")
        require(page.locator("#badnode").count() == 0, "Fragment inserted markup")
        require(page.evaluate("document.documentElement.scrollWidth <= window.innerWidth"),
                f"Link overflows on a narrow screen at {fragment}")
    print("117 handoffs and prints, the original ending link and four invalid fragments checked", flush=True)


def main():
    parser = argparse.ArgumentParser(description="Offline functional checks for Blinkpress Studio.")
    parser.add_argument("file", type=Path, nargs="?", default=Path(__file__).with_name("Blinkpress-Studio.html"))
    uri = parser.parse_args().file.resolve(strict=True).as_uri()
    errors, stories = [], {}
    with sync_playwright() as pw:
        browser = pw.chromium.launch(executable_path=os.getenv("CHROMIUM"))
        context = browser.new_context(offline=True, reduced_motion="reduce", service_workers="block")
        page = context.new_page()
        page.on("pageerror", lambda error: errors.append(str(error)))
        page.on("request", lambda r: errors.append("External request") if r.url.startswith(("http:", "https:")) else None)
        page.goto(uri)
        for hero in HEROES:
            page.locator("#worlds button", has_text=hero).click()
            walk(page, hero, "", stories)
            prints = {text for (h, d), text in stories.items() if h == hero and len(d) == 3}
            require(len(prints) == 27 and len({s[-1] for s in prints}) == 9, f"Repeated route or ending in {hero}")
            print(f"{hero}: 27 distinct stories, 9 endings, undo and one PNG checked", flush=True)
        narrow(page, stories)
        print("Enter, arrow, Backspace, 320 px viewport and reduced motion checked", flush=True)
        links(page, uri, stories)
        handoff(page, uri, stories)
        switches(page, uri)
        require(not errors, str(errors))
        print(f"Reader, two postcards, restore, hold expiry, pair and scan checked. Chromium {browser.version} offline.")
        context.close()
        browser.close()


if __name__ == "__main__":
    main()
