import { getInstallationEvidence } from './product-installation.ts';

type DockDevice = {slug?:string; model?:unknown; category?:string; brand?:unknown; asin?:unknown; installation?:unknown};

// Conservative whole-inch targets, rounded up from the larger of each manual's US and metric distances.
// Tie each short instruction to the exact US bundle and its manufacturer manual.
const docks=[
  {slug:'irobot-roomba-j7-plus',brand:'iRobot',asin:'B094NYHTMF',model:'iRobot Roomba j7+',
   url:'https://prod-help-content.care.irobotapi.com/files/og-online-only/j7-robot-plusadd-na-onlineonly.pdf',
   name:'Roomba j7+',inches:{front:48,side:20,above:12},front:'4 ft',side:'1.5 ft',above:'1 ft',check:'Keep the base at least 4 ft from stairs and out of direct sunlight.'},
  {slug:'roborock-q5-plus',brand:'Roborock',asin:'B09NM56KJM',model:'Roborock Q5+ Robot Vacuum',
   url:'https://support.roborock.com/hc/en-us/article_attachments/5983654392089',
   name:'Roborock Q5+',inches:{front:60,side:20,above:40},front:'4.9 ft',side:'1.6 ft',above:'3.3 ft',check:'Use a hard, level floor. Attach the base with the six included screws.'}
];
export function dockFit(p:DockDevice,now=new Date()){
  const evidence=getInstallationEvidence(p,now);
  if(evidence?.assessment!=='light-setup'||p.category!=='robot-vacuum')return undefined;
  return docks.find(d=>d.slug===p.slug && d.brand===p.brand && d.asin===p.asin && d.model===p.model && evidence.sources.some(s=>s.url===d.url));
}

export const spaces = ['front','side','above'] as const;
type Space = typeof spaces[number];
export function measureDock(target:Record<Space,number>, input:Record<Space,string>) {
  const missing:Space[]=[];
  const short:Space[]=[];
  for(const axis of spaces){
    const value=input[axis]?.trim();
    if(!/^\d+(\.\d+)?$/.test(value) || !Number.isFinite(Number(value))) missing.push(axis);
    else if(Number(value)<target[axis]) short.push(axis);
  }
  return {missing,short,met:!missing.length && !short.length};
}
