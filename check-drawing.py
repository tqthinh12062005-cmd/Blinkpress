"""Check a synthetic drawing on a local CPU. No webcam, account, network or SDK session."""
import json
import os
from pathlib import Path
from playwright.sync_api import sync_playwright

root = Path(__file__).resolve().parent
# Requires Playwright and Chromium. Optional CHROMIUM selects an installed executable.
with sync_playwright() as p:
    browser = p.chromium.launch(executable_path=os.environ.get('CHROMIUM'),
                               args=['--disable-background-networking', '--disable-sync'])
    try:
        page = browser.new_page(offline=True, permissions=[], service_workers='block')
        page.goto((root/'Blinkpress-Local.html').as_uri())
        result = page.evaluate('async () => {\n' + (root/'drawn-face.js').read_text() +
                               '\nreturn await measureDrawing();}')
    finally:
        browser.close()
rows = result['rows']
print('Drawing only | MediaPipe |', len(rows), 'samples')
print('Pulse times in ms', [row['at'] for row in rows if row['closed']])
saved = json.loads((root/'synthetic-frames.json').read_text())
if rows != saved:
    raise SystemExit('The model output differs from the bundled trace. Check model and browser versions.')
print('All frames match. Run node trace-check.cjs for the separate message test.')
