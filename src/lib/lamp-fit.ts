import { documentedRole } from './buying-fit.ts';

export const lampGuide = '/compare/smart-plug-vs-smart-bulb/';
export const wyzeGuide = {
  title: 'Wyze Bulb Color: E26 Fit, Dimming & Setup | FlowHome',
  description: 'Check your socket, dimmer and Wi-Fi before buying Wyze Bulb Color. See how Alexa and Google Home work with the bulb and when to choose a plug.',
};

// documentedRole checks the catalog ID, exact model and any withdrawal of the evidence.
export function lampFit(p: Parameters<typeof documentedRole>[0] & {catalogActive?: boolean; brand?: unknown}) {
  if (p.catalogActive !== true || !documentedRole(p)) return;
  if (p.slug === 'tp-link-kasa-smart-plug-mini' && p.brand === 'TP-Link' && p.category === 'smart-plug') return 'plug';
  if (p.slug === 'wyze-bulb-color') return 'bulb';
  if (p.slug === 'philips-hue-white-color-starter-kit') return 'hue';
}
