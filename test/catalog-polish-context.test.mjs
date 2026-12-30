import assert from 'node:assert/strict';
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { createRequire } from 'node:module';
import { pathToFileURL } from 'node:url';
import test from 'node:test';
import ts from 'typescript';
import { rememberTask } from '../src/lib/compare-scope.ts';
import { saveCatalog } from '../src/lib/catalog-return.ts';
import { budgetIntent } from '../src/lib/buyer-budget.ts';
import { quizCameraContext, requestedPair } from '../src/lib/catalog-filter.js';
import { experimental_AstroContainer as AstroContainer } from 'astro/container';
import { parse } from 'yaml';
import { getInstallationEvidence, getInstallationSummary } from '../src/lib/product-installation.ts';
import { getIdentityClaim } from '../src/lib/product-identity.ts';
import { catalogDecision, matchesCatalogQuery, isWindowSearch, updateWindowPaths, windowSearchSystem } from '../src/lib/catalog-filter.js';
import { priceFeedback, showPricePaths, updateChoiceCounts, showSuggestions, showPending } from '../src/lib/catalog-feedback.js';

const astroRequire = createRequire(import.meta.resolve('astro/package.json'));
const { transform } = await import(pathToFileURL(astroRequire.resolve('@astrojs/compiler-rs')).href);
function componentModule(url) {
  const compiled = transform(readFileSync(url, 'utf8'), { filename: url.pathname, internalURL: 'astro/compiler-runtime', resolvePath: specifier => specifier });
  const code = ts.transpileModule(compiled.code, { compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.ESNext } }).outputText
    .replace(/from (["'])astro\/compiler-runtime\1/g, `from ${JSON.stringify(import.meta.resolve('astro/compiler-runtime'))}`)
    .replace(/from (["'])(\.[^"']+)\1/g, (_match, _quote, path) => {
      if (path.endsWith('.astro')) return `from ${JSON.stringify(componentModule(new URL(path, url)))}`;
      const resolved = ['.ts', '.js'].map(extension => new URL(path + extension, url)).find(candidate => existsSync(candidate));
      assert.ok(resolved, path);
      return `from ${JSON.stringify(resolved.href)}`;
    });
  return `data:text/javascript;base64,${Buffer.from(code).toString('base64')}`;
}
const { default: ProductCard } = await import(componentModule(new URL('../src/components/ProductCard.astro', import.meta.url)));
const container = await AstroContainer.create();
const directory = new URL('../src/content/products/', import.meta.url);
const products = readdirSync(directory).filter(file => file.endsWith('.yaml')).map(file => parse(readFileSync(new URL(file, directory), 'utf8')));
const escape = value => value.replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;').replaceAll("'", '&#39;').replaceAll('"', '&quot;');

test('every card retains full requirements, role conditions and sources; duplicate summaries occur only in the checklist', async () => {
  for (const product of products) {
    const html = await container.renderToString(ProductCard, { props: { product } });
    const details = html.match(/<details\b[^>]*data-product-setup-details[\s\S]*?<\/details>/)?.[0];
    const installation = getInstallationEvidence(product);
    assert.ok(details, product.slug);
    const checklist = details.match(/<ul[^>]*aria-label="Full setup checklist"[\s\S]*?<\/ul>/)?.[0];
    for (const requirement of installation.requirements) assert.ok(checklist.includes(escape(requirement)), product.slug);
    const summary = getInstallationSummary(installation);
    if (installation.requirements.includes(summary)) {
      assert.doesNotMatch(details, /First setup check/);
      assert.equal(details.split(escape(summary)).length - 1, 1, product.slug);
    } else {
      assert.match(details, /First setup check/);
      assert.ok(details.includes(escape(summary)), product.slug);
    }
    const role = getIdentityClaim(product, 'role');
    if (role) assert.ok(details.includes(escape(role.conditions)), product.slug);
    assert.ok(details.includes(`/product/${product.slug}/#installation-checks`));
    assert.ok(html.indexOf('data-critical-setup') < html.indexOf('data-product-setup-details'));
  }
});

test('Aeotec fallback appears once in the expanded checklist while a distinct summary is preserved', async () => {
  const aeotec = products.find(product => product.slug === 'aeotec-smartthings-hub');
  for (const summary of [undefined, aeotec.installation.requirements[0], 'A distinct documentary summary retained for this fixture.']) {
    const product = { ...aeotec, installation: { ...aeotec.installation, summary } };
    const html = await container.renderToString(ProductCard, { props: { product } });
    const details = html.match(/<details\b[^>]*data-product-setup-details[\s\S]*?<\/details>/)[0];
    assert.equal(details.split(escape(aeotec.installation.requirements[0])).length - 1, 1);
    if (summary && !aeotec.installation.requirements.includes(summary)) assert.ok(details.includes(summary));
  }
});

const catalog = readFileSync(new URL('../src/pages/products/index.astro', import.meta.url), 'utf8');
// Execute the actual update body, with only its DOM inputs replaced by fixtures.
const updateBody = catalog.match(/const update = \(\) => \{([\s\S]*?)\n {6}\};/)[1];
const update = new Function('document', 'location', 'allowedCategories', 'search', 'category', 'installation', 'count', 'empty', 'reset', 'chips', 'guide', 'robotResearch', 'matchesCatalogQuery', 'window','task','system','limit','extras','quiet','more','shown','stock','stockControl','catalogDecision','updateChoiceCounts','showSuggestions','showPending','isWindowSearch','updateWindowPaths','windowSearchSystem',
  'priceFeedback','showPricePaths','priceFilter','priceNote','priceSummary','paths','rememberTask','saveCatalog','budgetIntent','quizCameraContext','requestedPair','pairs',
  ts.transpileModule(updateBody, { compilerOptions: { target: ts.ScriptTarget.ES2022 } }).outputText);
function fixture(narrow = false) {
  const items = products.map(product => ({ hidden: false, querySelector:()=>null, querySelectorAll:()=>[], dataset: { ...product, installation: getInstallationEvidence(product)?.assessment ?? '' } }));
  const allowedCategories = [...new Set(['', ...products.map(p => p.category)])];
  const search = { value: '' }, category = { value: '', options: allowedCategories.map(value => ({ value, dataset:{}, textContent:value })), append(option) { this.options.push(option); } }, installation = { value: '', options:[] };
  const count = {}, empty = {}, reset = {}, robotResearch = {};
  const quiz = {}, task={value:'',options:[]}, system={value:'',options:[]}, limit={value:'',options:[]};
  const wand = {dataset:{windowKind:'wand'}};
  const panel = {querySelector:()=>({}),querySelectorAll:()=>[wand]};
  const removeBudget={hidden:true};
  const document = { getElementById:id=>id==='remove-typed-budget'?removeBudget:null, querySelector: selector=>selector==='[data-catalog-quiz]' ? quiz : selector==='[data-window-paths]' ? panel : null, querySelectorAll: selector => selector === '[data-catalog-item]' ? items : [], createElement: () => ({}) };
  const stock={checked:false}, stockControl={querySelector:()=>({})};
  const priceFilter={}, priceNote={}, priceSummary={}, paths={dataset:{}, replaceChildren(){}, append(){}};
  return { panel,wand,stock,stockControl,quiz,task,system,limit,items, count, search, category, installation, empty, reset, robotResearch, priceFilter, priceNote, priceSummary,
    run: () => update(document, { search: '' }, allowedCategories, search, category, installation, count, empty, reset, [], null, robotResearch, matchesCatalogQuery, {setTimeout(){},matchMedia:()=>({matches:narrow})}, task,system,limit,[task,system,limit], 0, {},6,stock,stockControl,catalogDecision,updateChoiceCounts,showSuggestions,showPending,isWindowSearch,updateWindowPaths,windowSearchSystem,
      priceFeedback,showPricePaths,priceFilter,priceNote,priceSummary,paths,rememberTask,saveCatalog,budgetIntent,quizCameraContext,requestedPair,new Map()),removeBudget };
}

test('typed camera placement, power and USD budget reach the quiz without putting raw text in its URL',()=>{
  const state=fixture();
  state.search.value='outdoor camera with no battery under $100';
  state.system.value='alexa';
  state.run();
  const url=new URL(state.quiz.href,'https://flowhome.dev');
  assert.deepEqual(Object.fromEntries(url.searchParams),{goal:'security',space:'camera',power:'outlet',placement:'outdoor',ecosystem:'alexa',budget:'under99.99'});
  assert.equal(state.removeBudget.hidden,false);
  state.search.value='wired doorbell camera';
  state.run();
  assert.equal(state.quiz.href,'/quiz/?goal=security&space=doorbell&ecosystem=alexa');
  assert.equal(state.removeBudget.hidden,true);
});

test('price cap and coverage react to new and expired evidence without relaxing the buyer’s limit',()=>{
  const state=fixture();
  state.run();
  assert.ok(state.priceFilter.hidden && state.priceSummary.hidden);
  assert.match(state.priceNote.textContent,/No verified prices/);
  const row=state.items[0];
  row.dataset.price='47';
  row.dataset.until=new Date(Date.now()+60_000).toISOString();
  state.run();
  assert.equal(state.priceFilter.hidden,false);
  assert.match(state.priceNote.textContent,/1 of 28/);
  state.limit.value='50';
  state.run();
  assert.equal(state.count.textContent,'1 product of 28');
  row.dataset.until=new Date(0).toISOString();
  state.run();
  assert.equal(state.count.textContent,'0 products of 28');
  assert.equal(state.limit.value,'50');
  assert.equal(state.priceFilter.hidden,false);
  assert.match(state.priceNote.textContent,/No verified prices/);
});

test('both catalog layouts retain the room, system and item cap across quiz and window handoffs',()=>{
  for(const narrow of [true,false]) {
    const state=fixture(narrow);
    state.search.value='bedroom blinds Alexa';
    state.limit.value='150';
    state.run();
    assert.equal(state.quiz.href,'/quiz/?goal=comfort&space=blinds&ecosystem=alexa&budget=under150');
    assert.equal(state.wand.href,'/#studio-window-wand-alexa');
    state.system.value='google';
    state.run();
    assert.equal(state.wand.href,'/#studio-window-wand-google');
    state.search.value='';
    state.category.value='video-doorbell';
    state.run();
    assert.equal(state.panel.hidden,true);
    assert.equal(state.quiz.href,'/quiz/?goal=security&space=doorbell&ecosystem=google&budget=under150');
  }
});

test('Stock filters require an unexpired check and recover all results on expiry',()=>{
  const state=fixture();
  state.run();
  assert.equal(state.stockControl.hidden,true);
  const offer={dataset:{expiresAt:new Date(Date.now()+60000).toISOString()},matches:()=>false,querySelector:()=>({})};
  state.items[0].querySelectorAll=()=>[offer];
  state.stock.checked=true;
  state.run();
  assert.equal(state.count.textContent,'1 product of 28');
  assert.equal(state.reset.disabled,false);
  assert.equal(state.stockControl.hidden,false);
  offer.dataset.expiresAt='2020-01-01T00:00:00Z';
  state.run();
  assert.equal(state.stock.checked,false);
  assert.equal(state.count.textContent,'28 products of 28');
});

test('catalog updates include new rows in queries, totals, filters and removal without guessing setup', () => {
  const state = fixture(); state.run(); assert.equal(state.count.textContent, '28 products of 28');
  state.items.push({ hidden: false, querySelector:()=>null, querySelectorAll:()=>[], dataset: { name: 'Demo New Cleaner', brand: 'Fixture', model: 'DEMO-B', category: 'robot-vacuum', installation: '' } });
  state.search.value = 'demo-b'; state.run(); assert.equal(state.count.textContent, '1 product of 29');
  state.category.value = 'robot-vacuum'; state.run(); assert.equal(state.count.textContent, '1 product of 29');
  state.installation.value = 'plug-and-play'; state.run(); assert.equal(state.empty.hidden, false);
  state.search.value = ''; state.category.value = ''; state.installation.value = ''; state.run(); assert.equal(state.count.textContent, '29 products of 29');
  state.items.pop(); state.run(); assert.equal(state.count.textContent, '28 products of 28');
});

test('robot research follows relevant results/category and returns after reset or restored filters', () => {
  const state = fixture();
  for (const [query, category, setup, expectedHidden, expectedEmpty] of [
    ['', '', '', false, false],
    ['Kasa', '', '', true, false],
    ['no-such-model', 'smart-hub', '', true, true],
    ['', 'smart-hub', '', true, false],
    ['Roborock', '', '', false, false],
    ['no-such-model', 'robot-vacuum', '', false, true],
    ['', '', 'advanced', true, false],
    ['', '', '', false, false],
    ['Kasa', '', '', true, false],
  ]) {
    state.search.value = query;
    state.category.value = category;
    state.installation.value = setup;
    state.run();
    assert.equal(state.robotResearch.hidden, expectedHidden, `${query}/${category}/${setup}`);
    assert.equal(state.empty.hidden, !expectedEmpty);
  }
});

test('editorial paths remain in no-JS markup and category directory offers a permanent alternative', () => {
  assert.match(catalog, /<section[^>]*data-catalog-robot-research>/);
  assert.doesNotMatch(catalog.match(/<section[^>]*data-catalog-robot-research>/)[0], /\bhidden\b/);
  for (const path of ['/best/best-robot-vacuums-for-smart-homes/', '/review/roborock-q5-plus-review/', '/review/irobot-roomba-j7-plus-review/', '/compare/roborock-q5-plus-vs-irobot-roomba-j7-plus/']) assert.ok(catalog.includes(`href="${path}"`));
  assert.match(catalog, /<details class="catalog-guide-directory/);
  assert.match(catalog, /categories.map\(category => <a href=\{'\/category\/' \+ category \+ '\/'\}/);
  assert.match(catalog, /id="catalog-empty-reset"/);
  assert.match(catalog, /window.addEventListener\('popstate',[\s\S]*?restore\(\);\s*update\(\);/);
});

test('catalog carries the selected task and hard constraints to the quiz', () => {
  const state = fixture();
  state.task.value='lamp'; state.system.value='alexa'; state.limit.value='50'; state.installation.value='plug-and-play';
  state.run();
  assert.equal(state.quiz.href,'/quiz/?goal=comfort&space=lamp&ecosystem=alexa&budget=under50&installation=plug-and-play');
  assert.equal(state.empty.hidden,false);
  state.task.value=state.system.value=state.limit.value=state.installation.value='';
  state.run();
  assert.equal(state.quiz.href,'/quiz/');
  assert.equal(state.count.textContent,'28 products of 28');
  state.task.value='blinds';
  state.run();
  assert.equal(state.quiz.href,'/quiz/?goal=comfort&space=blinds');
  assert.equal(state.count.textContent,'1 product of 28');
  state.system.value='apple';
  state.run();
  assert.equal(state.empty.hidden,false);
  assert.equal(state.count.textContent,'0 products of 28');
  assert.equal(state.quiz.href,'/quiz/?goal=comfort&space=blinds&ecosystem=apple');
});
