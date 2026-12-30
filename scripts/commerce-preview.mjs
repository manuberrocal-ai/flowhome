import { createServer } from 'node:http';
import { readFile, stat } from 'node:fs/promises';
import { resolve, extname, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { reviewedCatalog } from './lib/reviewed-catalog.mjs';
import { publicCatalog } from './lib/commerce-cycle-core.mjs';
import { loadCommerceConfig } from './lib/commerce-config.mjs';
import { previewSwitchBot } from './lib/switchbot-preview.mjs';
import { previewMarket } from './lib/market-preview.mjs';
import { marketCards,projectCJ,readMonitor } from './lib/cj-projection.mjs';
import { switchBotDelivery } from './lib/switchbot-sync.mjs';
import { catalogPath, createSwitchBotHandler } from './switchbot-origin.mjs';

export function createPreview({ project, now = () => new Date(), staticRoot, reviewedProject, switchBotPreview=false }) {
  const root = resolve(staticRoot ?? resolve(project, 'dist'));
  const switchBotHandler=createSwitchBotHandler({project,now});
  return createServer(async (req, res) => {
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Cache-Control', 'no-store');
    if (req.method !== 'GET' || !/^(127\.0\.0\.1|localhost)(:\d+)?$/.test(req.headers.host ?? '')) { res.writeHead(403).end(); return; }
    const url = new URL(req.url, 'http://127.0.0.1');
    if (url.pathname===catalogPath) return switchBotHandler(req,res);
    if (url.pathname === '/__local/catalog') {
      res.setHeader('Content-Type', 'application/json');
      try {
        if (reviewedProject) {
          if(req.headers['sec-fetch-site']==='cross-site') return res.writeHead(403).end();
          const view=await reviewedCatalog({project:reviewedProject,now:now()});
          res.end(JSON.stringify(view));
          return;
        }
        const config = await loadCommerceConfig(project);
        let state = {}; try { state = JSON.parse(await readFile(resolve(project, 'reports/commerce/state.json'), 'utf8')); } catch { /* No current observations. */ }
        const time=now();
        const registry=await readFile(resolve(project,'data/commerce-market.json'),'utf8')
          .then(JSON.parse).catch(e=>{if(e.code==='ENOENT') return null;throw e;});
        const channel=switchBotDelivery(state,config,registry,time,{internal:true});
        const result=publicCatalog(state,config,time);
        result.products=result.products.filter(p=>p.affiliate!==true || channel.products.some(v=>v.slug===p.slug));
        if(channel.unavailable.length) result.unavailable=channel.unavailable;
        if (switchBotPreview && req.headers['sec-fetch-site']!=='cross-site') {
          result.switchBotPreview=config.localProductLinks?[]:previewSwitchBot(state,config,registry,time).filter(row=>!result.products.some(p=>p.slug===row.slug));
          if (registry?.reviewUSCollections && config.switchBotCJ?.enabled===false) {
            const models=await readFile(resolve(project,'data/market-preview.json'),'utf8').then(JSON.parse)
              .catch(e=>{if(e.code==='ENOENT')return [];throw e;});
            result.marketPreview=previewMarket(state,registry,models,time).filter(r=>!result.products.some(p=>p.name===r.model));
            if(config.localProductLinks){
              const monitor=await readMonitor(project);
              const store=await projectCJ(project,monitor,state,config,registry,models,time);
              // Never route to a non-affiliate version on a connection failure.
              result.marketPreview=marketCards(monitor,state,config,registry,models,time)??result.marketPreview.filter(p=>p.merchant!=='SwitchBot');
              result.switchBotPreview=store.unavailable;
              if(store.status==='ready'&&store.links?.length)result.storeLinks=store.links;
              const visible=store.products.filter(p=>!result.products.some(v=>v.slug===p.slug)).slice(0,Math.max(0,60-result.products.length));
              const ranks=new Map(store.report.rows.map(r=>[r.slug,r.salePriority]));
              result.products.push(...visible.map(p=>ranks.get(p.slug)?{...p,salePriority:ranks.get(p.slug)}:p));
            }
          }
        }
        res.end(JSON.stringify(result));
      } catch { res.writeHead(503).end(JSON.stringify({ schemaVersion: 1, products: [] })); }
      return;
    }
    try {
      let path = resolve(root, '.' + decodeURIComponent(url.pathname));
      if (path !== root && !path.startsWith(root + sep)) { res.writeHead(403).end(); return; }
      if ((await stat(path)).isDirectory()) path = resolve(path, 'index.html');
      const types = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.webp': 'image/webp', '.png': 'image/png', '.jpg': 'image/jpeg', '.svg': 'image/svg+xml', '.woff2': 'font/woff2', '.xml': 'application/xml' };
      res.setHeader('Content-Type', types[extname(path)] ?? 'application/octet-stream');
      // Only this loopback server implements /__local/catalog. A regular Astro
      // preview, a static artifact or QA server must not poll a missing route.
      if(extname(path)==='.html') {
        const html=await readFile(path,'utf8');
        res.end(html.replace('<head>','<head><meta name="flowhome-local-catalog" content="v1">'));
      } else res.end(await readFile(path));
    } catch { res.writeHead(404).end('Not found'); }
  });
}
if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const port = Number(process.argv[2] ?? 4349);
  if (!Number.isInteger(port) || port < 1024 || port > 65535) throw Error('invalid_port');
  const project = resolve(fileURLToPath(new URL('..', import.meta.url)));
  const switchBotPreview=process.argv.includes('--switchbot-preview');
  const staticRoot=process.argv[3]==='--switchbot-preview'?undefined:process.argv[3];
  createPreview({ project, staticRoot, switchBotPreview, reviewedProject:process.env.FLOWHOME_REVIEWED_PROJECT }).listen(port, '127.0.0.1', () => console.log(`Local preview http://127.0.0.1:${port}/; no public listener`));
}
