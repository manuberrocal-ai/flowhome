import assert from 'node:assert/strict';
import test from 'node:test';
import {starterPaths,alexaAlternative} from '../src/lib/guide-paths.ts';

test('First projects point to three distinct decisions without commercial parameters',()=>{
  assert.deepEqual(starterPaths.map(path=>path.href),[
    '/plans/smart-lamp/#lamp-control',
    '/plans/front-door/#camera-power',
    '/best/best-alexa-smart-home-devices/#existing-echo',
  ]);
  assert.equal(new Set(starterPaths.map(path=>path.title)).size,3);
});

test('Only the matching Alexa use cases have alternate setups',()=>{
  assert.equal(alexaAlternative('alexa-lamp').href,starterPaths[0].href);
  assert.equal(alexaAlternative('alexa-porch').href,'/plans/front-door/#cable');
  assert.equal(alexaAlternative('alexa-climate').href,'/calculator/');
  for (const id of ['alexa-voice','alexa-screen','alexa-door','unknown']){
    assert.equal(alexaAlternative(id),undefined);
  }
});
