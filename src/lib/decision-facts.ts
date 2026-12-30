// Only use these editorial cues for the identity-checked models in cardComparisons.
// Their linked product records retain the requirements and source material.
type Detail = readonly [group:string, short:string, primary:string, setup:string, extra:string];
const headings:Record<string,readonly string[]>={
  camera:['Power','Placement','Recording'],
  speaker:['Assistant','Display','Check first'],
  light:['What changes','Connection','Check first'],
  switch:['Control','Wiring','Load'],
  lock:['Entry','Door hardware','Check first'],
  hub:['Main role','Devices to check','Before ordering'],
  heat:['Main use','Heating & cooling','Check first'],
  floor:['Navigation','Emptying','Before a run']
};
const facts:Record<string,Detail>={
 'tapo-c120-security-camera':['camera','Tapo C120','Plug-in. Keep the adapter indoors.','Indoor or outdoor. Plan a cable route.','Optional microSD up to 512 GB.'],
 'eufy-security-indoor-cam-c120':['camera','eufy C120','Plug-in. Needs an outlet.','Indoor only. Check model T8400.','Optional microSD up to 128 GB.'],
 'arlo-essential-outdoor-camera':['camera','Arlo Essential','Built-in battery. Recharge indoors.','Outdoor. Mount within reach for charging.','Check the recording plan and kit.'],
 'blink-outdoor-4':['camera','Blink Outdoor 4','Replaceable lithium AA batteries.','Outdoor. Needs an indoor Sync Module.','Local clips need a compatible module and storage.'],
 'echo-dot-5th-gen':['speaker','Echo Dot','Alexa','Voice only. No screen.','Confirm the exact voice command.'],
 'echo-show-8-3rd-gen':['speaker','Echo Show 8','Alexa','Built-in screen.','Check camera and calling support.'],
 'google-nest-hub-2nd-gen':['speaker','Nest Hub','Google Home','Built-in screen.','Check the device and action in Google Home.'],
 'philips-hue-white-color-starter-kit':['light','Hue kit','Two color bulbs.','Hue Bridge and compatible bulbs.','Two E26 sockets and space for the bridge.'],
 'wyze-bulb-color':['light','Wyze Bulb','Color and dimming.','E26 bulb on 2.4 GHz Wi-Fi.','Keep power on. Check fixture and dimmer limits.'],
 'govee-rgbic-led-strip-lights':['light','Govee H617C','Accent lighting along a surface.','Nearby Bluetooth control.','Measure the full 10 m strip path.'],
 'tp-link-kasa-smart-plug-mini':['light','Kasa Mini','On and off. Keeps your bulb.','Plug between outlet and lamp.','Lamp must restart when powered. Check load limits.'],
 'tp-link-kasa-smart-dimmer-hs220':['switch','Kasa HS220','Dimming and switching.','Needs a neutral wire.','Check dimmer and bulb compatibility.'],
 'tp-link-kasa-smart-light-switch-hs200':['switch','Kasa HS200','On and off schedules.','Needs a neutral wire.','Check permitted loads for the exact model.'],
 'amazon-smart-thermostat':['heat','Amazon','Alexa temperature control.','Verify HVAC compatibility.','Check C-wire or adapter requirements.'],
 'ecobee-smart-thermostat-premium':['heat','ecobee Premium','Use a second room sensor.','Verify HVAC compatibility.','Check wiring and sensor placement.'],
 'august-wifi-smart-lock':['lock','August Wi-Fi','Keep your exterior keys.','Retrofit a compatible deadbolt.','Check inside clearance.'],
 'schlage-encode-smart-wifi-deadbolt':['lock','Schlage Encode','Keypad entry.','Replace the deadbolt.','Check door dimensions and 2.4 GHz Wi-Fi.'],
 'yale-assure-lock-2-wifi':['lock','Yale Assure 2','Manage entry codes in the app.','Replace the deadbolt.','Confirm door fit and the Wi-Fi kit.'],
 'aeotec-smartthings-hub':['hub','Aeotec V3','SmartThings hub.','Check each SmartThings device.','Confirm the US hub and regional radios.'],
 'aqara-hub-m2':['hub','Aqara M2','Connect Aqara accessories.','Check Aqara Zigbee accessories.','Confirm which devices the hub can bridge.'],
 'switchbot-hub-2':['hub','SwitchBot Hub 2','Bridge supported devices.','Check SwitchBot Bluetooth or infrared commands.','Verify the exact action in your platform.'],
 'irobot-roomba-j7-plus':['floor','Roomba j7+','Camera-based obstacle recognition.','Clean Base.','Clear loose cords and leave dock space.'],
 'roborock-q5-plus':['floor','Roborock Q5+','LiDAR room mapping.','Auto-Empty Dock Pure.','Check dock clearance near an outlet.']
};
export function shortLabel(slug:string,fallback:string){return facts[slug]?.[1] ?? fallback;}
export function decisionRows(first:string,second:string){
 const a=facts[first],b=facts[second];
 if(!a||!b||a===b||a[0]!==b[0])return [];
 return headings[a[0]].map((label,i)=>({label,values:[a[i+2],b[i+2]]}));
}

// Highlight a meaningful difference before the store handoff. For the two
// C120s, placement matters more than two descriptions of plug-in power.
export function decisionHighlight(first:string,second:string){
 const rows=decisionRows(first,second);
 if([first,second].includes('switchbot-blind-tilt') && [first,second].includes('switchbot-hub-2')){
   return {label:'Role in your setup',values:[first,second].map(id=>id==='switchbot-blind-tilt'?
     'Motor for a twist wand.':'Hub for remote control.')};
 }
 const c120s=first.includes('c120') && second.includes('c120');
 return c120s ? rows.find(row=>row.label==='Placement') : rows.find(row=>row.values[0]!==row.values[1]);
}

export function pickerAction(slug:string,peers:string[],scope:string[]|null){
 const available=peers.some(id=>!scope||scope.includes(id));
 const broaden=!available && !!scope && peers.length>0;
 const entry=slug==='ring-video-doorbell-wired' && !peers.length;
 return {broaden,entry,heading:available?'Choose two models':entry?'Check your doorbell wiring':'Check the fit',
   action:entry?'Check wiring & price':'Check fit & price'};
}
