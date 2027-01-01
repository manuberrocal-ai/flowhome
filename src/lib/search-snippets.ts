// Keep site navigation labels short. Search and sharing previews can explain the buying decision.
type Snippet = {title:string; description:string};
const categories = new Map<string,Snippet>([
  ['garage-door-opener', {
    title: 'Can You Make Your Garage Door Opener Smart? | FlowHome',
    description: 'Want phone control for your existing opener? Find the motor model, check whether the Meross MSG100 needs an accessory and plan the wired sensor route.',
  }],
  ['motion-sensor', {
    title: 'Which Hub Does the Aqara Motion Sensor P1 Need? | FlowHome',
    description: 'Already have a smart hub? Check the Aqara P1 requirements and decide where to put the sensor. Starting from scratch? See how to choose a hub.',
  }],
  ['security-camera', {
    title: 'Home Security Cameras by Location and Power | FlowHome',
    description: 'Can a cable reach an indoor outlet from your porch? Compare plug-in and battery cameras for outdoor use, or choose between the two C120 models indoors.',
  }],
  ['smart-blinds', {
    title: 'Smart Blinds for a Tilt Wand, Cord or Chain | FlowHome',
    description: 'Check what moves your blinds before you order a motor. See what to measure for SwitchBot Blind Tilt and where to look for cord or chain options.',
  }],
  ['smart-hub', {
    title: 'Choosing a Smart Hub for Matter or Zigbee | FlowHome',
    description: 'Start with the devices you own. Check their Matter and Zigbee requirements, then compare hubs from Aqara, SwitchBot and Aeotec.',
  }],
  ['smart-speaker', {
    title: 'Alexa Smart Speakers: Do You Need a Screen? | FlowHome',
    description: 'Choose an Alexa device for voice control, or compare an Echo Dot with an Echo Show if you want to see a timer or a camera feed.',
  }],
  ['smart-thermostat', {
    title: 'Smart Thermostats: System Fit and Savings | FlowHome',
    description: 'Compare Amazon and ecobee thermostats for your heating and cooling system. Estimate how installation costs and rebates affect your payback time.',
  }],
]);

export function categorySnippet(slug:string) {
  return categories.get(slug);
}

export function productSnippet(product:{slug:string; asin:string}):Snippet|undefined {
  if(product.slug==='tp-link-kasa-smart-light-switch-hs200' && product.asin==='B01EZV35QU') return {
    title: 'Kasa HS200 Light Switch: Do You Need a Neutral Wire? | FlowHome',
    description: 'The Kasa HS200 needs a neutral wire and 2.4 GHz Wi-Fi. Check whether on/off control and schedules are enough for the lights in this room.',
  };
  if(product.slug==='yale-assure-lock-2-wifi' && product.asin==='B0CPLS7F28') return {
    title: 'Yale Assure Lock 2 Wi-Fi: Door Fit and Remote Access | FlowHome',
    description: 'Want to manage entry codes while away from home? Check your door dimensions and confirm which Wi-Fi module comes with the Yale kit before you order.',
  };
}
