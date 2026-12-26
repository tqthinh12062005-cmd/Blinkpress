"""Regression checks for Living Comics' canvas renderer. Run beside art.js.

    python -m pip install playwright
    python -m playwright install chromium
    python check-art.py [path/to/art.js]

Set CHROMIUM to use a local executable. The test supplies artificial poses,
requires no SDK or account and neither opens a camera nor writes images.
"""

import argparse
import os
from pathlib import Path

from playwright.sync_api import sync_playwright


CHECK = r"""() => {
  const canvas = document.createElement('canvas');
  canvas.width = 390;
  canvas.height = 260;
  const context = canvas.getContext('2d', {alpha: false, willReadFrequently: true});
  const pixels = (route, pose) => {
    NightPost.draw(canvas, route, pose);
    return new Uint32Array(context.getImageData(0, 0, canvas.width, canvas.height).data.buffer);
  };
  const delta = (a, b) => {
    let changed = 0;
    for (let i = 0; i < a.length; i++) if (a[i] !== b[i]) changed++;
    return changed;
  };
  function check(ok, route, issue) {
    if (!ok) throw new Error('Choices [' + route.join(',') + '] ' + issue);
  }

  // One opening, three transport choices, nine gifts and 27 finished pages.
  const routes = [[]];
  for (const route of routes) {
    if (route.length < 3) for (const i of [0, 1, 2]) routes.push([...route, i]);
  }
  check(routes.length === 40, [], 'incomplete route enumeration');
  const minChanged = {breath: Infinity, drift: Infinity, glow: Infinity};
  const neutral = {breath: 0, drift: 0, glow: 0};
  const invalid = {breath: NaN, drift: 'missing', glow: Infinity};
  const active = {breath: 1, drift: -1, glow: 0.8};
  for (const route of routes) {
    const base = pixels(route);
    for (const pose of [neutral, invalid, {}]) {
      check(!delta(base, pixels(route, pose)), route, 'missing or neutral input changes the print');
    }
    for (const channel of Object.keys(minChanged)) {
      const count = delta(base, pixels(route, {[channel]: 1}));
      check(count >= 64, route, channel + ' changed only ' + count + ' pixels');
      minChanged[channel] = Math.min(minChanged[channel], count);
    }
    const index = route.length;
    const panel = pixels(route, index);
    check(!delta(panel, pixels(route, {panel: index})), route, 'numeric panel API differs');
    const difference = delta(base, panel);
    check(index === 3 ? difference > 0 : difference === 0, route, 'wrong panel or sheet');
    const animated = pixels(route, {...active, panel: index});
    check(delta(animated, panel) >= 64, route, 'forced panel does not animate');
    check(!delta(base, pixels(route)), route, 'pose leaked into subsequent default draw');
  }
  // Compare actual print-size PNGs within this browser rather than keeping
  // fixtures that would vary with platform font rendering and PNG encoders.
  canvas.width = 2880;
  canvas.height = 1920;
  const route = [1, 1, 0];
  NightPost.draw(canvas, route);
  const original = canvas.toDataURL('image/png');
  check(original.startsWith('data:image/png;base64,'), route, 'print export failed');
  NightPost.draw(canvas, route, active);
  NightPost.draw(canvas, route);
  check(canvas.toDataURL('image/png') === original, route, 'print changed after animation');
  return {states: routes.length, minChanged};
}"""


def main():
    parser = argparse.ArgumentParser(description="Exercise the Living Comics renderer offline.")
    parser.add_argument("file", type=Path, nargs="?", default=Path(__file__).with_name("art.js"))
    script = parser.parse_args().file.read_text(encoding="utf-8")
    errors = []
    with sync_playwright() as pw:
        browser = pw.chromium.launch(executable_path=os.getenv("CHROMIUM"))
        context = browser.new_context(offline=True, service_workers="block")
        page = context.new_page()
        page.on("pageerror", lambda e: errors.append(str(e)))
        page.on("request", lambda r: errors.append("External request")
                if r.url.startswith(("https:", "http:")) else None)
        page.add_script_tag(content=script)
        result = page.evaluate(CHECK)
        version = browser.version
        browser.close()
    if errors:
        raise AssertionError(errors)
    print(f"Chromium {version} offline. {result['states']} states passed.")
    print("Minimum changed pixels per isolated channel at 390 × 260", result["minChanged"])
    print("Default artwork, numeric panels and 2880 × 1920 print after motion passed.")


if __name__ == "__main__":
    main()
