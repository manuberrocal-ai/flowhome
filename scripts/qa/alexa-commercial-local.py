"""Offline checks of the built Alexa journey. Never contacts a retailer."""
from html.parser import HTMLParser
from pathlib import Path
from urllib.parse import urlsplit, parse_qs
import json
import sys

ROOT = Path(__file__).resolve().parents[2]
DIST = ROOT / 'dist'
GUIDE = '/best/best-alexa-smart-home-devices/'
COMPARE = '/compare/echo-dot-5th-gen-vs-echo-show-8-3rd-gen/'


class Page(HTMLParser):
    def __init__(self, path):
        super().__init__()
        self.elements = []
        self.main_links = []
        self.in_main = False
        self.feed(path.read_text(encoding='utf-8'))

    def handle_starttag(self, tag, attrs):
        self.elements.append((tag, dict(attrs)))
        if tag == 'main':
            self.in_main = True
        if tag == 'a' and self.in_main:
            self.main_links.append(dict(attrs))

    def handle_endtag(self, tag):
        if tag == 'main':
            self.in_main = False


def page_path(path):
    return DIST / path.lstrip('/') / 'index.html'


home = Page(page_path('/'))
cta = [a for a in home.main_links if a.get('href') == GUIDE]
assert len(cta) >= 1  # Progressive fallback plus the selected room panel may share this route.
checked = []
for route in [GUIDE, COMPARE]:
    page = Page(page_path(route))
    ids = [a['id'] for _, a in page.elements if 'id' in a]
    assert len(ids) == len(set(ids)), (route, 'duplicate IDs')
    assert 'alexa-choice-heading' in ids and 'existing-echo' in ids
    decisions = [a for tag, a in page.elements if tag == 'a' and a.get('data-cta-position', '').startswith('alexa_') and 'data-fh-amazon-cta' in a]
    assert len(decisions) == 2
    for link in decisions:
        slug, asin = link['data-product-slug'], link['data-asin']
        source = (ROOT / 'src/content/products' / (slug + '.yaml')).read_text(encoding='utf-8')
        url = urlsplit(link['href'])
        assert url.scheme == 'https' and url.hostname == 'www.amazon.com'
        assert url.path == '/dp/' + asin and parse_qs(url.query) == {'tag': ['flowhomedev-20']}
        assert 'affiliateUrl: "' + link['href'] + '"' in source and 'asin: ' + asin in source
        assert {'nofollow', 'sponsored', 'noopener'} == set(link['rel'].split())
        assert link.get('referrerpolicy') == 'strict-origin'
        assert 'data-discount' not in link, 'No invented discount on decision CTA'
        checked.append({'route': route, 'slug': slug, 'asin': asin, 'destination': link['href']})
    for tag, attrs in page.elements:
        href = attrs.get('href', '')
        if tag != 'a' or not href.startswith(('/', '#')) or href.startswith('//'):
            continue
        url = urlsplit(href)
        target = page_path(url.path or route)
        if not target.exists() and (DIST / url.path.lstrip('/')).is_file():
            continue
        assert target.exists(), href
        if url.fragment:
            assert any(a.get('id') == url.fragment for _, a in Page(target).elements), href
    assert not any(tag == 'script' and attrs.get('src', '').startswith(('https://', 'http://')) for tag, attrs in page.elements)
baseline = Path(sys.argv[1])
old_routes = {p.relative_to(baseline).as_posix() for p in baseline.rglob('index.html')}
new_routes = {p.relative_to(DIST).as_posix() for p in DIST.rglob('index.html')}
assert old_routes <= new_routes, old_routes - new_routes
report = {'status': 'passed', 'network_requests': 0, 'preserved_routes': len(old_routes), 'verified_decision_links': checked,
          'limits': 'Catalog-to-render consistency only; does not verify current retailer listing, stock, account eligibility or commission attribution.'}
Path(sys.argv[2]).write_text(json.dumps(report, indent=2), encoding='utf-8')
print(json.dumps({'status': 'passed', 'preserved_routes': len(old_routes), 'verified_decision_links': len(checked), 'network_requests': 0}))
