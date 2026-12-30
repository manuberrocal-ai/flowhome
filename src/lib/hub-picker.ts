export const hubGuideSlug = 'best-smart-hubs-for-matter-zigbee';
export const hubGuidePath = '/best/' + hubGuideSlug + '/';

// Bind each recommendation to the reviewed US model, even if the slug is reused.
export const hubChoices = [
  {
    id: 'hub-smartthings', icon: 'devices', title: 'SmartThings', task: 'Connect a US Z-Wave device',
    slug: 'aeotec-smartthings-hub', model: 'GP-AEOHUBV3US', asin: 'B08TWDNQ5Q', brand: 'Aeotec',
    accessory: 'US Z-Wave device',
    reason: 'The US V3 hub connects supported Z-Wave devices to SmartThings.',
    check: 'Look up your exact device in SmartThings. If your current hub already supports it, keep it.',
    source: 'https://aeotec.freshdesk.com/support/solutions/articles/6000240466-smart-home-hub-technical-specifications',
    reference: 'US model numbers',
  },
  {
    id: 'hub-aqara', icon: 'contact', title: 'Aqara sensors', task: 'Use Zigbee sensors with Matter',
    slug: 'aqara-hub-m2', model: 'Aqara Hub M2', asin: 'B08Y1PJZZH', brand: 'Aqara',
    accessory: 'Aqara Zigbee sensor',
    reason: 'The M2 can share supported Aqara Zigbee sensors with a Matter app. It won’t turn them into Thread devices.',
    check: 'Check your sensor on Aqara’s list, the M2 firmware and the controller your app requires. Already have a compatible M2? Check for an update first.',
    source: 'https://www.aqara.com/en/aqara-hub-m2-matter-update-has-started-to-roll-out/',
    reference: 'Aqara’s device list',
  },
  {
    id: 'hub-switchbot', icon: 'blinds', title: 'SwitchBot Blind Tilt', task: 'Control blinds with Alexa',
    slug: 'switchbot-hub-2', model: 'Hub 2', asin: 'B0BM8VS13P', brand: 'SwitchBot',
    accessory: 'SwitchBot Blind Tilt',
    reason: 'Keep Hub 2 within Bluetooth range of Blind Tilt and link SwitchBot to Alexa.',
    check: 'Blind Tilt is sold separately. Already have a Hub Mini nearby? Try that first.',
    source: 'https://support.switch-bot.com/hc/en-us/articles/46064975954455-SwitchBot-Blind-Tilt-Alexa-Setup-Guide',
    reference: 'Alexa setup instructions',
  },
] as const;

type CatalogItem = {
  slug?: string; model?: unknown; brand?: string; asin?: unknown; category?: string; catalogActive?: boolean;
};

export function hubChoice(product?: CatalogItem) {
  if (product?.catalogActive !== true || product.category !== 'smart-hub') return;
  return hubChoices.find(choice => choice.slug === product.slug && choice.asin === product.asin &&
    choice.brand === product.brand && choice.model === product.model);
}

// Offer jumps only when each card maps to a different reviewed US model.
export function hubComparison(products: CatalogItem[]) {
  if (products.length !== hubChoices.length) return;
  const choices = products.map(p=>hubChoice(p)).filter(c=>c!==undefined);
  if (new Set(choices).size === hubChoices.length) return choices;
}

// The sensor is a separate purchase, never an extra hub in the shortlist.
export function p1SetupPath(products: CatalogItem[]) {
  const candidates = products.filter(p => p.slug === 'aqara-motion-sensor-p1');
  const [sensor] = candidates;
  if (candidates.length !== 1 || sensor.catalogActive !== true || sensor.category !== 'motion-sensor' ||
      sensor.brand !== 'Aqara' || sensor.asin !== 'B09QKVMMTB' || sensor.model !== 'MS-S02') return;
  return '/product/' + sensor.slug + '/#installation-checks';
}
