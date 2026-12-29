import { fileURLToPath } from 'node:url';
import { loadCommerceConfig } from './lib/commerce-config.mjs';
import { diagnoseCJ } from './lib/cj-status.mjs';
import { windowsCJReport } from './lib/cj-windows.mjs';
try {
  const root=fileURLToPath(new URL('../',import.meta.url));
  const config=await loadCommerceConfig(root);
  const result=await windowsCJReport(root,config.switchBotCJ,new Date(),config.localProductLinks)??await diagnoseCJ(config.switchBotCJ);
  console.log(JSON.stringify({...result,deliveryChanged:false}));
} catch {
  console.error('CJ diagnostic unavailable. Check local identity settings.');
  process.exitCode=1;
}
