// Keep guidance about this US controller separate from the merchant's kit.
export const garage={
  slug:'meross-smart-garage-door-opener',
  asin:'B084Z5QZR2',
  model:'MSG100',
  title:'Meross MSG100 Garage Door Opener Setup & Fit | FlowHome',
  description:'Does your opener need an accessory for the Meross MSG100? Check the motor, wired sensor and HomeKit version, then follow the app setup steps.',
  install:'https://www.meross.com/en-gc/support/fAQ/679.html',
  statusHelp:'https://www.meross.com/en-gc/support/FAQ/406.html',
  checker:'https://www.meross.com/en-gc/compatibility-check/garage-door-opener',
  accessory:'https://www.meross.com/en-gc/support/FAQ/79.html',
  kit:'https://shop.meross.com/products/smart-wifi-garage-door-opener',
  homeKit:'https://www.meross.com/en-gc/support/FAQ/205.html',
} as const;

export function isGarageKit(p:{slug?:unknown;asin?:unknown;model?:unknown;category?:unknown}){
  return p.slug===garage.slug&&p.asin===garage.asin&&p.model===garage.model&&p.category==='garage-door-opener';
}

export const garagePath='/product/'+garage.slug+'/#garage-check';
export function motorAdvice(value:string, accessoryConfirmed=false){
  // Only the manufacturer can determine fit. Never infer it from a brand,
  // an assistant, a listing title, or a URL supplied by a visitor.
  switch(value){
    case 'direct':return {hold:false,
      title:'Check the kit before ordering',
      text:'Match the US version, power supply and wired sensor. For Apple Home, confirm the HomeKit logo on the box.',
      action:'How to identify HomeKit',url:garage.homeKit};
    case 'accessory':
      if(accessoryConfirmed===true)return {hold:false,
        title:'Your opener still needs the accessory',
        text:'Match the US kit to your opener. Check what ships separately and add any extra cost to the kit price.',
        action:'Review accessory details',url:garage.accessory};
      return {hold:true,
      title:'Confirm the accessory first',
      text:'Ask Meross which accessory your exact opener needs and whether your US order qualifies. Check its cost before comparing kits.',
      action:'See accessory eligibility',url:garage.accessory};
    case 'unclear':return {hold:true,
      title:'Hold off on this kit',
      text:'A brand alone cannot confirm a match. Ask Meross or a qualified installer about your exact motor. For a gate, get separate confirmation from the manufacturer.',
      action:'Review the Meross guidance',url:garage.accessory};
    default:return undefined;
  }
}
