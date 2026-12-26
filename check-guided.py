"""Offline, controlled browser tests for the desktop recorder.

Run python check-guided.py from a checkout with Python 3.10+, Playwright
and Chromium installed, and ffprobe on PATH. CHROMIUM may point to an
existing executable. Optional --studio points to an extracted studio folder.
To run a subset, append names such as alternate source_gap delivery_gap frozen.

This checks real UI and recording logic on a loopback test server with
synthetic events. No camera, account, SDK service or actual biometric data.
Do not use the temporary test downloads as evidence of a physical recording.
"""
import argparse
import shutil
from contextlib import contextmanager
from pathlib import Path
import http.server, json, math, os, re, subprocess, threading, time
from playwright.sync_api import sync_playwright, expect

ROOT = Path(__file__).resolve().parent
FILES = set('index.html app.js timing.js style.css recorder.js input.js motion.js art.js webm.js'.split())
LIMITED='[CHECK-LIMITED] Close busy apps.'
LOW_FPS='[SDK-14 / RUN] Frame rate stayed too low.'
CAMERA_ERROR='[SDK-7 / START] Check camera permission for desktop apps.'
MISMATCH='[CHECK-SELECTION]'
TIERS={'trio':3, 'duo':2, 'full_only':3, 'skipped_check':3, 'floor_limited':3}
REFUSE={'full_only','skipped_check','floor_limited'}
FAULTS={'source_gap', 'delivery_gap', 'frozen'}
DEFAULT_ROUTE = 'Balloon → A flower → The whale'
OTHER_ROUTE = 'Night train → A song → The town'


class Inputs:
    def __init__(self, login, name):
        self.login = login
        self.name = name
        self.capture_requested = threading.Event()
        self.checked = threading.Event()
        self.released = threading.Event()
        self.permit_error = threading.Event()
        self.closed = threading.Event()
        self.posts = []
        self.phase = 'blink'
        self.pair = threading.Event()
        self.drop = threading.Event()
        self.started = False
        self.downloads = []
        self.inputs = TIERS.get(name,4)
        self.tier_sent = {n:threading.Event() for n in (3,2)}
        self.tier_next = {n:threading.Event() for n in (3,2)}
    def push_pair(self):
        self.pair.set()

class Handler(http.server.BaseHTTPRequestHandler):
    def log_message(self, *args):
        pass
    def do_GET(self):
        if self.headers.get('Host') != origin.split('//')[1]:
            return self.send_error(403)
        f = self.path.split('?')[0].strip('/') or 'index.html'
        if f not in FILES:
            return self.send_error(404)
        self.send_response(200)
        self.send_header('Content-Type',{'html':'text/html','js':'text/javascript','css':'text/css'}[f.split('.')[-1]]+'; charset=utf-8')
        self.send_header('Content-Security-Policy',"default-src 'self'; frame-ancestors 'none'; base-uri 'none'; form-action 'none'; img-src 'self' data: blob:; media-src 'self' blob:; object-src 'none'")
        self.send_header('Permissions-Policy','camera=(), microphone=(), geolocation=()')
        self.end_headers()
        self.wfile.write((ROOT/f).read_bytes())
    def do_POST(self):
        if self.headers.get('Host') != origin.split('//')[1] or self.headers.get('Origin') != origin:
            return self.send_error(403)
        if self.path not in {'/quick/state','/quick/start','/stop','/capture','/lease'}:
            return self.send_error(404)
        sim = self.server.sim
        data = json.loads(self.rfile.read(int(self.headers.get('Content-Length',0))))
        sim.posts.append((self.path,data))
        self.send_response(200)
        if self.path != '/capture':
            self.send_header('Content-Type','application/json')
            self.end_headers()
            if self.path == '/stop': sim.closed.set()
            self.wfile.write(json.dumps({
                '/quick/state':{'mode':'empty' if sim.login else 'configured'},
                '/quick/start':{'proof':'mock-only','redirect':'/?quick=1&result=resume' if sim.login else None}
            }.get(self.path,{})).encode())
            return
        sim.capture_requested.set()
        self.send_header('Content-Type','application/x-ndjson; charset=utf-8')
        self.end_headers()
        def send(**args):
            self.wfile.write((json.dumps(args)+'\n').encode())
            self.wfile.flush()
        try:
            send(type='session',id='controlled-test')
            if data.get('living'):
                send(type='device',state='checking')
                sim.checked.set()
                if not sim.released.wait(12) or sim.closed.is_set(): return
                if sim.name=='limited':
                    send(type='error', message=LIMITED)
                    return
                if sim.inputs < 4:
                    # Limited is internal to the mock worker. It checks the next
                    # tier before releasing one actual input stream.
                    if sim.name!='skipped_check':
                        for target_inputs in range(3,sim.inputs-1,-1):
                            send(type='device',state='checking',inputs=target_inputs)
                            sim.tier_sent[target_inputs].set()
                            if not sim.tier_next[target_inputs].wait(12) or sim.closed.is_set(): return
                    if sim.name=='floor_limited':
                        send(type='error',message=LIMITED)
                        return
                    send(type='device',state='ready',inputs=sim.inputs)
                    if sim.name in REFUSE:
                        sim.closed.wait(12)
                        return
                else:
                    send(type='device',state='inconclusive' if sim.name.startswith('inconclusive') else 'ready')
            if sim.name=='inconclusive_timeout':
                # The capacity assessment alone must not provide any inputs.
                sim.closed.wait(12)
                return
            if sim.name=='inconclusive_error':
                if not sim.permit_error.wait(12) or sim.closed.wait(.25): return
                send(type='error',message=CAMERA_ERROR)
                return
            send(type='status',ok=True)
            if sim.name=='lowfps':
                if not sim.permit_error.wait(12) or sim.closed.wait(.42): return
                send(type='error',message=LOW_FPS)
                return
            start = time.monotonic()
            target = -1000
            seen = {}
            pairs = 0
            for i in range(1800):
                if sim.closed.wait(max(0,start+i*.05-time.monotonic())): break
                if sim.drop.is_set():
                    sim.drop.clear()
                    send(type='status',ok=False,message='Check framing.')
                    if sim.closed.wait(.18): break
                    send(type='status',ok=True)
                at = 1000 + 50*i
                if sim.pair.is_set():
                    target = i+1
                    pairs += 1
                    sim.pair.clear()
                # In the final second, challenge the app's local arrival
                # clock and SDK source clock independently. No explicit
                # tracking-loss message is sent before this interruption.
                if pairs == 3 and i - target >= 15:
                    if sim.name == 'delivery_gap' and i - target == 15:
                        if sim.closed.wait(1.02): return
                    if sim.name == 'source_gap': at += 590
                    if sim.name == 'frozen': continue
                send(type='sample',at=at,closed=(i-target in (0,10)))
                sim.started = True
                if not data.get('living'): continue
                phase = sim.phase
                for kind,val in [('breath',math.sin(i*.07)),('rate',17.4),('pulse',71.7)]:
                    if (kind=='breath' and sim.inputs < 4) or (kind=='rate' and sim.inputs < 3): continue
                    state = ('accepted' if phase=='joined' or phase=='weak' and kind!='pulse'
                        else 'weak' if phase=='weak' else 'unstable' if phase=='timeout' else None)
                    if state and state != seen.get(kind):
                        send(type='check',kind=kind,state=state)
                        seen[kind] = state
                    if state=='accepted' and (kind=='breath' or i%8==0):
                        send(type='rhythm',kind=kind,value=val,at=at)
        except (BrokenPipeError,ConnectionResetError):
            pass

def assert_event(p,event):
    # Let the intercepted browser requests advance while the HTTP handler
    # waits in its own thread. A direct threading.Event.wait blocks routing.
    for _ in range(60):
        if event.is_set(): return
        p.wait_for_timeout(50)
    assert event.is_set()

@contextmanager
def session(name,living=True,login=False,reduced=False,minimum=3):
    sim = srv.sim = Inputs(login,name)
    ctx = browser.new_context(accept_downloads=True,viewport={'width':1304,'height':618},reduced_motion='reduce' if reduced else 'no-preference',service_workers='block')
    p = ctx.new_page()
    errors = []
    ctx.route('**/*',lambda r: r.continue_() if r.request.url.startswith((origin+'/','blob:'+origin+'/')) else (errors.append('outside request'), r.abort()))
    p.on('pageerror', lambda exc:errors.append(exc.stack or str(exc)))
    p.on('download', lambda download:sim.downloads.append(download.suggested_filename))
    p.set_default_timeout(8000)
    p.add_init_script("""{
      window.writes=[];
      Object.defineProperty(navigator,'clipboard',{value:{writeText:async value=>{window.writes.push(value)}}});
    }""")
    if name in ('timeout','device_timeout','inconclusive_timeout','inconclusive_missing'):
        # Advance only the local guide timeout. Source timestamps are left unchanged.
        p.add_init_script("""{
          const raf = window.requestAnimationFrame.bind(window), now = performance.now.bind(performance);
          window.offset=0;
          window.requestAnimationFrame = cb => raf(t => cb(t+window.offset));
          performance.now = () => now()+window.offset;
        }""")
    try:
        p.goto(origin+'/?quick=1')
        expect(p.locator('#quick')).to_be_visible()
        expect(p.locator('#quickLiving')).not_to_be_checked()
        scan = p.locator('#quickSpeed')
        expect(scan).to_be_enabled()
        expect(scan).to_have_value('3200')
        presets = scan.locator('option').evaluate_all('a => a.map(o=>o.value)')
        assert presets == ['2000', '3200', '5000', '8000'], presets
        pace = '2000' if name == 'alternate' else '3200'
        if name == 'alternate':
            scan.select_option(pace)
        if living:
            p.check('#quickLiving')
            selector=p.locator('#quickMinimum')
            expect(selector).to_be_enabled()
            expect(selector).to_have_value('3')
            assert set(selector.locator('option').evaluate_all('a => a.map(o=>o.value)'))=={'4','3','2'}
            if minimum!=3: selector.select_option(str(minimum))
        if login:
            expect(p.locator('#quickStart')).to_be_disabled()
            p.check('#quickAgree')
        expect(p.locator('#quickStart')).to_be_enabled()
        p.click('#quickStart')
        if living:
            expect(p.locator('#checkHeading')).to_contain_text('Checking device')
            expect(p.locator('#checkHeading')).to_be_visible()
            assert_event(p,sim.checked)
            assert not sim.started and not sim.downloads
            assert 'REC' not in p.locator('#source').inner_text()
            if name in ('timeout','inconclusive_timeout'): p.evaluate('window.offset=18000')
            if name not in ('limited','cancel','device_timeout') and name not in REFUSE:
                sim.released.set()
                if sim.inputs<4:
                    for cur in range(3,sim.inputs-1,-1):
                        assert_event(p,sim.tier_sent[cur])
                        p.wait_for_timeout(275)
                        assert not sim.started and not sim.downloads
                        expect(p.locator('#preflight')).to_be_visible()
                        expect(p.locator('#coachStatus')).to_contain_text('WAIT')
                        assert 'REC' not in p.locator('#source').inner_text()
                        sim.tier_next[cur].set()
                expect(p.locator('#checkHeading')).not_to_contain_text('Checking device')
        if name not in ('limited','cancel','device_timeout'):
            expect(p.locator('#coachStatus')).to_contain_text('WAIT')
        # Blink-only mode can show WAIT before the request reaches the server.
        assert_event(p, sim.capture_requested)
        assert [v['living'] for a,v in sim.posts if a in ['/quick/start','/capture']]==[living,living]
        for path,payload in sim.posts:
            if path not in ('/quick/start','/capture'): continue
            if living:
                assert type(payload.get('minimum')) is int and payload['minimum']==minimum,(path,payload)
            else: assert 'minimum' not in payload
        assert not p.evaluate('sessionStorage.length')
        expect(p.locator('#speed')).to_have_value(pace)
        expect(scan).to_have_value(pace)
        if living:
            expect(p.locator('#motionBar')).to_be_visible()
            if name.startswith('inconclusive'):
                expect(p.locator('#capacityNote')).to_be_visible()
                expect(p.locator('#capacityNote')).to_contain_text(re.compile('inconclusive',re.I))
                assert 'passed' not in p.locator('#preflight').inner_text().lower()
                assert 'REC' not in p.locator('#source').inner_text()
                assert not sim.downloads
        else:
            expect(p.locator('#motionBar')).to_be_hidden()
        yield p,sim
        assert not errors, errors
        print(name, 'PASS (controlled input)', flush=True)
    except Exception:
        print('FAIL',name,errors,p.locator('body').inner_text()[-1600:],[path for path,v in sim.posts][:8],flush=True)
        raise
    finally:
        sim.closed.set()
        sim.released.set()
        for release in sim.tier_next.values(): release.set()
        sim.permit_error.set()
        ctx.close()

def waiting(p,sim):
    assert 'WAIT' in p.locator('#coachStatus').inner_text()
    assert 'REC' not in p.locator('#source').inner_text()
    assert not sim.downloads
    assert sim.started and not sim.closed.is_set()
    print('Waiting:',p.locator('#coachLine').inner_text(),p.locator('#coachNote').inner_text(),' / ',p.locator('#motionBar').inner_text().replace('\n',' '),flush=True)

def started(p):
    expect(p.locator('#coachStatus')).to_have_text('REC  0 / 3')
    expect(p.locator('#coachLine')).to_contain_text('Blink twice for Balloon')

def guided_pair(p, sim, choice, total):
    prompt = ('Undo last panel is highlighted' if choice == 'Undo last panel'
              else 'Blink twice for ' + choice)
    expect(p.locator('#coachLine')).to_have_text(prompt, timeout=11000)
    expect(p.locator('#options [aria-current=true] span')).to_have_text(choice)
    p.wait_for_timeout(135)
    sim.push_pair()
    expect(p.locator('#coachLine')).to_have_text('Blink again for ' + choice)
    expect(p.locator('#coachStatus')).to_have_text(f'REC  {total} / 3')


def alternate_route(p, sim):
    # A real-time test of the shipping scanner. Only the fixture stream
    # can commit choices. No time acceleration or direct choice clicks.
    expect(p.locator('#takeClock')).to_be_visible()
    expect(p.locator('#options button').first).to_be_disabled()
    expect(p.locator('#coachLine')).to_have_text('Blink twice for Balloon')
    guided_pair(p, sim, 'Night train', 1)
    expect(p.locator('#coachLine')).to_have_text('Blink twice for A flower')
    guided_pair(p, sim, 'A letter', 2)
    for choice in ('The whale', 'The forest', 'The town'):
        expect(p.locator('#coachLine')).to_have_text('Blink twice for ' + choice)
        expect(p.locator('#coachStatus')).to_have_text('REC  2 / 3')
    guided_pair(p, sim, 'Undo last panel', 1)
    expect(p.locator('#number')).to_have_text('Choice 02 / 03')
    expect(p.locator('#coachLine')).to_have_text('Blink twice for A flower')
    guided_pair(p, sim, 'A song', 2)
    expect(p.locator('#coachLine')).to_have_text('Blink twice for The whale')
    guided_pair(p, sim, 'The town', 3)
    expect(p.locator('#number')).to_have_text('Print 313 / 27 stories')
    expect(p.locator('#takeClock')).to_be_hidden()


def review_links(p):
    # Compare the two distinct URLs without visiting either. The
    # clipboard is intercepted for this browser context only.
    story = 'https://blinkpress-studio.pairedravioli32.chatgpt.site/#story/pip/313'
    expect(p.locator('#takePass .passRoute')).to_have_text(OTHER_ROUTE)
    p.click('#takePass summary')
    expect(p.locator('#takePass .qrRoute')).to_have_text(OTHER_ROUTE)
    expect(p.locator('#takePass .qrPrompt')).to_have_text('Read the whole comic')
    assert p.evaluate('window.writes') == []
    p.click('#takePass .invite')
    expect(p.locator('#takePass .qrRoute')).to_have_text('Night train → A song → ?')
    expect(p.locator('#takePass .qrPrompt')).to_have_text('Finish this comic')
    p.click('#takePass .copyStory')
    expect(p.locator('#takePass .qrRoute')).to_have_text(OTHER_ROUTE)
    assert p.evaluate('window.writes') == [story[:-1], story]


def finish(p, sim, living):
    alternate = sim.name == 'alternate'
    with p.expect_download(timeout=70000 if alternate else 24000) as download:
        if alternate:
            alternate_route(p, sim)
        else:
            for total, choice in enumerate(['Balloon', 'A flower', 'The whale'], 1):
                guided_pair(p, sim, choice, total)
        expect(p.locator('#coachLine')).to_contain_text('Story complete')
    d = download.value
    expect(p.locator('#takeReview')).to_be_visible()
    expect(p.locator('#routeTaken')).to_have_text(OTHER_ROUTE if alternate else DEFAULT_ROUTE)
    if sim.name in FAULTS:
        assert d.suggested_filename.startswith('Blinkpress-Partial-'), d.suggested_filename
        expect(p.locator('#takeTitle')).to_have_text('3/3 choices · Partial video')
        expect(p.locator('#takeDetails')).to_contain_text('The signal paused during the one-second ending check')
        expect(p.locator('#shareTake')).to_be_hidden()
    else:
        assert d.suggested_filename.startswith('Blinkpress-Paired-'), d.suggested_filename
        expect(p.locator('#takeTitle')).to_have_text('3/3 choices recorded')
        expect(p.locator('#takeDetails')).to_contain_text(('10' if alternate else '6') + ' accepted blinks')
    if alternate:
        review_links(p)
        print('Skipped initial highlights. Undo verified. Print 313 checked.', flush=True)
    expect(p.locator('#motionBar')).to_be_hidden()
    assert not p.locator('#pulseReading').text_content()
    note = p.locator('#shareNote').inner_text()
    print('Review:',note,flush=True)
    assert ('Together' in note)==(living and sim.inputs==4)
    if living:
        tag={4:'Together',3:'Trio',2:'Duo'}[sim.inputs]
        overlap = re.search(tag+r' for ([0-9.]+) s', note)
        assert overlap and float(overlap[1]) > 0, note
        for other in {'Trio','Duo','Together'}-{tag}: assert other+' for' not in note
        if sim.inputs==3: assert re.search('chest motion off',note,re.I),note
        elif sim.inputs==2: assert re.search('chest motion and breathing rate off',note,re.I),note
    assert not re.search(r'\bbpm\b|breaths/min|\b17\.4\b|\b71\.7\b|mock-only|controlled-test',note,re.I)
    assert_event(p,sim.closed)
    info = json.loads(subprocess.check_output(['ffprobe','-v','error','-count_frames','-show_entries','stream=codec_name,codec_type,width,height,nb_read_frames:format=duration','-of','json',str(d.path())]))
    [s] = info['streams']
    assert (s['codec_name'],s['width'],s['height']) == ('vp8',1280,720) and int(s['nb_read_frames'])>0
    print('Decoder:',info,flush=True)
    d.delete()
    p.keyboard.press('Escape')
    p.click('#camera')
    expect(p.locator('#quickLiving')).not_to_be_checked()

def run_reduced(name,minimum):
    # Go through the sign-in redirect to verify a user's explicit selection
    # survives the round trip, but is never inferred from previous sessions.
    with session(name,login=True,minimum=minimum) as (p,sim):
        expect(p.locator('#check-blink')).to_have_text('Ready')
        expect(p.locator('#check-breath')).to_have_text('Off')
        if minimum==2: expect(p.locator('#check-rate')).to_have_text('Off')
        sim.push_pair()   # warm-up blinks must never count
        sim.phase='weak'
        p.wait_for_timeout(2550)
        waiting(p,sim)
        expect(p.locator('#check-pulse')).to_have_text('Low confidence')
        expect(p.locator('#check-breath')).to_have_text('Off')
        expect(p.locator('#check-rate')).to_have_text('Ready' if minimum==3 else 'Off')
        assert not re.search(r'\bbpm\b|breaths/min|\b17\.4\b|\b71\.7\b',p.locator('#motionBar').inner_text(),re.I)
        before=time.monotonic()
        sim.phase='joined'
        expect(p.locator('#check-pulse')).to_have_text('Ready')
        p.wait_for_timeout(950)
        waiting(p,sim)
        started(p)
        assert time.monotonic()-before>=1.97
        finish(p,sim,True)
        assert len(sim.downloads)==1
        for path in ('/quick/start','/capture'): assert sum(a==path for a,_ in sim.posts)==1
        p.check('#quickLiving')
        expect(p.locator('#quickMinimum')).to_have_value('3')

def trio(): run_reduced('trio',3)
def duo(): run_reduced('duo',2)

def full_only():
    with session('full_only',login=True,minimum=4) as (p,sim):
        sim.released.set()
        assert_event(p,sim.tier_sent[3])
        sim.tier_next[3].set()
        assert_error(p,sim,MISMATCH)

def skipped_check():
    with session('skipped_check',login=True,minimum=3) as (p,sim):
        sim.released.set()
        assert_error(p,sim,MISMATCH)

def floor_limited():
    with session('floor_limited',login=True) as (p,sim):
        sim.released.set()
        assert_event(p,sim.tier_sent[3])
        p.wait_for_timeout(225)
        assert not sim.started and not sim.downloads
        expect(p.locator('#preflight')).to_be_visible()
        sim.tier_next[3].set()
        assert_error(p,sim,LIMITED)

def joined():
    with session('joined',login=True) as (p,sim):
        p.wait_for_timeout(1300)
        sim.push_pair()
        p.wait_for_timeout(1200)
        waiting(p,sim)
        expect(p.locator('#check-pulse')).to_have_text('No sample yet')
        sim.phase='weak'
        p.wait_for_timeout(3300)
        waiting(p,sim)
        expect(p.locator('#check-pulse')).to_have_text('Low confidence')
        expect(p.locator('#check-rate')).to_have_text('Ready')
        expect(p.locator('#check-breath')).to_have_text('Ready')
        sim.phase='joined'
        p.wait_for_timeout(700)
        waiting(p,sim)
        started(p)
        finish(p,sim,True)

def blink():
    with session('blink',living=False) as (p,sim):
        started(p)
        finish(p,sim,False)

def alternate():
    with session('alternate', living=False, login=True) as (p, sim):
        started(p)
        finish(p, sim, False)


def interrupted_ending(name):
    with session(name, living=False) as (p, sim):
        started(p)
        finish(p, sim, False)


def source_gap(): interrupted_ending('source_gap')
def delivery_gap(): interrupted_ending('delivery_gap')
def frozen(): interrupted_ending('frozen')


def paused():
    with session('paused',reduced=True) as (p,sim):
        sim.phase='joined'
        expect(p.locator('#stillArt')).to_have_text('Resume art')
        p.wait_for_timeout(3650)
        waiting(p,sim)
        p.click('#stillArt')
        p.wait_for_timeout(700)
        waiting(p,sim)
        started(p)
        p.click('#camera')

def timeout():
    with session('timeout') as (p,sim):
        sim.phase='timeout'
        p.wait_for_timeout(1700)
        waiting(p,sim)
        # The 18 seconds consumed by device readiness must not be
        # deducted from the separate 90 second input check.
        p.evaluate('window.offset=92000')
        p.wait_for_timeout(300)
        waiting(p,sim)
        p.evaluate('window.offset=110000')
        expect(p.locator('#quickStatus')).to_contain_text('Signal check')
        message = p.locator('#quickStatus').inner_text()
        print('Timed out:',message,flush=True)
        assert 'Not stable yet' in message
        assert '72 bpm' not in message and '17 breaths/min' not in message
        expect(p.locator('#quickLiving')).not_to_be_checked()
        expect(p.locator('#motionBar')).to_be_hidden()
        assert_event(p,sim.closed)
        assert not sim.downloads

def reset():
    with session('reset') as (p,sim):
        sim.phase='joined'
        p.wait_for_timeout(1850)
        sim.drop.set()
        p.wait_for_timeout(1800)
        expect(p.locator('#checkBreaks')).to_contain_text('1')
        waiting(p,sim)
        started(p)
        p.click('#camera')

def quality():
    with session('quality') as (p,sim):
        sim.phase='joined'
        expect(p.locator('#check-pulse')).to_have_text('Ready')
        expect(p.locator('#check-breath')).to_have_text('Ready')
        p.wait_for_timeout(900)
        sim.phase='weak'
        expect(p.locator('#check-pulse')).to_have_text('Low confidence')
        p.wait_for_timeout(2000)
        waiting(p,sim)
        sim.phase='joined'
        expect(p.locator('#check-pulse')).to_have_text('Ready')
        p.wait_for_timeout(1150)
        waiting(p,sim)
        started(p)
        p.click('#camera')

def assert_error(p,sim,message):
    expect(p.locator('#quick')).to_be_visible()
    expect(p.locator('#quickStatus')).to_be_visible()
    expect(p.locator('#quickStatus')).to_contain_text(message)
    status=p.locator('#quickStatus').inner_text()
    assert 'check your camera and account' not in status.lower()
    assert 'mock-only' not in status and 'controlled-test' not in status
    code=message.split(']')[0]+']'
    expect(p.locator('#copyCode')).to_be_visible()
    expect(p.locator('#codeValue')).to_have_text(code)
    assert p.evaluate('window.writes')==[]
    p.click('#copyCode')
    expect(p.locator('#copyCode')).to_have_text('Code copied')
    assert p.evaluate('window.writes')==[code]
    expect(p.locator('#quickLiving')).not_to_be_checked()
    expect(p.locator('#quickAgree')).not_to_be_checked()
    expect(p.locator('#remember')).not_to_be_checked()
    expect(p.locator('#quickStart')).to_be_disabled()
    expect(p.locator('#motionBar')).to_be_hidden()
    assert_event(p,sim.closed)
    p.wait_for_timeout(850)
    assert not sim.downloads and not sim.started
    for path in ('/capture','/quick/start'):
        assert sum(a==path for a,_ in sim.posts)==1
    print('Resolved error:', status,flush=True)

def limited():
    with session('limited',login=True) as (p,sim):
        sim.released.set()
        assert_error(p,sim,LIMITED)

def lowfps():
    with session('lowfps',login=True) as (p,sim):
        sim.permit_error.set()
        assert_error(p,sim,LOW_FPS)

def inconclusive():
    with session('inconclusive',login=True) as (p,sim):
        # Even a blink pair is ignored before all channels are ready.
        sim.push_pair()
        p.wait_for_timeout(2350)
        waiting(p,sim)
        expect(p.locator('#check-pulse')).to_have_text('No sample yet')
        sim.phase='weak'
        p.wait_for_timeout(2400)
        waiting(p,sim)
        expect(p.locator('#check-pulse')).to_have_text('Low confidence')
        expect(p.locator('#check-breath')).to_have_text('Ready')
        expect(p.locator('#check-rate')).to_have_text('Ready')
        expect(p.locator('#capacityNote')).to_be_visible()
        before=time.monotonic()
        sim.phase='joined'
        expect(p.locator('#check-pulse')).to_have_text('Ready')
        p.wait_for_timeout(1100)
        waiting(p,sim)
        started(p)
        assert time.monotonic()-before>=2.0
        expect(p.locator('#capacityNote')).to_be_hidden()
        finish(p,sim,True)
        assert len(sim.downloads)==1
        for path in ('/capture','/quick/start'):
            assert sum(a==path for a,_ in sim.posts)==1

def inconclusive_timeout():
    with session('inconclusive_timeout',login=True) as (p,sim):
        # 18 s spent assessing hardware is separate from the 90 s budget.
        p.evaluate('window.offset=92500')
        p.wait_for_timeout(300)
        expect(p.locator('#capacityNote')).to_be_visible()
        expect(p.locator('#coachStatus')).to_contain_text('WAIT')
        assert not sim.started and not sim.downloads
        p.evaluate('window.offset=110000')
        expect(p.locator('#quickStatus')).to_be_visible()
        expect(p.locator('#quickStatus')).to_contain_text('Signal check stopped')
        message=p.locator('#quickStatus').inner_text()
        assert re.search('no sample|no signal|no data|no blink|waiting for|no input',message,re.I),message
        assert '[SIGNAL-VIEW]' in message and 'front light' in message
        p.click('#copyCode')
        expect(p.locator('#copyCode')).to_have_text('Code copied')
        assert p.evaluate('window.writes')==['[SIGNAL-VIEW]']
        assert 'mock-only' not in message and 'controlled-test' not in message
        expect(p.locator('#quickLiving')).not_to_be_checked()
        expect(p.locator('#motionBar')).to_be_hidden()
        assert_event(p,sim.closed)
        p.wait_for_timeout(500)
        assert not sim.downloads and not sim.started
        for path in ('/capture','/quick/start'):
            assert sum(a==path for a,_ in sim.posts)==1
        print('Empty live check:',message,flush=True)

def inconclusive_error():
    with session('inconclusive_error',login=True) as (p,sim):
        sim.permit_error.set()
        assert_error(p,sim,CAMERA_ERROR)

def inconclusive_missing():
    with session('inconclusive_missing',login=True) as (p,sim):
        expect(p.locator('#check-blink')).to_have_text('Ready')
        # Move forward in increments shorter than the camera watchdog.
        # The browser still receives real-time fixture inputs every 50 ms.
        for _ in range(100):
            if sim.closed.is_set(): break
            p.evaluate('window.offset+=925')
            p.wait_for_timeout(95)
        expect(p.locator('#quickStatus')).to_contain_text('[SIGNAL-MISSING]')
        message=p.locator('#quickStatus').inner_text()
        assert 'Blink input: ready' in message and 'No sample yet' in message
        p.click('#copyCode')
        expect(p.locator('#copyCode')).to_have_text('Code copied')
        assert p.evaluate('window.writes')==['[SIGNAL-MISSING]']
        assert_event(p,sim.closed)
        assert not sim.downloads and sim.started
        assert sum(a=='/capture' for a,_ in sim.posts)==1
        print('Missing measurements:',message,flush=True)

def device_timeout():
    with session('device_timeout',login=True) as (p,sim):
        p.wait_for_timeout(300)
        p.evaluate('window.offset=54000')
        p.wait_for_timeout(200)
        expect(p.locator('#checkHeading')).to_contain_text('Checking device')
        p.evaluate('window.offset=61000')
        assert_error(p,sim,'[CHECK-TIMEOUT] Device check timed out.')

def cancel():
    with session('cancel',login=True) as (p,sim):
        p.keyboard.press('Escape')
        expect(p.locator('#motionBar')).to_be_hidden()
        assert_event(p,sim.closed)
        sim.released.set()
        p.wait_for_timeout(450)
        expect(p.locator('#motionBar')).to_be_hidden()
        assert not sim.downloads and not sim.started
        assert sum(a=='/capture' for a,_ in sim.posts)==1

if __name__ == '__main__':
    cases = (
        alternate, source_gap, delivery_gap, frozen,
        full_only, skipped_check, floor_limited, trio, duo, inconclusive_error,
        inconclusive_timeout, inconclusive, inconclusive_missing, limited, lowfps,
        cancel, device_timeout, timeout, joined, blink, paused, reset, quality,
    )
    by_name = {case.__name__: case for case in cases}
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--studio', type=Path, default=ROOT)
    parser.add_argument('names', nargs='*', help=', '.join(by_name))
    args = parser.parse_args()
    if not __debug__:
        parser.error('Run without Python optimization to enable test assertions.')
    if not shutil.which('ffprobe'):
        parser.error('Install ffprobe and add it to PATH.')
    ROOT = args.studio.resolve()
    missing = [f for f in FILES if not (ROOT / f).is_file()]
    if missing:
        parser.error('Missing desktop files in --studio: ' + ', '.join(sorted(missing)))
    unknown = set(args.names) - by_name.keys()
    if unknown:
        parser.error('Unknown cases: ' + ', '.join(sorted(unknown)))
    selected = [by_name[name] for name in args.names] if args.names else cases
    with http.server.ThreadingHTTPServer(('127.0.0.1', 0), Handler) as srv, sync_playwright() as pw:
        origin = 'http://127.0.0.1:' + str(srv.server_port)
        threading.Thread(target=srv.serve_forever, daemon=True).start()
        browser = pw.chromium.launch(executable_path=os.environ.get('CHROMIUM') or None, headless=True)
        print('Controlled browser tests. Chromium', browser.version, flush=True)
        try:
            for case in selected:
                case()
        finally:
            browser.close()
            srv.shutdown()
    print(len(selected), 'controlled scenarios passed. Camera and SDK services were not used.')
