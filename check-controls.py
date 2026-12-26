"""Offline keyboard and postcard checks for the two web editions.

Install Python 3.10+, Playwright 1.45+ and its Chromium browser.
Run python check-controls.py from a checkout. CHROMIUM can point to
an existing Chromium executable. Optional argument: a static web root.
No account, camera, SDK or external requests are needed.
"""
import argparse
import os
from pathlib import Path

from playwright.sync_api import expect, sync_playwright

BASE = "https://blinkpress-studio.pairedravioli32.chatgpt.site/#story/pip/"


def living(page, url):
    page.goto(url)
    # Native controls must retain their shortcuts until activated.
    page.locator("#pulses").press("ArrowRight")
    expect(page.locator("#bpm")).to_have_text("73 bpm")
    for key, connected, panel in [("Enter", False, "03"), ("Space", True, "04")]:
        page.locator("#cut").press(key)
        expect(page.locator("#switch")).to_be_focused()
        expect(page.locator("#breaths")).to_be_enabled(enabled=connected)
        page.keyboard.press("Space")
        expect(page.locator("#switch")).to_have_attribute("aria-pressed", "true")
        page.clock.fast_forward(450)
        page.keyboard.press("Space")
        expect(page.locator("#index")).to_have_text(f"Panel {panel} / 04")
        expect(page.locator("#breaths")).to_be_enabled(enabled=connected)
    page.locator("#reset").press("Enter")
    expect(page.locator("#switch")).to_be_focused()
    expect(page.locator("#index")).to_have_text("Panel 02 / 04")
    print("Living Comics passed keyboard disconnect, reconnect and page turn checks.")


def studio(page, url):
    page.goto(url)
    press = page.keyboard.press
    page.locator("#tune").press("Enter")
    page.locator("#cycle").press("Home")
    expect(page.locator("#cycle")).to_have_value("1500")
    page.locator("#apply").press("Enter")
    expect(page.locator("#question")).to_be_focused()
    # The first option is Sailboat. Let the scan reach Balloon.
    page.clock.fast_forward(1600)
    expect(page.locator(".pick.current b")).to_have_text("Balloon")
    press("Enter")
    expect(page.locator("#modal")).not_to_be_visible()
    expect(page.locator("#progress")).to_have_text("Choice 02 / 03")
    press("Space")
    expect(page.locator(".pick.locked b")).to_have_text("A song")
    page.clock.fast_forward(450)
    press("Space")
    expect(page.locator("#progress")).to_have_text("Choice 03 / 03")
    press("Backspace")
    expect(page.locator("#question")).to_be_focused()
    expect(page.locator("#progress")).to_have_text("Choice 02 / 03")
    press("ArrowRight")
    press("Enter")
    press("3")
    expect(page.locator("#progress")).to_have_text("Print 223")
    print("Studio passed Apply, timed skip, Enter, Space pair, Undo and alternate branch checks.")


def sharing(page, url):
    def verify(code):
        expect(page.locator("#letterLink")).to_have_value(BASE + code)
        expect(page.locator("#downloadCard")).to_be_enabled()
        expect(page.locator("#card")).to_be_visible()
        if page.locator("#complete").count():
            active = "#complete" if len(code) == 3 else "#invite"
            expect(page.locator(active)).to_have_attribute("aria-pressed", "true")

    for source in ("new", "continued", "received"):
        if source != "new":
            code = "22" if source == "continued" else "223"
            page.goto(url + "?local=discard#story/pip/" + code)
            if source == "continued":
                page.locator("#pass").press("Enter")
                verify("22")
                page.keyboard.press("Escape")
                page.locator(".pick").nth(2).press("Enter")
        page.locator("#pass").press("Enter")
        verify("223")
        page.locator("#invite").press("Enter")
        verify("22")
        page.locator("#complete").press("Enter")
        verify("223")
        page.keyboard.press("Escape")
        expect(page.locator("#progress")).to_have_text("Print 223")
        print(f"Postcard from {source} story passed full, invitation and full again.")


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("web_root", nargs="?", type=Path)
    root = parser.parse_args().web_root
    offline = Path(__file__).resolve().parent
    studio_file = root / "index.html" if root else offline / "Blinkpress-Studio.html"
    living_file = root / "living/index.html" if root else offline / "Blinkpress-Living.html"
    problems = []
    with sync_playwright() as pw:
        browser = pw.chromium.launch(executable_path=os.getenv("CHROMIUM"))
        page = browser.new_page(offline=True, service_workers="block")
        page.on("pageerror", lambda exc: problems.append(str(exc)))
        page.on("request", lambda req: problems.append("Network request")
                if req.url.startswith(("http:", "https:")) else None)
        page.clock.install(time="2026-01-01T00:00:00Z")
        page.clock.pause_at("2026-01-01T00:00:05Z")
        living(page, living_file.resolve(strict=True).as_uri())
        url = studio_file.resolve(strict=True).as_uri()
        studio(page, url)
        sharing(page, url)
        if problems:
            raise AssertionError(problems)
        print(f"All checks passed offline in Chromium {browser.version}.")
        browser.close()


if __name__ == "__main__":
    main()
