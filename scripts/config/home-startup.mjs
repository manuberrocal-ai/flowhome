import { createHash } from 'node:crypto';
import { readFile, writeFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { join } from 'node:path';
import { parseAst } from 'vite';
import { rolldown } from 'rolldown';

// Astro emits one module per interactive component. On the home page that
// queues the shared shopping code behind the individual entry requests.
// Bundle only these entry points, keeping shared imports and the on-demand
// planner as native modules with their original URLs and singleton state.
const entry = /<script type="module" src="\/_astro\/([\w.-]+\.js)"><\/script>/g;
const sibling = /^\.\/([\w.-]+\.js)$/;

async function combine(directory, entries) {
  const root = 'virtual:flowhome-start';
  const bundle = await rolldown({
    input: root,
    treeshake: false,
    plugins: [{
      name: 'flowhome-page-entries',
      resolveId(id, importer) {
        if (id === root) return root;
        if (importer === root && entries.includes(id)) return join(directory, id);
        if (!sibling.test(id)) throw new Error('Unexpected homepage import: ' + id);
        return { id, external: true };
      },
      load(id) {
        if (id === root) return entries.map(name => 'import ' + JSON.stringify(name) + ';').join('\n');
      },
    }],
  });
  try {
    const { output } = await bundle.generate({ format: 'es', minify: true });
    if (output.length !== 1 || output[0].type !== 'chunk') throw new Error('Unexpected homepage script output');
    return output[0].code;
  } finally {
    await bundle.close();
  }
}

async function dependencies(code, directory) {
  const modules = new Map();
  async function visit(text) {
    for (const node of parseAst(text).body) {
      if (!['ImportDeclaration', 'ExportNamedDeclaration', 'ExportAllDeclaration'].includes(node.type) || !node.source) continue;
      const file = sibling.exec(node.source.value)?.[1];
      if (!file) throw new Error('Expected a local Astro module');
      if (modules.has(file)) continue;
      const content = await readFile(join(directory, file), 'utf8');
      modules.set(file, content.length);
      await visit(content);
    }
  }
  await visit(code);
  // Start the largest shared chunks first without outranking the cover.
  return [...modules].sort((a, b) => b[1] - a[1]).map(([name]) => name);
}

export async function bundleHome(dir) {
  const page = join(dir, 'index.html');
  const html = await readFile(page, 'utf8');
  const entries = [...html.matchAll(entry)].map(match => match[1]);
  if (entries.length < 2) return;
  const remaining = html.replace(entry, '');
  if (!remaining.includes('</head>') || /<script\b[^>]*type="module"/.test(remaining)) {
    throw new Error('Cannot preserve homepage module order');
  }
  const directory = join(dir, '_astro');
  const code = await combine(directory, entries);
  const imports = await dependencies(code, directory);
  const name = 'home-start.' + createHash('sha256').update(code).digest('hex').slice(0, 16) + '.js';
  const tags = '<script type="module" src="/_astro/' + name + '"></script>' +
    imports.map(file => '<link rel="modulepreload" href="/_astro/' + file + '">').join('');
  await writeFile(join(directory, name), code);
  await writeFile(page, remaining.replace('</head>', tags + '</head>'));
}

export function homeStartup() {
  return {
    name: 'flowhome-home-startup',
    hooks: { 'astro:build:done': ({ dir }) => bundleHome(fileURLToPath(dir)) },
  };
}
