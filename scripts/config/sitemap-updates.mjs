import { readFileSync } from 'node:fs';

// Dates are UTC days of material edits, never the build time. Change a row only
// when its main content, structured data or buying links change. Remove it if
// the last substantial change cannot be established. Other pages stay undated.
const updates = new Map([
  // Added migration checks for US Z-Wave owners and an MSG100 installation path.
  ['/review/aeotec-smartthings-hub-review/', '2027-01-01'],
  ['/product/meross-smart-garage-door-opener/', '2027-01-01'],
  // Pre-purchase checks in the guide directory and P1 setup from the hub guide.
  ['/best/', '2026-12-30'],
  ['/best/best-smart-hubs-for-matter-zigbee/', '2026-12-30'],
  ['/product/switchbot-blind-tilt/', '2026-12-30'],
  // Model-specific pre-purchase checks, not a new verification of price or stock.
  ...[
    'aeotec-smartthings-hub','amazon-smart-thermostat','aqara-hub-m2',
    'aqara-motion-sensor-p1','arlo-essential-outdoor-camera','august-wifi-smart-lock',
    'blink-outdoor-4','echo-dot-5th-gen','echo-show-8-3rd-gen',
    'ecobee-smart-thermostat-premium','google-nest-hub-2nd-gen','govee-rgbic-led-strip-lights',
    'irobot-roomba-j7-plus','levoit-core-300s-air-purifier',
    'philips-hue-white-color-starter-kit','ring-video-doorbell-wired','roborock-q5-plus',
    'schlage-encode-smart-wifi-deadbolt','switchbot-hub-2','tp-link-kasa-smart-dimmer-hs220',
    'tp-link-kasa-smart-light-switch-hs200','tp-link-kasa-smart-plug-mini','yale-assure-lock-2-wifi',
  ].map(slug => ['/product/'+slug+'/', '2026-12-30']),
  // Category-specific buying paths and direct model selection.
  ...[
    'air-purifier','garage-door-opener','motion-sensor','robot-vacuum','security-camera',
    'smart-blinds','smart-display','smart-hub','smart-lighting','smart-lock','smart-plug',
    'smart-speaker','smart-thermostat','video-doorbell',
  ].map(slug => ['/category/'+slug+'/', '2026-12-30']),
  ['/best/best-smart-security-basics/', '2026-12-29'],
  ['/calculator/', '2026-12-29'],
  // #54 added the comparison. #55 added three buying paths and the C120 entry points.
  ['/compare/smart-plug-vs-smart-bulb/', '2026-12-29'],
  ['/plans/smart-lamp/', '2026-12-29'],
  ['/plans/front-door/', '2026-12-29'],
  ['/plans/automate-blinds/', '2026-12-29'],
  ['/compare/eufy-security-indoor-cam-c120-vs-tapo-c120-security-camera/', '2026-12-29'],
  ['/product/tapo-c120-security-camera/', '2026-12-29'],
  // #56 changed the configurator and both buying guides.
  ['/', '2026-12-29'],
  ['/best/best-alexa-smart-home-devices/', '2026-12-29'],
  ['/best/best-smart-home-starter-kit/', '2026-12-29'],
]);

// The sitemap integration runs after Astro writes the watch pages. Reuse their
// public VideoObject so the XML and the player describe the same edition.
const guides = new Set(['/watch/meross-msg100/', '/watch/tapo-eufy-c120/']);

export function watchVideoEntry(url, html) {
  const page = new URL(url);
  const id = page.pathname.split('/')[2];
  const base = 'https://flowhome.dev/video/' + id;
  const clips = [...html.matchAll(/<script\b[^>]*\btype="application\/ld\+json"[^>]*>(.*?)<\/script>/gs)]
    .map(match => JSON.parse(match[1])).filter(data => data?.['@type'] === 'VideoObject');
  const [v] = clips;
  const duration = Number(/^PT(\d+)S$/.exec(v?.duration)?.[1]);
  if (!guides.has(page.pathname) || url !== 'https://flowhome.dev' + page.pathname ||
      clips.length !== 1 || v.url !== url || v.contentUrl !== base + '.mp4' ||
      v.thumbnailUrl !== base + '.jpg' || typeof v.name !== 'string' || !v.name.trim() ||
      typeof v.description !== 'string' || !v.description.trim() || v.description.length > 2048 ||
      !Number.isInteger(duration) || duration < 1 || duration > 28800) {
    throw new Error('Invalid watch page for sitemap: ' + page.pathname);
  }
  return { thumbnail_loc: v.thumbnailUrl, title: v.name, description: v.description,
    content_loc: v.contentUrl, duration };
}

export function serializeSitemapEntry(item) {
  const url = new URL(item.url);
  if (guides.has(url.pathname) && item.url === 'https://flowhome.dev' + url.pathname) {
    const html = readFileSync('dist' + url.pathname + 'index.html', 'utf8');
    return { ...item, video: [watchVideoEntry(item.url, html)] };
  }
  const date = updates.get(url.pathname);
  if (!date || item.url !== 'https://flowhome.dev' + url.pathname) return item;
  return { ...item, lastmod: date };
}
