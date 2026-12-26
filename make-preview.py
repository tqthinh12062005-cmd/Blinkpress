"""Reproduce the short simulated walkthrough of Blinkpress-Living.html.
Run from the repo root, Python with Playwright, Chromium and FFmpeg with libx264.
Only the offline preview is rendered. No SDK, account, personal data or camera.
"""
from pathlib import Path
import os, subprocess as sp,sys
from playwright.sync_api import sync_playwright
root=Path(sys.argv[1]) if len(sys.argv)>1 else Path(__file__).parent
src=(root/'Blinkpress-Living.html').resolve().as_uri()
out=root/'Living-Comics-Preview.mp4'
with sync_playwright() as pw:
 b=pw.chromium.launch(executable_path=os.environ.get('CHROMIUM'))
 p=b.new_page(viewport={'width':1280,'height':720},offline=True)
 p.clock.install(time=1700000000000)
 p.clock.pause_at(1700000001000)
 p.goto(src)
 p.evaluate('document.fonts.ready')
 p.clock.run_for(50)
 # Keep the 16:9 crop on the printed scene and its controls, no browser chrome.
 assert p.locator('.tabs').bounding_box()['y']+51<720
 assert p.locator('.stamp').is_visible()
 pipe=sp.Popen(['ffmpeg','-y','-nostdin','-loglevel','error','-f','image2pipe','-vcodec','mjpeg','-framerate','16','-i','-','-an','-c:v','libx264','-threads','3','-pix_fmt','yuv420p','-preset','fast','-crf','18','-movflags','+faststart',str(out)],stdin=sp.PIPE)
 try:
  p.locator('.tabs button').first.evaluate('e=>e.click()')
  for f in range(288):
   if f in (39,47,128,136,205,213):p.keyboard.press('Space')
   if f in [70,160,240]:
    v={70:[21,102],160:[14,60],240:[11,76]}[f]
    p.evaluate('''v=>['breaths','pulses'].forEach((id,i)=>{let e=document.getElementById(id); e.value=v[i];e.dispatchEvent(new Event('input'))})''',v)
   p.clock.run_for(62+f%2)
   if f in (0,48,137,214):
    assert p.locator("#index").inner_text().strip().endswith({0:"01",48:"02",137:"03",214:"04"}[f]+" / 04")
    print(f,p.locator('#index').inner_text(),flush=True)
   if f==102: p.screenshot(path=str(root/'Living-Comics-Preview.jpg'),quality=94)
   pipe.stdin.write(p.screenshot(type='jpeg',quality=95))
  assert '04 / 04' in p.locator('#index').inner_text()
 finally:
  pipe.stdin.close();assert pipe.wait()==0
  b.close()
