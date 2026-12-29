"""V4 local interaction/visual evidence. Isolated browser; every non-local request blocked.

Complements the installed WebVibe replay with keyboard, motion, geometry and capture.
Usage: python scripts/qa/v4-local.py OUTPUT_DIRECTORY WORK_DIRECTORY
"""
from pathlib import Path
from urllib.parse import urlsplit
import json
import sys
from playwright.sync_api import sync_playwright

out, work = map(Path, sys.argv[1:3])
origin = 'http://127.0.0.1:4351'
report = {'runs': [], 'blocked': [], 'errors': [], 'retailer_clicks': 0}
routes = {'home': '/', 'catalog': '/products/', 'alexa': '/best/best-alexa-smart-home-devices/',
          'compare': '/compare/echo-dot-5th-gen-vs-echo-show-8-3rd-gen/'}


def guard(route):
    req = route.request
    url = urlsplit(req.url)
    if req.method == 'GET' and (url.scheme + '://' + url.netloc in (origin, 'http://127.0.0.1:4349') or url.scheme in ('data', 'blob')):
        route.continue_()
    else:
        report['blocked'].append(url.hostname)
        route.abort()


def settled(page):
    page.evaluate("""async () => {
      await document.fonts.ready;
      await Promise.all([...document.images].filter(i => i.loading !== 'lazy').map(i => i.decode().catch(() => {})));
    }""")
    page.wait_for_function("""() => [...document.images].filter(i => {
      const r=i.getBoundingClientRect();
      return r.top<innerHeight && r.bottom>0 && getComputedStyle(i).visibility==='visible';
    }).every(i => i.complete && i.naturalWidth>0)""")
    page.wait_for_timeout(250)


def capture(page, name):
    settled(page)
    page.screenshot(path=str(out / ('FLOWHOME-v4-' + name + '.jpg')), type='jpeg', quality=90)


def contrast(foreground, background):
    import re
    def luminance(color):
        values = [int(v) / 255 for v in re.findall(r'\d+', color)[:3]]
        channels = [v / 12.92 if v <= .04045 else ((v + .055) / 1.055) ** 2.4 for v in values]
        return sum(a * b for a, b in zip(channels, [.2126, .7152, .0722]))
    a, b = sorted([luminance(foreground), luminance(background)])
    return (b + .05) / (a + .05)


with sync_playwright() as engine:
    browser = engine.chromium.launch(headless=True, chromium_sandbox=True)
    for width, height, label in [(1366, 900, 'desktop'), (390, 844, 'mobile')]:
        context = browser.new_context(viewport={'width': width, 'height': height}, locale='en-US',
                                      has_touch=width < 600, is_mobile=width < 600,
                                      service_workers='block', accept_downloads=False, reduced_motion='no-preference')
        context.route('**/*', guard)
        context.route_web_socket('**/*', lambda ws: ws.close())
        page = context.new_page()
        page.on('pageerror', lambda error: report['errors'].append(str(error)))
        page.goto(origin, wait_until='load')
        settled(page)
        consent_visible = page.locator('[data-consent-banner]').is_visible()
        first_action = page.locator('.v4-primary').bounding_box()
        assert first_action['y'] + first_action['height'] < height, ('first action below fold', label)
        if label == 'mobile':
            capture(page, 'home-first-visit-mobile')
        if consent_visible:
            page.get_by_role('button', name='Reject', exact=True).click()
        for name, route in routes.items():
            if name != 'home':
                page.goto(origin + route, wait_until='load')
            settled(page)
            geometry = page.evaluate("""() => ({width: innerWidth, scrollWidth: document.documentElement.scrollWidth,
              broken: [...document.images].filter(i => i.loading !== 'lazy' && (!i.complete || !i.naturalWidth)).map(i => i.getAttribute('src'))})""")
            assert geometry['scrollWidth'] <= width, (label, name, geometry)
            assert not geometry['broken'], (label, name, geometry)
            capture(page, name + '-' + label)
            report['runs'].append({'viewport': label, 'route': route, **geometry})
            if name in ('catalog', 'alexa', 'compare'):
                surface = {'catalog': '.catalog-intro', 'alexa': '.alexa-guide-intro', 'compare': '.editorial-compare-hero'}[name]
                colors = page.locator(surface).evaluate("""el => ({background:getComputedStyle(el).backgroundColor,
                  texts:[...el.querySelectorAll('h1,h1 span,p,p span,.catalog-tools a,.catalog-tools strong,.catalog-tools a>span')].filter(t=>getComputedStyle(t).display!=='none').map(t=>({text:t.textContent.trim(),color:getComputedStyle(t).color}))})""")
                ratios = [{'text': t['text'], 'ratio': round(contrast(t['color'], colors['background']), 2)} for t in colors['texts']]
                assert all(t['ratio'] >= 4.5 for t in ratios), (label, name, ratios)
                report['runs'][-1]['header_text_contrast'] = ratios
            if name == 'home':
                before = page.locator('.v4-decision-dock').bounding_box()
                page.get_by_role('button', name='Explore voice control', exact=True).click()
                settled(page)
                assert page.locator('#room-voice').get_attribute('aria-hidden') == 'false'
                after = page.locator('.v4-decision-dock').bounding_box()
                assert abs(before['height'] - after['height']) < 1
                assert abs(before['y'] - after['y']) < 1
                assert page.locator('#room-cleaning').evaluate('(el) => el.inert')
                if label == 'mobile':
                    assert 'Voice control selected' in page.locator('[data-room-result]').inner_text()
                    page.locator('[data-room-result]').click()
                    settled(page)
                    box = page.locator('#room-voice').bounding_box()
                    assert box['y'] >= 65 and box['y'] + box['height'] < height
                capture(page, 'interaction-voice-' + label)
                page.get_by_role('button', name='Explore lighting', exact=True).focus()
                page.keyboard.press('Enter')
                assert page.locator('#room-lighting').get_attribute('aria-hidden') == 'false'
                assert page.locator('[data-room-explorer]').get_attribute('data-keyboard') == 'true'
                assert page.locator('#room-lighting').evaluate('(el) => getComputedStyle(el).transitionDuration') == '0s'
                page.emulate_media(reduced_motion='reduce')
                page.get_by_role('button', name='Explore cleaning', exact=True).click()
                assert page.locator('#room-cleaning').evaluate('(el) => getComputedStyle(el).transitionDuration') == '0s'
                page.emulate_media(reduced_motion='no-preference')
                report['runs'][-1].update({'keyboard': True, 'reduced_motion': True, 'stable_dock': True,
                                          'consent_visible_on_first_visit': consent_visible, 'first_action_bottom': first_action['y'] + first_action['height']})
            elif name == 'catalog':
                assert page.locator('[data-catalog-item]').count() == 28
                page.locator('#catalog-search').fill('echo dot')
                assert page.locator('[data-catalog-item]:visible').count() == 1
                page.locator('#catalog-search').fill('unmatched-v4-model')
                assert page.locator('#catalog-empty').is_visible()
                page.locator('#catalog-empty-reset').click()
                assert page.locator('[data-catalog-item]:visible').count() == 28
                report['runs'][-1]['search_empty_reset'] = True
            elif name == 'alexa':
                page.locator('#alexa-voice').scroll_into_view_if_needed()
                settled(page)
                capture(page, 'alexa-cards-' + label)
        page.goto('http://127.0.0.1:4349/', wait_until='load')
        settled(page)
        if page.locator('[data-consent-banner]').is_visible():
            page.get_by_role('button', name='Reject', exact=True).click()
        capture(page, 'before-home-' + label)
        assert page.locator('.editorial-hero').count() == 1
        context.close()

    # Narrow viewport and no-JS fallbacks are checked separately without changing saved screenshots.
    context = browser.new_context(viewport={'width': 320, 'height': 740}, java_script_enabled=False,
                                  service_workers='block', accept_downloads=False)
    context.route('**/*', guard)
    page = context.new_page()
    page.goto(origin, wait_until='load')
    assert page.locator('.v4-nojs-needs a').count() == 4
    assert page.locator('.v4-nojs-needs').is_visible()
    assert page.locator('.v4-task-picker').is_hidden()
    assert page.locator('#room-cleaning a').first.is_visible()
    assert page.evaluate('document.documentElement.scrollWidth <= innerWidth')
    report['no_js_320'] = True
    context.close()

    for width in (320, 360):
        context = browser.new_context(viewport={'width': width, 'height': 800}, has_touch=True, is_mobile=True, service_workers='block', accept_downloads=False)
        context.route('**/*', guard)
        page = context.new_page()
        page.goto(origin, wait_until='load')
        if page.locator('[data-consent-banner]').is_visible():
            page.get_by_role('button', name='Reject', exact=True).click()
        settled(page)
        assert page.evaluate('document.documentElement.scrollWidth <= innerWidth')
        tag = page.locator('.v4-scene-tag').bounding_box()
        for button in page.locator('.v4-hotspot').all():
            box = button.bounding_box()
            overlap = min(box['x']+box['width'], tag['x']+tag['width']) > max(box['x'], tag['x']) and min(box['y']+box['height'], tag['y']+tag['height']) > max(box['y'], tag['y'])
            assert not overlap, ('scene label overlap', width)
        page.get_by_role('button', name='Voice control', exact=True).tap()
        assert page.locator('#room-voice').get_attribute('aria-hidden') == 'false'
        report['runs'].append({'viewport': width, 'touch': True, 'scene_label_clear': True, 'overflow': False})
        context.close()

    context = browser.new_context(viewport={'width': 1366, 'height': 900}, locale='en-US', service_workers='block',
                                  accept_downloads=False, reduced_motion='no-preference',
                                  record_video_dir=str(work / 'FLOWHOME-v4-video'), record_video_size={'width': 1366, 'height': 900})
    context.route('**/*', guard)
    page = context.new_page()
    page.goto(origin, wait_until='load')
    if page.locator('[data-consent-banner]').is_visible():
        page.get_by_role('button', name='Reject', exact=True).click()
    settled(page)
    page.wait_for_timeout(800)
    motion = []
    for name in ['Explore voice control', 'Explore lighting', 'Explore cleaning']:
        page.get_by_role('button', name=name, exact=True).click()
        motion.append(page.evaluate("""() => [...document.querySelectorAll('.v4-room-panel')].flatMap(el => el.getAnimations().map(a => ({duration:a.effect.getTiming().duration,properties:Object.keys(a.effect.getKeyframes()[0])})))"""))
        page.wait_for_timeout(1300)
    video = page.video
    context.close()
    video.save_as(str(work / 'FLOWHOME-v4-interaction-raw.webm'))
    report['motion_observations'] = motion
    browser.close()

assert not report['blocked'], report['blocked']
assert not report['errors'], report['errors']
report['ok'] = True
(work / 'FLOWHOME-v4-browser-report.json').write_text(json.dumps(report, indent=2), encoding='utf-8')
print(json.dumps({'ok': True, 'viewports': 4, 'route_checks': 8, 'narrow_touch_checks': 2, 'external_requests': 0}))
