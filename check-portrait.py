"""Offline measurement of the animated fictional portrait. No camera or SDK session."""
import base64
import json
import os
from pathlib import Path
from playwright.sync_api import sync_playwright

root = Path(__file__).resolve().parent
with sync_playwright() as p:
    browser = p.chromium.launch(executable_path=os.environ.get('CHROMIUM'),
                                args=['--disable-background-networking', '--disable-sync'])
    try:
        page = browser.new_page(offline=True, permissions=[], service_workers='block')
        page.goto((root / 'Blinkpress-Local.html').as_uri())
        code = (root / 'portrait.js').read_text()
        data = base64.b64encode((root / 'portrait-frames.png').read_bytes()).decode()
        result = page.evaluate('async (src) => {\n' + code + '\nreturn await measurePortrait(src);}', 'data:image/png;base64,' + data)
    finally:
        browser.close()
rows = result['rows']
print('Simulated portrait | MediaPipe |', len(rows), 'samples')
print('Pulse times in ms', [r['at'] for r in rows if r['closed']])
reference = json.loads((root / 'portrait-trace.json').read_text())
if rows != reference:
    raise SystemExit('The pulse trace differs. Check model and browser versions.')
print('All frames match. Run node portrait-check.cjs for the separate message test.')
