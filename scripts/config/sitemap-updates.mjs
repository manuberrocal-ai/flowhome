// Dates are UTC days of material edits, never the build time. Change a row only
// when its main content, structured data or buying links change. Remove it if
// the last substantial change cannot be established. Other pages stay undated.
const updates = new Map([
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

export function serializeSitemapEntry(item) {
  const url = new URL(item.url);
  const date = updates.get(url.pathname);
  if (!date || item.url !== 'https://flowhome.dev' + url.pathname) return item;
  return { ...item, lastmod: date };
}
