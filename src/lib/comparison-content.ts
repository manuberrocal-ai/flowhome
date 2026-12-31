export const comparisonConfigs = [
  {
    slugs: ['amazon-smart-thermostat', 'ecobee-smart-thermostat-premium'],
    title: 'Amazon Smart Thermostat vs ecobee Smart Thermostat Premium',
    description: 'Want Alexa control or a sensor in another room? Compare the Amazon Smart Thermostat and ecobee Premium, then check your HVAC wiring before you buy.',
    angle: 'Start with HVAC compatibility and the temperature-control task, then check the exact app and assistant functions.',
    guidance: 'Check wiring and complete installation requirements before selecting either thermostat. Compare the documented Alexa setup and ecobee room-sensor approach in the linked reviews; no comfort, savings, interface or price advantage is established here.',
  },
  {
    slugs: ['roborock-q5-plus', 'irobot-roomba-j7-plus'],
    title: 'Roborock Q5+ vs iRobot Roomba j7+',
    description: 'Roborock Q5+ or Roomba j7+? Compare navigation and dock space, and check which model is in the box. Neither of these original models mops.',
    angle: 'These original models use different documented navigation approaches; feature names are not measured cleaning results.',
    guidance: 'Q5+ documentation names PreciSense Precision LiDAR; j7+ documentation names PrecisionVision and Imprint Smart Mapping. Both are vacuum-only. Check exact model, dock clearance and app routines; no obstacle-handling or cleaning winner is established by these labels.',
  },
  {
    slugs: ['august-wifi-smart-lock', 'schlage-encode-smart-wifi-deadbolt', 'yale-assure-lock-2-wifi'],
    title: 'August vs Schlage vs Yale Smart Locks',
    description: 'Compare retrofit and replacement lock formats, door fit, access methods, and exact-model requirements.',
    angle: 'Decide whether to retain exterior hardware or replace the deadbolt before comparing connected access.',
    guidance: 'Check mechanical fit, original-key or keypad needs, permissions, and the actual model and accessories. Catalog platform flags do not certify commands, battery endurance, security or reliability.',
  },
  {
    slugs: ['blink-outdoor-4', 'arlo-essential-outdoor-camera'],
    title: 'Blink Outdoor 4 vs Arlo Essential Outdoor Camera',
    description: 'Compare outdoor-camera placement, power, recording dependencies, and model-specific evidence.',
    angle: 'Start with the event and mounting location, then verify recording, module and account requirements.',
    guidance: 'Confirm exact generation and package, power, recording destination, and the actions you need. Night-vision or audio fields alone do not establish detection quality, storage availability or a supported assistant command.',
  },
  {
    slugs: ['eufy-security-indoor-cam-c120', 'tapo-c120-security-camera'],
    title: 'Tapo C120 vs eufy Indoor Cam C120',
    description: 'Tapo C120 takes up to 512 GB. The fixed eufy Indoor Cam C120 takes up to 128 GB. Check your microSD card, outlet and camera location before buying.',
    angle: 'For an indoor room, a 128 GB card falls within both capacity limits. If you already own a 256 GB or 512 GB card, only Tapo has room for it. For a porch, the eufy Indoor Cam is out even under a roof.',
    guidance: 'Check the camera label before you order. Look for Tapo C120 or the fixed eufy T8400 family. The eufy T8410 is a different, pan-and-tilt camera.',
  },
  {
    slugs: ['echo-dot-5th-gen', 'echo-show-8-3rd-gen'],
    title: 'Echo Dot 5th Gen vs Echo Show 8 3rd Gen',
    description: 'Compare voice-only and display formats by intended room tasks, account settings, and supported functions.',
    angle: 'A screen addresses a different need from voice-only access; neither format proves a convenience or audio advantage.',
    guidance: 'Choose a specific room task, then verify the required service and commands for the account and device generation. Consider screen visibility and household permissions; sound quality and convenience have not been measured here.',
  },
  {
    slugs: ['aqara-hub-m2', 'switchbot-hub-2', 'aeotec-smartthings-hub'],
    title: 'Aqara Hub M2 vs SwitchBot Hub 2 vs Aeotec SmartThings Hub',
    description: 'Which hub works with your devices? Compare Aqara Zigbee accessories, SwitchBot controls and US Z-Wave support in SmartThings before you choose.',
    angle: 'Start with the devices you need to control: Aqara Hub M2 documents bridging for supported Aqara Zigbee accessories; SwitchBot Hub 2 documents bridging for supported SwitchBot and infrared devices; Aeotec documents a SmartThings controller. These are different roles, shown side by side rather than ranked. Matter labels do not make them interchangeable.',
    guidance: 'List exact accessories, desired actions and the receiving app first. If a required device or action is not documented, pause the purchase rather than treating a protocol logo as approval. Check controller, firmware, power and regional-model requirements in the linked profiles and hub guide. Protocol flags do not certify an accessory pairing.',
  },
  {
    slugs: ['philips-hue-white-color-starter-kit', 'govee-rgbic-led-strip-lights', 'wyze-bulb-color'],
    title: 'Philips Hue vs Govee RGBIC vs Wyze Bulb Color',
    description: 'Compare bulb and strip formats, exact kit identities, mounting needs, and documented control paths.',
    angle: 'Fixture and control choices come before generic RGB or dimming labels; output and color quality are not measured here.',
    guidance: 'Check the Hue 562918 kit, Govee H617C strip and Wyze Bulb Color profiles separately. H617C is Bluetooth-controlled and not cuttable; do not transfer assistant support from another RGBIC model. Confirm package contents and current requirements before choosing.',
  },
];

type ReviewItem = { slug: string; name: string; catalogActive?: boolean };

// Use the editorial order that getStaticPaths uses, even when the reviewed item comes last.
export function reviewComparison(slug: string, products: ReviewItem[]) {
  const matches = comparisonConfigs.filter(entry => entry.slugs.includes(slug));
  if (matches.length !== 1) return;
  const { slugs } = matches[0];
  if (slugs.length < 2 || new Set(slugs).size !== slugs.length) return;
  const alternatives: string[] = [];
  for (const id of slugs) {
    const rows = products.filter(product => product.slug === id);
    if (rows.length !== 1 || rows[0].catalogActive !== true || !rows[0].name?.trim()) return;
    if (id !== slug) alternatives.push(rows[0].name.trim());
  }
  return {
    href: '/compare/' + slugs.join('-vs-') + '/',
    label: 'Compare with ' + alternatives.join(' and '),
    secondSlug: slugs.length === 2 ? slugs.find(id => id !== slug) : undefined,
  };
}
