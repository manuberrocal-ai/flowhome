import { documentedRole } from './buying-fit.ts';
import { getProductDecision } from './product-decision.ts';

type Device = Parameters<typeof documentedRole>[0];

// Short shopping cues are editorial paraphrases of each model's cited US use case.
// Withdraw the cue if the listing, model or supporting passage changes.
const cues: Record<string, readonly [string, string, string]> = {
  B08TWDNQ5Q: ['GP-AEOHUBV3US', 'coordinate a checked list of devices', 'Bring compatible devices together in SmartThings.'],
  B08J4C8871: ['Amazon Smart Thermostat', 'Alexa-based temperature control', 'Adjust the temperature with Alexa on a compatible HVAC system.'],
  B08Y1PJZZH: ['Aqara Hub M2', 'supported Aqara Zigbee accessories', 'Connect compatible Aqara Zigbee accessories to one hub.'],
  B09QKVMMTB: ['MS-S02', 'motion-triggered household routines', 'Trigger routines with motion through an Aqara Zigbee 3.0 hub.'],
  B0DVNSQSD7: ['Essential Outdoor HD Camera (2nd Generation)', 'rechargeable outdoor camera', 'Watch an outdoor area with a rechargeable camera.'],
  B082VXK9CK: ['August Wi-Fi Smart Lock', 'retaining the exterior deadbolt hardware and original keys', 'Upgrade the inside of your lock and keep your keys.'],
  B0B1N5HW22: ['Blink Outdoor 4', 'outdoor motion monitoring where battery power', 'Monitor outdoor motion with a battery-powered camera.'],
  B09B8V1LZ3: ['Echo Dot 5th Gen', 'Alexa voice access without a screen', 'Talk to Alexa without adding a screen to the room.'],
  B0BLS3Y632: ['Echo Show 8 3rd Gen', 'stationary Alexa screen', 'Give Alexa a dedicated screen on your counter.'],
  B09XXTQP3B: ['ecobee Smart Thermostat Premium', 'separate room SmartSensor', 'Use a second room’s temperature to guide your thermostat.'],
  B08571VZ3Q: ['Eufy Security Indoor Cam C120', 'indoor room', 'Monitor an indoor space. Confirm recording options for the US model.'],
  B08R8N3Q7C: ['Google Nest Hub 2nd Gen', 'visible screen would help with a specific Google Home task', 'Control compatible Google Home devices from a shared screen.'],
  B099S9DXT7: ['H617C', '10 m H617C strip, with nearby Bluetooth control', 'Add a 10 m run of accent lighting with nearby Bluetooth control.'],
  B094NYHTMF: ['iRobot Roomba j7+', 'mapped vacuuming and Clean Base emptying', 'Vacuum mapped rooms and empty the bin at the Clean Base.'],
  B09BJMY8HL: ['Levoit Core 300S Smart Air Purifier', 'Filtering room air indoors with on-device controls', 'Filter room air using the controls on the unit or the VeSync app.'],
  B084Z5QZR2: ['MSG100', 'app control and open/closed status', 'Check and control a compatible garage door from your phone.'],
  B096YFWVVS: ['562918 (2 E26 color bulbs + Hue Bridge)', 'two suitable E26 fixtures and a plan for Bridge-connected color lighting', 'Add color to two E26 light fixtures with a Hue Bridge.'],
  B08CKHPP52: ['Ring Video Doorbell Wired', 'doorbell installation after confirming compatible power and mounting', 'Add video to a doorway with compatible doorbell wiring.'],
  B09NM56KJM: ['Roborock Q5+ Robot Vacuum', 'mapped vacuuming and Auto-Empty Dock Pure', 'Vacuum mapped rooms and let the dock empty the bin.'],
  B07HXMLCBT: ['BE489WB CEN 622', 'keypad entry and app-managed access', 'Use a keypad at the door and manage access in the app.'],
  B0B4D95FZW: ['SwitchBot Blind Tilt', 'nearby app control to existing horizontal blinds', 'Tilt your existing horizontal blinds from a nearby phone.'],
  B0BM8VS13P: ['Hub 2', 'supported SwitchBot Bluetooth devices or supported infrared', 'Connect supported SwitchBot devices and infrared appliances.'],
  B0CH45HPZT: ['Tapo C120', 'both indoor and outdoor camera placement', 'Watch an indoor or outdoor spot with power and Wi-Fi.'],
  B079775ZZQ: ['HS220', 'in-wall control and the Kasa app', 'Dim compatible lights from the wall or the Kasa app.'],
  B01EZV35QU: ['HS200', 'on/off control and schedules', 'Schedule lights from your phone and keep a wall switch.'],
  B091FXQQMQ: ['EP10 (EP10P2 two-pack)', 'on/off control of a manufacturer-approved load', 'Switch a compatible lamp on and off at the outlet.'],
  B08WZN4JW2: ['Wyze Bulb Color', 'app-controlled color lighting', 'Change the color of an E26 light from your phone.'],
  B0CPLS7F28: ['YRD420-WF1-619', 'app-managed entry codes', 'Manage entry codes from the app with the Wi-Fi kit.'],
};

export function catalogBenefit(product: Device) {
  const decision = getProductDecision(product);
  const cue = typeof product.asin === 'string' ? cues[product.asin] : undefined;
  if (decision && cue && decision.model === cue[0] && decision.useCase.includes(cue[1])) return cue[2];
}

const labels = { alexa: 'Alexa', google: 'Google Assistant', apple: 'Apple Home', smartthings: 'SmartThings' };

export function catalogFunctions(product: Device) {
  const grouped = new Map<string, string[]>();
  for (const [system, label] of Object.entries(labels)) {
    const documented = documentedRole(product, system);
    if (!documented?.function || !documented.source) continue;
    const names = grouped.get(documented.function) ?? [];
    names.push(label);
    grouped.set(documented.function, names);
  }
  return Array.from(grouped, ([action, names]) => ({ action, names }));
}
