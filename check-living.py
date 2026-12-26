"""Offline, synthetic preview checks. Install Playwright and Chromium as in VALIDATION.md."""
import os, sys
from pathlib import Path
from playwright.sync_api import sync_playwright
root=Path(sys.argv[1]) if len(sys.argv)>1 else Path(__file__).parent
url=(root.resolve()/'Blinkpress-Living.html').as_uri()
with sync_playwright() as pw:
 b=pw.chromium.launch(executable_path=os.environ.get('CHROMIUM'))
 errors=[];requests=[]
 for w,h in [(1320,830),(320,745),(390,844),(840,980),(1024,768)]:
  p=b.new_page(viewport=dict(width=w,height=h),offline=True,reduced_motion='reduce' if w==320 else 'no-preference')
  p.on('pageerror',lambda e:errors.append(str(e)))
  p.on('request',lambda r:requests.append(r.url) if r.url.startswith('http') else None)
  p.goto(url)
  p.evaluate('document.fonts.ready')
  assert p.evaluate('document.documentElement.scrollWidth')==w
  assert 'Simulated' in p.locator('.stamp').inner_text() or 'SIMULATED' in p.locator('.stamp').inner_text()
  if os.environ.get('CHECK_SCREEN'):p.screenshot(path='living/L'+str(w)+'.png',full_page=True)
  ctx=lambda: p.locator('#plate').evaluate('e=>e.toDataURL()')
  a=ctx();p.wait_for_timeout(300);assert (ctx()==a)==(w==320)
  if w!=320:p.locator('#pause').click()
  a=ctx();p.wait_for_timeout(160);assert ctx()==a
  for n,out,amount in [('pulses','bpm','144'),('breaths','rate','30')]:
   p.locator('#'+n).press('End')
   assert amount in p.locator('#'+out).inner_text()
  p.locator('#cut').click()
  assert p.locator('#breaths').is_disabled() and p.locator('#bpm').inner_text()=='—'
  p.locator('#switch').click();p.wait_for_timeout(240);p.locator('#switch').click()
  assert '03' in p.locator('#index').inner_text()
  p.keyboard.press('Space');p.wait_for_timeout(250);p.keyboard.press('Space')
  assert '04' in p.locator('#index').inner_text()
  if w==320:
   p.keyboard.press('Space');p.wait_for_timeout(1590)
   assert 'expired' in p.locator('#note').inner_text()
  p.locator('#cut').click()
  p.locator('#reset').click()
  assert '02' in p.locator('#index').inner_text() and '72' in p.locator('#bpm').inner_text()
  p.locator('.tabs button').first.click()
  assert '01' in p.locator('#index').inner_text()
  assert not errors,(errors,requests)
  assert not requests,requests
  print(w,'OK',flush=True)
  p.close()
 b.close()
