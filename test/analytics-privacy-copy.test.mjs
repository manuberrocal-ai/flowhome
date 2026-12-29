import assert from 'node:assert/strict';
import test from 'node:test';
import { readFileSync } from 'node:fs';
import { analyticsPrivacyCopy } from '../src/lib/analytics-privacy-copy.js';

test('disabled or absent configuration never promises that consent activates analytics', () => {
  for (const value of [false, undefined, null, 'true', 1]) {
    const copy = analyticsPrivacyCopy(value);
    assert.match(copy.status, /currently disabled/);
    assert.match(copy.banner, /does not turn analytics on/);
  }
});

test('enabled configuration describes availability, not prior acceptance or guaranteed provider loading', () => {
  const copy = analyticsPrivacyCopy(true);
  assert.match(copy.status, /only with your consent/);
  assert.match(copy.banner, /^Allow optional analytics to measure visits and clicks\?$/);
  assert.match(readFileSync(new URL('../src/components/ConsentBanner.astro', import.meta.url),'utf8'),
    /Essential storage saves your list and settings\./);
  assert.doesNotMatch(JSON.stringify(copy), /currently disabled|already accepted/);
});

test('privacy page and banner share build-state copy without changing consent actions', () => {
  for (const file of ['../src/pages/privacy.astro', '../src/components/ConsentBanner.astro']) {
    const source = readFileSync(new URL(file, import.meta.url), 'utf8');
    assert.match(source, /analyticsPrivacyCopy\(publicConfig\.analyticsEnabled\)/);
    assert.match(source, /data-consent-action="accepted"/);
    assert.match(source, /data-consent-action="rejected"/);
    assert.doesNotMatch(source, /If you accept, FlowHome loads GTM and Microsoft Clarity/);
  }
  const page = readFileSync(new URL('../src/pages/privacy.astro', import.meta.url), 'utf8');
  assert.match(page, /data-consent-action="revoke"/);
  assert.match(page, /Previously stored provider cookies may remain/);
  assert.match(page, /clearing all FlowHome site data also removes your saved list and privacy choice/);
});
