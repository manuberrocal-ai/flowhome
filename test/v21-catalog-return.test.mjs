import test from 'node:test';
import assert from 'node:assert/strict';
import {saveCatalog,readCatalog,forgetCatalog,catalogUrl,catalogResume,suggestedRoom,describeCatalog} from '../src/lib/catalog-return.ts';
function session(run) {
  const map=new Map();
  globalThis.sessionStorage={getItem:key=>map.get(key),setItem:(key,value)=>map.set(key,value),removeItem:key=>map.delete(key)};
  try{run(map)}finally{delete globalThis.sessionStorage}
}
test('Return preserves constraints and keeps a single Alexa match separate from a pending model',()=>session(()=>{
  saveCatalog('porch','battery',{system:'alexa',task:'entry',installation:'light-setup',limit:'150',category:'security-camera',stock:true},['blink-outdoor-4']);
  const state=readCatalog();
  assert.equal(suggestedRoom(),'camera');
  assert.equal(state.count,1);
  assert.equal(catalogUrl(state),'/products/?need=porch&power=battery&category=security-camera&setup=light-setup&task=entry&system=alexa&limit=150&stock=1#catalog-results');
  assert.ok(describeCatalog(state).filters.includes('Alexa'));
  assert.equal(readCatalog(state.time+3600000),undefined);
  assert.equal(readCatalog(state.time-1),undefined);
  forgetCatalog();
  assert.equal(readCatalog(),undefined);
}));
test('Only a same-tab return restores a term and mobile page, never a different search',()=>session(()=>{
  saveCatalog('lighting','battery',{query:'bulb with Alexa',system:'alexa'},['wyze-bulb-color'],12);
  const state=readCatalog();
  assert.equal(state.power,'');
  const url=new URL(catalogUrl(state),'https://flowhome.dev');
  assert.equal(url.searchParams.has('q'),false);
  assert.equal(catalogResume(url.searchParams).filters.query,'bulb with Alexa');
  assert.equal(catalogResume(url.searchParams).shown,12);
  url.searchParams.set('system','apple');
  assert.equal(catalogResume(url.searchParams),undefined);
  saveCatalog('','',{query:'test@example.com'});
  assert.equal(readCatalog(),undefined);
}));
test('Reload during rendering can reuse the original return URL until the selection changes or expires',()=>session(map=>{
  saveCatalog('','',{query:'robot vacuum'},['roborock-q5-plus']);
  const earlier=readCatalog();
  earlier.time-=60000;
  map.set([...map.keys()][0],JSON.stringify(earlier));
  const url=new URL(catalogUrl(earlier),'https://flowhome.dev');
  saveCatalog('','',{query:'robot vacuum'},['roborock-q5-plus','irobot-roomba-j7-plus']);
  const restored=catalogResume(url.searchParams);
  assert.equal(restored.filters.query,'robot vacuum');
  assert.equal(restored.count,2);
  assert.equal(restored.time,earlier.time);
  assert.equal(readCatalog(earlier.time+3600000),undefined);
  saveCatalog('','',{query:'camera'},['blink-outdoor-4']);
  assert.equal(catalogResume(url.searchParams),undefined);
}));
test('Untrusted state never supplies a store URL or overrides a filter',()=>session(map=>{
  saveCatalog('entry','',{task:'entry'},['x']);
  const key=[...map.keys()][0];
  const current=readCatalog();
  for(const attack of [{...current,models:['https://example.org']},{...current,power:'battery'},{...current,filters:{system:'not-a-system'}},{...current,time:'1'}]){
    map.set(key,JSON.stringify(attack));assert.equal(readCatalog(),undefined);
  }
  map.set(key,'{');
  assert.equal(readCatalog(),undefined);
}));
test('Unavailable session storage still allows browsing',()=>{
  saveCatalog('entry');
  assert.equal(readCatalog(),undefined);
  forgetCatalog();
});
