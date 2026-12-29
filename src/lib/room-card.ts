import { devices, needsFit, planFor, systemNames, type Setup, type PlanItem } from './setup-plan.ts';
import { cameraKit } from './camera-kit.ts';

// The studio, the saved plan and the photograph must identify the same primary
// item. A companion hub or sensor can never become the model on the pin.
export function roomCard(s:Setup) {
  const plan=planFor(s);
  const kit=s.mode==='camera'?cameraKit(s):undefined;
  const primary:PlanItem|undefined=kit?.id??plan.items[0];
  const blocked=!plan.items.length;
  const profile=!!primary && !blocked && Object.hasOwn(devices,primary);
  const ready=!needsFit(s) && !blocked;
  const result={primary,profile,ready,blocked,
    title:'',note:'',guide:'',action:''};
  if(blocked){
    if(kit)result.note='This model has no verified support for '+systemNames[s.system]+'.';
    else result.note=plan.advice;
    result.title=plan.title;
    result.action=s.mode==='blinds'?'Review window type':'Review system';
    result.guide='#studio';
    return result;
  }
  if(!profile){
    result.guide=ready?'#studio-shopping':'#studio';
    result.action=ready?'Review room plan':'Check setup';
  }
  switch(primary){
    case 'nest':
      result.guide='/product/google-nest-hub-2nd-gen/#installation-checks';
      result.action='Check Nest Hub fit';
      result.title='Plan a Google display';
      result.note='Choose a spot near an outlet. Check the apps and devices you want to control.';
      break;
    case 'display':
      result.title='Do you need a screen?';
      result.note='Allow space for the display and check the Alexa services you use.';
      break;
    case 'robot':
      result.title='Will the dock fit?';
      result.note='Check the clearance in front of the base and the height of your thresholds.';
      break;
    case 'botVacuum':
      result.title='Floors and sofas';
      result.note='Check the dock space and whether you need the handheld vacuum too.';
      break;
    case 'botPlug':
      result.title='Switch a lamp on and off';
      result.note='Check that your lamp turns back on when power returns. A plug won’t dim it.';
      break;
    case 'botAir':
      result.title='Plan the airflow';
      result.note='Compare coverage for your room and check the cost of a replacement filter.';
      break;
    case 'retrofit':case 'botLock':
      result.title='Keep your outside key';
      result.note='Check your existing deadbolt and inside clearance against the fit guide.';
      break;
    case 'roller':
      result.title='Measure the opening';
      result.note='Check the width, drop and mount. This replaces the shade.';
      break;
    case 'curtain':
      result.title='Check the curtain rail';
      result.note='Match the U track and count how many panels need to move independently.';
      break;
    case 'camera':case 'tapo':
      result.note=primary==='tapo'?'Check that the power cable can reach an indoor adapter.':
        'Check which Sync Module is in the box before choosing local storage.';
      result.guide='/plans/front-door/#camera-power';
      result.action='Compare camera kits';
      break;
    case 'bulb':
      if(s.mode==='bedside'){
        result.title='Light one bedside lamp';
        result.note='Check the socket and shade clearance. Leave the lamp switched on for app control.';
        result.guide='/product/wyze-bulb-color/#installation-checks';
        result.action='Check Wyze bulb fit';
      }
      break;
  }
  return result;
}
