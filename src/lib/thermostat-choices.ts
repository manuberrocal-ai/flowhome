import type { CollectionEntry } from 'astro:content';
import { approvedDestination } from './amazon-options.ts';
import { getInstallationEvidence } from './product-installation.ts';

const matches = [
  { slug:'amazon-smart-thermostat', asin:'B08J4C8871', model:'Amazon Smart Thermostat', icon:'voice',
    goal:'Adjust the temperature with Alexa',
    check:'You’ll need the Alexa app and a C-wire or compatible power adapter. Include the adapter in your quote if needed.' },
  { slug:'ecobee-smart-thermostat-premium', asin:'B09XXTQP3B', model:'ecobee Smart Thermostat Premium', icon:'bedroom',
    goal:'Factor in a second room',
    check:'The SmartSensor can account for a bedroom’s temperature. It won’t create a separate heating zone. Check C-wire or Power Extender Kit compatibility.' },
];

// Tie each recommendation to the exact US model and the installation evidence in the catalog.
export function thermostatChoice(p: CollectionEntry<'products'>['data']) {
  if (!p.catalogActive || p.category !== 'smart-thermostat' || !p.affiliateUrl || p.affiliateUrl !== approvedDestination(p)) return;
  const match = matches.find(item => item.slug === p.slug && item.asin === p.asin && item.model === p.model);
  const installation = getInstallationEvidence(p);
  if (match && installation) return { ...match, guide: installation.sources[0].url, product: p };
}
