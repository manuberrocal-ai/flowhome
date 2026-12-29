// Document only an action the named device supports. A bridge requirement is part of the action.
// Manufacturer references checked 2026-12-28. No seller pricing or generic platform flags.
type Model = { slug?: string; asin?: unknown; model?: unknown; brand?: unknown; category?: string };
type Evidence = { action: string; source: string };
interface ModelFunctions {
  identity: Required<Model>;
  overview: string;
  product: string;
  actions: Partial<Record<'apple'|'smartthings'|'google'|'alexa', Evidence>>;
}
const august = 'https://august.com/products/august-wifi-smart-lock';
const tiltVoice = 'Use voice control with a compatible SwitchBot hub in Bluetooth range. A Hub Mini or Hub 2 is sold separately. Check the twist wand first.';
const functions: ModelFunctions[] = [
  {
    identity: { slug:'wyze-bulb-color', asin:'B08WZN4JW2', model:'Wyze Bulb Color', brand:'Wyze', category:'smart-lighting' },
    overview:'Dim the light and change colors in an open E26 lamp. Check for 2.4 GHz Wi-Fi and a plain on/off switch.',
    product:'https://support.wyze.com/hc/en-us/articles/360056417672-Wyze-Bulb-Color-Setup-Guide',
    actions: {
      google:{ action:'Link Wyze in Google Home to turn the bulb on, dim it or change colors. Check for 2.4 GHz Wi-Fi and an open E26 lamp without a dimmer.', source:'https://support.wyze.com/hc/en-us/articles/360056605932-Wyze-Bulb-Color-and-Google-Assistant' },
      alexa:{ action:'Use the Wyze skill to switch, dim or change colors with Alexa. Check for 2.4 GHz Wi-Fi and an open E26 lamp without a dimmer.', source:'https://support.wyze.com/hc/en-us/articles/360056605772-Wyze-Bulb-Color-and-Alexa' },
    },
  },
  {
    identity: { slug:'august-wifi-smart-lock', asin:'B082VXK9CK', model:'August Wi-Fi Smart Lock', brand:'August', category:'smart-lock' },
    overview:'Keep the outside key and replace the inside thumb turn on a compatible single-cylinder deadbolt. Commands vary by platform.',
    product:'https://august.com/pages/works-with',
    actions: {
      apple:{ action:'Lock the door with Siri through Apple Home. Check the existing single-cylinder deadbolt before ordering.', source:august },
      smartthings:{ action:'Use the lock in SmartThings routines after linking August. Check that the inside of your single-cylinder deadbolt can be replaced.', source:'https://august.com/pages/smartthings' },
      alexa:{ action:'Ask Alexa whether the door is locked after linking August. Check the fit of your single-cylinder deadbolt.', source:august },
      google:{ action:'Control the lock with Google Assistant. Check account linking, command limits and the fit of your single-cylinder deadbolt.', source:august },
    },
  },
  {
    identity: { slug:'philips-hue-white-color-starter-kit', asin:'B096YFWVVS', model:'562918 (2 E26 color bulbs + Hue Bridge)', brand:'Philips Hue', category:'smart-lighting' },
    overview:'Control two E26 color bulbs through the Hue Bridge. Confirm the box includes the bridge before buying.',
    product:'https://www.philips-hue.com/en-us/p/hue-white-and-color-ambiance-starter-kit-2-e26-smart-bulbs-60-w/046677562915',
    actions: {
      apple:{ action:'Use Siri to turn the lights on or off. Pair the Hue Bridge with Apple Home and check for two E26 bulbs and the bridge in the box.', source:'https://www.philips-hue.com/en-us/explore-hue/works-with/apple-homekit/set-up' },
      smartthings:{ action:'Use SmartThings to dim the lights for movie night or bedtime. Check that the kit includes the Hue Bridge and two E26 bulbs.', source:'https://www.philips-hue.com/en-us/explore-hue/works-with/samsung-smartthings' },
      google:{ action:'Control the lights by voice with Google Assistant. Check the E26 sockets and confirm the Hue Bridge is included.', source:'https://www.philips-hue.com/en-us/explore-hue/works-with/the-google-assistant' },
      alexa:{ action:'Ask Alexa to dim the lights or change their color. Check the E26 sockets and confirm the Hue Bridge is included.', source:'https://www.philips-hue.com/en-us/explore-hue/works-with/amazon-alexa' },
    },
  },
  {
    identity: { slug:'switchbot-blind-tilt', asin:'B0B4D95FZW', model:'SwitchBot Blind Tilt', brand:'SwitchBot', category:'smart-blinds' },
    overview:'Tilt horizontal blinds with a twist wand. Alexa and Google require a compatible hub. Apple Home needs a Matter bridge and controller and only closes fully downward.',
    product:'https://support.switch-bot.com/hc/en-us/articles/38979658026519-SwitchBot-Device-Matter-Compatibility',
    actions: {
      alexa:{ action:tiltVoice, source:'https://support.switch-bot.com/hc/en-us/articles/46064975954455-SwitchBot-Blind-Tilt-Alexa-Setup-Guide' },
      google:{ action:tiltVoice, source:'https://support.switch-bot.com/hc/en-us/articles/13918677096471-SwitchBot-Blind-Tilt-Google-Setup-Guide' },
      apple:{ action:'Full closure is downward only in Apple Home. You need a Matter bridge like Hub 2 and a Matter controller. Check both costs.', source:'https://support.switch-bot.com/hc/en-us/articles/46066028966423-Can-I-Use-iOS-Home-App-to-Control-SwitchBot-Blind-Tilt-Fully-Close-Down-Fully-Close-Up' },
    },
  },
];

export function modelFunction(p: Model, system?: string) {
  const entry=functions.find(({identity:d})=>d.slug===p.slug && d.asin===p.asin && d.model===p.model &&
    d.brand===p.brand && d.category===p.category);
  if(!entry) return;
  const systems=Object.keys(entry.actions).join(' ');
  if(system) {
    const match=Object.entries(entry.actions).find(([key])=>key===system)?.[1];
    if(match) return { systems, function:match.action, source:match.source, setup:entry.product };
    return;
  }
  return { systems, function:entry.overview, source:entry.product, setup:undefined };
}
