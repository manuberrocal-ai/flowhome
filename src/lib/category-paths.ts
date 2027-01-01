// Editorial shortcuts. Keep purchase URLs, prices and eligibility in their existing components.
type Choice = readonly [icon:string, label:string, detail:string, href:string];
type Paths = {room:'entryway'|'living-room'|'bedroom'; question:string; answer?:string; choices:readonly Choice[]};

const c120='/compare/eufy-security-indoor-cam-c120-vs-tapo-c120-security-camera/';
const echo='/compare/echo-dot-5th-gen-vs-echo-show-8-3rd-gen/';
const hubs='/compare/aqara-hub-m2-vs-switchbot-hub-2-vs-aeotec-smartthings-hub/';
const front='/plans/front-door/';
const lamp='/compare/smart-plug-vs-smart-bulb/';
const alexa='/best/best-alexa-smart-home-devices/';
const garage='/product/meross-smart-garage-door-opener/';

const paths:Record<string, Paths>={
  'security-camera':{room:'entryway',
    question:'Which C120 can I use outside?',
    answer:'The Tapo C120 can go outside with its power adapter indoors. The eufy Indoor Cam C120 belongs inside. For a porch without a cable route, consider a battery camera.',
    choices:[
    ['cable','Porch with plug-in power','Check the Tapo C120 and indoor adapter',c120+'#porch'],
    ['battery','Outside on batteries','Compare Blink Outdoor 4 and Arlo Essential','/compare/blink-outdoor-4-vs-arlo-essential-outdoor-camera/'],
    ['camera','Inside the house','Compare the two C120 cameras',c120],
  ]},
  'smart-blinds':{room:'bedroom',
    question:'Can I automate my existing blinds?',
    answer:'SwitchBot Blind Tilt turns the wand on compatible horizontal blinds. If you pull a cord or chain, check which motor fits that mechanism.',
    choices:[
    ['blinds','A wand that tilts the slats','Measure the wand for SwitchBot Blind Tilt','/plans/automate-blinds/#wand'],
    ['compare','A cord, chain or curtain track','Find the right type of motor','/plans/automate-blinds/#window-types'],
  ]},
  'smart-hub':{room:'living-room',
    question:'How do I choose a smart hub?',
    answer:'List the devices you own. Check each model against the hub’s support list, even if both boxes say Zigbee or Matter.',
    choices:[
    ['devices','A mix of devices','Check Matter and Zigbee requirements','/best/best-smart-hubs-for-matter-zigbee/'],
    ['hub','I already have a hub in mind','Compare Aqara, SwitchBot and Aeotec',hubs],
  ]},
  'smart-thermostat':{room:'living-room',
    question:'Will a smart thermostat pay for itself?',
    answer:'Check heating and cooling compatibility first. Then compare the installed cost after rebates with your estimated annual savings.',
    choices:[
    ['thermometer','Which model fits my system?','Compare Amazon and ecobee','/compare/amazon-smart-thermostat-vs-ecobee-smart-thermostat-premium/'],
    ['solar','When could it pay for itself?','Estimate savings after installation and rebates','/calculator/'],
  ]},
  'robot-vacuum':{room:'living-room',question:'What matters on your floors?',choices:[
    ['floor-cord','Navigation and dock space','Check what to clear before the first run','/best/best-robot-vacuums-for-smart-homes/'],
    ['cleaning','Choosing between two robots','Compare Roomba j7+ and Roborock Q5+','/compare/roborock-q5-plus-vs-irobot-roomba-j7-plus/'],
  ]},
  'smart-lock':{room:'entryway',question:'What can you change on the door?',choices:[
    ['lock','Keep or replace the deadbolt','Compare August, Schlage and Yale','/compare/august-wifi-smart-lock-vs-schlage-encode-smart-wifi-deadbolt-vs-yale-assure-lock-2-wifi/'],
    ['entryway','I rent my home','Check reversible options and permissions','/best/best-smart-home-devices-for-renters/'],
  ]},
  'smart-lighting':{room:'bedroom',question:'How do you want to change the light?',choices:[
    ['plug','Switch a lamp on and off','Choose between a plug and a bulb',lamp],
    ['lighting','Change the color or mood','Compare Hue, Govee and Wyze','/compare/philips-hue-white-color-starter-kit-vs-govee-rgbic-led-strip-lights-vs-wyze-bulb-color/'],
  ]},
  'smart-display':{room:'living-room',question:'Which assistant do you use?',choices:[
    ['voice','Alexa','Decide if an Echo Show is worth the screen',echo],
    ['studio','Google Home','Check what a Nest Hub can show','/review/google-nest-hub-2nd-gen-review/'],
  ]},
  'smart-speaker':{room:'living-room',
    question:'Do I need a screen for Alexa?',
    answer:'An Echo Dot handles voice commands for compatible devices. For a live camera view, check whether your camera works with an Echo Show.',
    choices:[
    ['voice','Control my devices by voice','Choose a device for each task',alexa],
    ['studio','Show a camera or a timer','Compare an Echo Dot with an Echo Show',echo],
  ]},
  'smart-plug':{room:'bedroom',question:'What should your lamp do?',choices:[
    ['plug','Turn on with a schedule','Check if your lamp restarts after power returns','/plans/smart-lamp/'],
    ['lighting','Dim or change color','Compare a smart plug with a bulb',lamp],
  ]},
  'video-doorbell':{room:'entryway',question:'What do you need at the door?',choices:[
    ['doorbell','A doorbell visitors can press','Check the wiring for Ring Video Doorbell Wired','/product/ring-video-doorbell-wired/#installation-checks'],
    ['camera','A view of the approach','Compare doorbells and cameras',front],
  ]},
  'garage-door-opener':{room:'entryway',
    question:'Can I keep my garage door opener?',
    answer:'The Meross MSG100 adds phone control to compatible openers. Check the model on the motor to see if you need an accessory.',
    choices:[
    ['remote','I know the motor model','Check the Meross MSG100 against your opener',garage+'#garage-check'],
    ['cable','I need to plan the installation','Review the sensor and cable layout',garage+'#garage-setup'],
  ]},
  'motion-sensor':{room:'living-room',
    question:'Which hub works with the Aqara P1?',
    answer:'For the Aqara Motion Sensor P1, start with an Aqara Zigbee 3.0 hub. Check that your exact hub lists the P1 before buying.',
    choices:[
    ['motion','I have a hub','Check the Aqara P1 requirements','/product/aqara-motion-sensor-p1/#installation-checks'],
    ['hub','I need to pick one','Review hub and sensor compatibility','/best/best-smart-hubs-for-matter-zigbee/'],
  ]},
  'air-purifier':{room:'bedroom',question:'What do you need to check?',choices:[
    ['air','Filter and placement','Review the Levoit Core 300S setup','/product/levoit-core-300s-air-purifier/#installation-checks'],
    ['devices','Control from my phone','Check which connected features are documented','/product/levoit-core-300s-air-purifier/#compatibility-checks'],
  ]},
};
export function categoryPaths(slug:string):Paths|undefined {
  return Object.hasOwn(paths,slug)?paths[slug]:undefined;
}
