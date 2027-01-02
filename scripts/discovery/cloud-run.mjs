import {runCommerceCycle} from '../commerce-cycle.mjs';
import {readFile,appendFile} from 'node:fs/promises';
import {fileURLToPath} from 'node:url';
import {eligibleTrials} from '../cloud/amazon-picks.mjs';
import {onlineBatch} from '../cloud/online-catalog.mjs';
import {readProducts} from '../lib/content-utils.mjs';
const start=Date.now();
try{
  // A clean checkout contains no local merchant credentials, inbox, account or search history.
  const result=await runCommerceCycle({force:true});
  if(!['completed','completed_with_source_limits'].includes(result.status))throw Error('not_completed');
  const report=JSON.parse(await readFile(new URL('../../reports/commerce/report.json',import.meta.url),'utf8'));
  if(!report.scout||Date.parse(report.generatedAt)<start)throw Error('missing_result');
  console.log('Research cycle finished. Categories:',report.scout.categories,'Candidates:',report.scout.research,'Internal picks:',report.scout.picks);
  if(report.scout.partial||report.outcomes?.some(x=>x.status!=='received'))console.warn('::warning::Some sources could not be refreshed.');
  if(!report.scout.categories&&report.scout.partial)throw Error('no_inputs');
  const scout=JSON.parse(await readFile(new URL('../../reports/commerce/opportunities.json',import.meta.url),'utf8'));
  const products=readProducts(fileURLToPath(new URL('../../',import.meta.url)));
  const clean=onlineBatch({scout,report,products,now:new Date()});
  console.log('Qualified for the public file:',clean.items.length);
  const candidates=eligibleTrials({scout,report,products,now:new Date()});
  console.log('US profiles with enough search evidence for a fresh quote:',candidates.items.length);
  if(!clean.items.length)console.warn('::notice::No qualified offers. Review seller access, verified terms and US demand.');
  if(process.env.FLOWHOME_AMAZON_PICKS==='true'&&process.env.GITHUB_OUTPUT)
    await appendFile(process.env.GITHUB_OUTPUT,'candidates='+Buffer.from(JSON.stringify(candidates)).toString('base64')+'\n');
  if(process.env.GITHUB_OUTPUT)await appendFile(process.env.GITHUB_OUTPUT,'snapshot='+Buffer.from(JSON.stringify(clean)).toString('base64')+'\n');
}catch{
  console.error('Research cycle failed. No accounts or personal data needed for discovery.');
  process.exitCode=1;
}
