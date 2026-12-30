// These are decisions, not store visits. Keep analytics parameters out of internal links.
const lamp='/plans/smart-lamp/#lamp-control';
const camera='/plans/front-door/';
export const starterPaths=[
  {icon:'lighting',title:'Control a lamp',description:'Compare a plug with a dimmable bulb.',href:lamp},
  {icon:'camera',title:'See the front door',description:'Choose battery or plug-in power.',href:camera+'#camera-power'},
  {icon:'voice',title:'Use an Echo I own',description:'Find an accessory for a specific task.',href:'/best/best-alexa-smart-home-devices/#existing-echo'},
] as const;

// Caller has already checked the selected US model with alexaChoice.
export function alexaAlternative(id:string){
  if(id==='alexa-climate')return {href:'/calculator/',text:'Would a thermostat pay for itself?'};
  if(id==='alexa-lamp')return {href:lamp,text:'Need dimming? Compare a plug and a bulb'};
  if(id==='alexa-porch')return {href:camera+'#cable',text:'Prefer plug-in power? Check the Tapo C120'};
}
