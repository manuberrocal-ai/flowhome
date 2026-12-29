import {buildAffiliateUrl,buildSearchUrl,nestReference} from './amazon.ts';

// A search is a choice of sellers, never a confirmed product, quote or cart line.
// The old Nest identifier is kept only to recognize existing lists and model evidence.
export {nestReference};
const options=[
  {slug:'google-nest-hub-2nd-gen',asin:nestReference,query:'Google Nest Hub 2nd Gen 7 inch smart display',
    check:'Look for the 7-inch Nest Hub (2nd gen), not the first generation or Nest Hub Max. Confirm a US power adapter and warranty.'},
  {slug:'wyze-bulb-color',asin:'B08WZN4JW2',query:'Wyze Bulb Color E26',
    check:'Check the E26 base, color support and number of bulbs in the box.'},
  {slug:'ecobee-smart-thermostat-premium',asin:'B09XXTQP3B',query:'ecobee Smart Thermostat Premium with SmartSensor',
    check:'Choose Premium and check whether the box includes a room SmartSensor. Confirm wiring compatibility first.'},
  {slug:'switchbot-blind-tilt',asin:'B0B4D95FZW',query:'SwitchBot Blind Tilt motor solar panel',
    check:'Check the motor count and whether the pack includes a solar panel or hub. Match the wand before ordering.'},
] as const;
type Model={slug?:string;asin?:string};
export function sellerOptions(model:Model) {
  const entry=options.find(x=>x.slug===model.slug&&x.asin===model.asin);
  return entry && {affiliateUrl:buildSearchUrl(entry.query),check:entry.check};
}
export function isSearchOnly(model:Model) {
  return model.asin===nestReference && model.slug===options[0].slug;
}
export function approvedDestination(model:Model) {
  if(model.asin===nestReference) return isSearchOnly(model)?sellerOptions(model)?.affiliateUrl:undefined;
  return model.asin && /^[A-Z0-9]{10}$/.test(model.asin)?buildAffiliateUrl(model.asin):undefined;
}
export function modelSearchAllowed(href:string,slug:string,placement:string) {
  const entry=options.find(x=>x.slug===slug);
  return !!entry && (isSearchOnly(entry) ? placement!=='model_options' : placement==='model_options') && href===buildSearchUrl(entry.query);
}
