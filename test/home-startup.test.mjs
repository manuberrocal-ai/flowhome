import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdir, readFile, writeFile, mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { bundleHome } from '../scripts/config/home-startup.mjs';

const moduleTag = name => '<script type="module" src="/_astro/' + name + '.js"></script>';
async function fixture(t) {
  const root = await mkdtemp(join(tmpdir(), 'flowhome-start-'));
  t.after(() => rm(root, { recursive: true, force: true }));
  const assets = join(root, '_astro');
  await mkdir(assets);
  await writeFile(join(root, 'package.json'), '{"type":"module"}');
  const put = (name, source) => writeFile(join(assets, name + '.js'), source);
  const inline = '<script type="application/ld+json">{"name":"FlowHome"}</script>';
  const html = '<head>' + inline + '</head><body>' + moduleTag('header') + '<main>Shop</main>' +
    moduleTag('home') + moduleTag('header') + '</body>';
  const page = join(root, 'index.html');
  await writeFile(page, html);
  await put('state', 'export const visits = [];');
  await put('shared', 'export {visits} from "./state.js";');
  await put('header', 'import {visits} from "./shared.js"; visits.push("first");');
  await put('home', 'import {visits} from "./shared.js"; visits.push("second"); if (visits.length > 9) import("./planner.js");');
  await put('planner', 'throw Error("Planner ran during startup");');
  return { root, page, assets, html, inline, put };
}

test('homepage starts in document order and shares a single store with late imports', async t => {
  const { root, page, assets, inline, html } = await fixture(t);
  await bundleHome(root);
  const result = await readFile(page, 'utf8');
  assert.ok(result.includes(inline) && result.includes('<main>Shop</main>'));
  assert.equal(result.match(/type="module"/g).length, 1);
  assert.equal(result.match(/rel="modulepreload"/g).length, 2);
  assert.doesNotMatch(result, /planner\.js/);
  const name = result.match(/src="\/_astro\/(home-start\.[a-f0-9]{16}\.js)"/)[1];
  await import(pathToFileURL(join(assets, name)).href);
  const state = await import(pathToFileURL(join(assets, 'state.js')).href);
  assert.deepEqual(state.visits, ['first', 'second']);
  await writeFile(page, html);
  await bundleHome(root);
  assert.equal(await readFile(page, 'utf8'), result);
});

test('missing shared chunks or unrecognized module tags stop the build before HTML changes', async t => {
  const { root, page, put, html } = await fixture(t);
  await put('shared', 'export * from "./missing.js";');
  await assert.rejects(bundleHome(root), /ENOENT/);
  assert.equal(await readFile(page, 'utf8'), html);
  await writeFile(page, html.replace('</body>', '<script type="module" async src="/custom.js"></script></body>'));
  await assert.rejects(bundleHome(root), /module order/);
});
