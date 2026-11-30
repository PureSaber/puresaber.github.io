"""Focused public-source playback/fragment evidence; no deployment or media artifacts."""
import argparse
import json
from pathlib import Path
from urllib.parse import urlsplit, urljoin
from playwright.sync_api import sync_playwright, Error

FRAGMENT = 'https://cs50.harvard.edu/x/notes/3/#recursion'
AUDIO_ID = 'res.peterman.dns.2026-10-19'
AUDIO_URL = 'https://www.developing.dev/p/e071-paul-mockapetris'
START, END = 993, 1227
DOC_HOSTS = {'cs50.harvard.edu', 'www.rfc-editor.org', 'docs.python.org'}
# The exact blocked dependencies observed in V-046, only for their asset types.
DOC_ASSETS = {'ajax.googleapis.com': {'script'}, 'fa.cs50.io': {'script', 'stylesheet', 'font'}}
AUDIO_HOSTS = {'www.developing.dev', 'developing.dev', 'substack.com', 'substackcdn.com',
               'substack-post-media.s3.amazonaws.com', 'substack-video.s3.amazonaws.com'}
TARGET = """id => {
  const e = document.getElementById(id) || Array.from(document.getElementsByName(id)).find(x => x.tagName === 'A');
  if (!e) return null;
  const r = e.getBoundingClientRect(), s = getComputedStyle(e);
  let opacity = 1;
  for (let p = e; p; p = p.parentElement) opacity *= Number(getComputedStyle(p).opacity);
  const visible = e.getClientRects().length > 0 && s.visibility === 'visible' && s.display !== 'none' && opacity > 0;
  return {tag:e.tagName,id:e.id,name:e.getAttribute('name'),visibility:s.visibility,display:s.display,opacity,
    top:r.top,bottom:r.bottom,left:r.left,right:r.right,viewport:innerHeight,width:innerWidth,scrollY,visible,
    inView:visible && r.bottom >= 0 && r.top < innerHeight && r.right >= 0 && r.left < innerWidth,
    text:(e.innerText || e.textContent || '').trim().slice(0,120)};
}"""
STATE = """a => ({time:a.currentTime,duration:Number.isFinite(a.duration)?a.duration:null,
  paused:a.paused,seeking:a.seeking,readyState:a.readyState,networkState:a.networkState,
  muted:a.muted,volume:a.volume,error:a.error?{code:a.error.code,message:undefined}:null,
  sourceHost:a.currentSrc?new URL(a.currentSrc,document.baseURI).hostname:null})"""


def allowed(url, mode, resource_type=None):
    p = urlsplit(url)
    if p.scheme != 'https' or p.port not in (None, 443) or p.username or p.password:
        return False
    host = p.hostname or ''
    if mode == 'document':
        return host in DOC_HOSTS or resource_type in DOC_ASSETS.get(host, ())
    return host in AUDIO_HOSTS or host.endswith(('.substack.com', '.substackcdn.com'))


def context_for(browser, mode):
    ctx = browser.new_context(viewport={'width':1440,'height':900}, service_workers='block', accept_downloads=False)
    blocked = set()
    def route_request(route):
        req = route.request
        if req.method in ('GET', 'HEAD') and allowed(req.url, mode, req.resource_type):
            route.continue_()
        else:
            blocked.add(urlsplit(req.url).hostname or '(non-http)')
            route.abort()
    ctx.route('**/*', route_request)
    return ctx, blocked


def wait_target(page, anchor, timeout=10000):
    try:
        page.wait_for_function(f'id => Boolean(({TARGET})(id)?.inView)', arg=anchor, timeout=timeout)
    except Error:
        pass
    return page.evaluate(TARGET, anchor)


def probe_fragment(page, output):
    row = {'requested_url':FRAGMENT,'status':'navigation_error'}
    try:
        response = page.goto(FRAGMENT, wait_until='domcontentloaded', timeout=20000)
        row.update(http_status=response.status if response else None, final_url=page.url)
        if not response or not 200 <= response.status < 300:
            row['status'] = 'http_error'
            return row
        row['initial_target'] = page.evaluate(TARGET, 'recursion')
        row['target'] = wait_target(page, 'recursion')
        row['final_url'] = page.url
        t = row['target']
        row['status'] = ('fragment_changed' if urlsplit(page.url).fragment != 'recursion' else
                         'target_missing' if t is None else 'pass' if t['inView'] else 'target_not_in_view')
        page.screenshot(path=str(output / 'recursion-viewport.png'), timeout=5000)
    except Error as exc:
        row['error'] = str(exc)[:500]
        row['status'] = 'evidence_error'
    return row


def sample_audio(audio, start=START, end=END):
    # Bounded native playback; no audio bytes saved or attached to evidence.
    row = audio.evaluate("""async (a, [start,end]) => {
      const result = {};
      const state = """ + STATE + """;
      const until = async (fn, ms) => {const end=performance.now()+ms;while(!fn() && performance.now()<end) await new Promise(r=>setTimeout(r,100));return fn();};
      try {
        a.preload='metadata';
        if (!await until(()=>a.readyState>=1 || !!a.error,12000) || a.error) throw Error('metadata unavailable');
        result.metadata=state(a);
        if (!Number.isFinite(a.duration) || a.duration<end) throw Error('chapter outside media duration');
        a.currentTime=start;
        if (!await until(()=>!a.seeking && Math.abs(a.currentTime-start)<1,12000)) throw Error('seek incomplete');
        await Promise.race([a.play(),new Promise((_,reject)=>setTimeout(()=>reject(Error('play timeout')),12000))]);
        result.before=state(a);
        await until(()=>a.currentTime-result.before.time>=0.6 || !!a.error,6000);
        result.after=state(a);
        const b=result.before,c=result.after;
        result.pass= !c.error && !c.paused && !c.seeking && !c.muted && c.volume>0 && c.readyState>=2 &&
          b.time>=start-1 && c.time<end && c.time-b.time>=0.6;
      } catch(e) {result.error=e.name;result.last=state(a);result.pass=false;}
      finally {a.pause();}
      return result;
    }""", [start,end])
    return row


def media_diagnostics(page):
    """Only host/type/status; never serialize signed URLs, headers or media bytes."""
    events = []
    def response(res):
        req = res.request
        host = urlsplit(res.url).hostname
        mime = (res.header_value('content-type') or '').split(';')[0].strip().lower()
        if req.resource_type == 'media' or mime.startswith('audio/') or host == 'api.substack.com':
            if len(events) < 100:
                redirect = res.header_value('location')
                events.append({'host':host, 'type':req.resource_type, 'status':res.status,
                               'mime':mime, 'redirect_host':urlsplit(urljoin(res.url, redirect)).hostname if redirect else None})
    def failed(req):
        if req.resource_type == 'media' or urlsplit(req.url).hostname == 'api.substack.com':
            if len(events) < 100:
                events.append({'host':urlsplit(req.url).hostname,'type':req.resource_type,
                               'failure':(req.failure or 'unknown').split()[0]})
    page.on('response', response)
    page.on('requestfailed', failed)
    return events


def probe_audio(page):
    row = {'resource_id':AUDIO_ID,'requested_url':AUDIO_URL,'chapter_seconds':[START,END],'status':'navigation_error'}
    row['network'] = media_diagnostics(page)
    try:
        response = page.goto(AUDIO_URL, wait_until='domcontentloaded', timeout=20000)
        row.update(http_status=response.status if response else None, final_url=page.url)
        if not response or not 200 <= response.status < 300:
            row['status']='http_error'
            return row
        row['codec_support'] = page.evaluate("""() => Object.fromEntries(['audio/mpeg','audio/mp4; codecs=mp4a.40.2','audio/ogg; codecs=opus','audio/webm; codecs=opus','audio/wav'].map(t=>[t,document.createElement('audio').canPlayType(t)]))""")
        audio = page.locator('audio').first
        audio.wait_for(state='attached', timeout=12000)
        row['playback'] = sample_audio(audio)
        row['status'] = 'pass' if row['playback']['pass'] else 'playback_unverified'
    except Error as exc:
        row.update(status='playback_unverified',error=type(exc).__name__)
    return row


def main():
    parser=argparse.ArgumentParser()
    parser.add_argument('catalog',type=Path)
    parser.add_argument('output',type=Path)
    parser.add_argument('--chromium')
    args=parser.parse_args()
    catalog=json.loads(args.catalog.read_text(encoding='utf-8'))
    assert any(FRAGMENT in p['sources'] for n in catalog['nodes'] for p in n['practice']+n['review'])
    assert any(r['id']==AUDIO_ID and r['requested_url']==AUDIO_URL and r['audio_grade']=='A' for r in catalog['resources'])
    args.output.mkdir(parents=True,exist_ok=True)
    report={}
    with sync_playwright() as pw:
        browser=pw.chromium.launch(executable_path=args.chromium,args=['--autoplay-policy=no-user-gesture-required'])
        report['browser']=browser.version
        report['document_dependency_policy']={host:sorted(kinds) for host,kinds in DOC_ASSETS.items()}
        for mode,probe in [('document',lambda page:probe_fragment(page,args.output)),('audio',probe_audio)]:
            ctx,blocked=context_for(browser,mode)
            try:
                report[mode]=probe(ctx.new_page())
            finally:
                ctx.close()
            report[mode]['blocked_hosts']=sorted(blocked)
        browser.close()
    report['all_pass']=all(report[k]['status']=='pass' for k in ('document','audio'))
    (args.output/'followup.json').write_text(json.dumps(report,ensure_ascii=False,indent=2)+'\n',encoding='utf-8')
    print(json.dumps(report,ensure_ascii=False))


if __name__=='__main__':
    main()
