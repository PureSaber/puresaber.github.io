"""Focused public-source playback/fragment evidence; no deployment or media artifacts."""
import argparse
import json
from pathlib import Path
from urllib.parse import urlsplit, urljoin
from playwright.sync_api import sync_playwright, Error

CHAPTER = 'https://composingprograms.com/pages/17-recursive-functions.html'
AUDIO_ID = 'res.peterman.dns.2026-10-19'
AUDIO_URL = 'https://www.developing.dev/p/e071-paul-mockapetris'
START, END = 993, 1227
DOC_HOSTS = {'composingprograms.com', 'www.composingprograms.com'}
# Standalone replacement chapter needs no third-party asset allowlist.
DOC_ASSETS = {}
AUDIO_HOSTS = {'www.developing.dev', 'developing.dev', 'substack.com', 'substackcdn.com',
               'substack-post-media.s3.amazonaws.com', 'substack-video.s3.amazonaws.com'}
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


def probe_chapter(page, output):
    """Check the new standalone chapter, not the retired CS50 hidden anchor."""
    row = {'requested_url':CHAPTER,'status':'navigation_error'}
    try:
        response = page.goto(CHAPTER, wait_until='domcontentloaded', timeout=20000)
        row.update(http_status=response.status if response else None, final_url=page.url)
        if not response or not 200 <= response.status < 300:
            row['status'] = 'http_error'
            return row
        heading = page.get_by_role('heading', name='Recursive Functions', exact=False).first
        try:
            heading.wait_for(state='visible', timeout=8000)
            row['heading'] = heading.inner_text()
            row['heading_in_view'] = heading.evaluate("""e => { const r=e.getBoundingClientRect();
              return r.width>0 && r.height>0 && r.top<innerHeight && r.bottom>0 && r.left<innerWidth && r.right>0; }""")
            row['status'] = 'pass' if row['heading_in_view'] else 'heading_not_in_view'
        except Error:
            row['status'] = 'heading_not_visible'
        page.screenshot(path=str(output / 'recursion-chapter.png'), timeout=5000)
    except Error as exc:
        row.update(status='evidence_error', error=str(exc)[:500])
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
    items = {p['id']:p for n in catalog['nodes'] for p in n['practice']+n['review']}
    for id_ in ('practice.programming.recursion.triangular', 'review.programming.recursion.base'):
        assert CHAPTER in items[id_]['sources']
        assert 'https://cs50.harvard.edu/x/notes/3/#recursion' not in items[id_]['sources']
    resource = next(r for r in catalog['resources'] if r['id']==AUDIO_ID)
    assert resource['requested_url']==AUDIO_URL
    eligible = resource['audio_grade']=='A' and 'audio_only' in resource['scenes']
    if not eligible:
        assert resource['audio_grade']=='U' and 'audio_only' not in resource['scenes']
        assert 'focused_reading' in resource['scenes'] and '原A级' in resource['audio_evidence']
    args.output.mkdir(parents=True,exist_ok=True)
    report={}
    with sync_playwright() as pw:
        browser=pw.chromium.launch(executable_path=args.chromium,args=['--autoplay-policy=no-user-gesture-required'])
        report['browser']=browser.version
        report['document_dependency_policy']={host:sorted(kinds) for host,kinds in DOC_ASSETS.items()}
        probes = [('document',lambda page:probe_chapter(page,args.output))]
        if eligible:
            probes.append(('audio',probe_audio))
        else:
            report['audio'] = {'resource_id':AUDIO_ID,'status':'not_eligible_playback_unverified',
                               'audio_grade':resource['audio_grade'],'scenes':resource['scenes'],
                               'prior_run':46484276370,'playback_verified':False}
        for mode,probe in probes:
            ctx,blocked=context_for(browser,mode)
            try:
                report[mode]=probe(ctx.new_page())
            finally:
                ctx.close()
            report[mode]['blocked_hosts']=sorted(blocked)
        browser.close()
    report['eligible_checks_pass'] = report['document']['status']=='pass' and (not eligible or report['audio']['status']=='pass')
    report['all_pass'] = report['document']['status']=='pass' and report['audio']['status']=='pass'
    (args.output/'followup.json').write_text(json.dumps(report,ensure_ascii=False,indent=2)+'\n',encoding='utf-8')
    print(json.dumps(report,ensure_ascii=False))


if __name__=='__main__':
    main()
