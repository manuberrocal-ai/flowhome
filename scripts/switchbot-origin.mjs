// Private origin behind a future same-origin proxy. Never serve files, inspect
// caller credentials, accept client filters, or perform a CJ request here.
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { join, resolve } from 'node:path';
import { loadCommerceConfig } from './lib/commerce-config.mjs';
import { switchBotDelivery } from './lib/switchbot-sync.mjs';

export const catalogPath='/api/catalog/switchbot';
export function createSwitchBotHandler({project,now=()=>new Date()}){
  const json=async path=>JSON.parse(await readFile(join(project,path),'utf8'));
  return async (req,res)=>{
    res.setHeader('X-Content-Type-Options','nosniff');
    res.setHeader('Content-Type','application/json; charset=utf-8');
    res.setHeader('Cache-Control','no-store, max-age=0');
    res.setHeader('Cross-Origin-Resource-Policy','same-origin');
    if(req.url!==catalogPath) return res.writeHead(404).end();
    if(req.method!=='GET') return res.writeHead(405,{Allow:'GET'}).end();
    try {
      const config=await loadCommerceConfig(project);
      const active=config.switchBotCJ?.enabled===true && config.switchBotCJ?.deliveryEnabled===true;
      const time=now();
      const empty={schemaVersion:1,generatedAt:time.toISOString(),products:[],unavailable:[]};
      if(!active || process.env.FLOWHOME_DAILY_KILL_SWITCH==='true') return res.end(JSON.stringify(empty));
      const state=await json('reports/commerce/state.json');
      const registry=await json('data/commerce-market.json');
      res.end(JSON.stringify(switchBotDelivery(state,config,registry,time)));
    } catch {
      res.writeHead(503).end(JSON.stringify({schemaVersion:1,products:[],unavailable:[]}));
    }
  };
}

if(process.argv[1] && resolve(process.argv[1])===fileURLToPath(import.meta.url)) {
  const project=fileURLToPath(new URL('..',import.meta.url));
  const port=Number(process.argv[2]??4358);
  if(!Number.isInteger(port) || port<1024 || port>65535) throw Error('invalid_port');
  createServer(createSwitchBotHandler({project})).listen(port,'127.0.0.1',()=>{
    console.log('SwitchBot read-only origin http://127.0.0.1:'+port+catalogPath);
  });
}
