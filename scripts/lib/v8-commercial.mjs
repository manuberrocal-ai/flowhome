// Private commercial controls. Only measured events and verified offers can contribute.
const clamp=v=>Math.max(0,Math.min(1,v));
export function salesScore({kept,performance,gross,demandCurrent,demand,confidence,ageHours,available}) {
  if(!available || !(performance?.clicks>0) || !(performance.days>=1) || ![kept,gross,confidence,ageHours,performance.clicks,performance.days].every(Number.isFinite)
    || ageHours<0 || ageHours>=24 || kept<0 || kept>performance.clicks || gross<=0) return null;
  // Saturate large observations. Confirmed sales per day can stand in for missing search data.
  const demandPoints=demandCurrent && demand?.value>0 ? clamp(Math.log10(1+demand.value)/4)
    : clamp(kept/Math.max(1,performance.days)/3);
  return Math.round(25*demandPoints + 20*clamp(gross/20) + 20*clamp(kept/performance.clicks/.1)
    +15*clamp(confidence)+10*clamp(1-ageHours/24)+10*clamp(kept/Math.max(1,performance.days)));
}

const esc=x=>String(x??'').replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;');
const money=n=>Number.isFinite(n)?'US$ '+n.toFixed(2):'Sin datos';
export function metrics(raw,now) {
  const keys=['sessions','engaged','started','finished','shopVisits','clicks','orders','returns','settledUSD','costsUSD'];
  if(!raw || !keys.every(k=>Number.isSafeInteger(raw[k]) && raw[k]>=0 || k.endsWith('USD') && Number.isFinite(raw[k]) && raw[k]>=0)
    || !['from','through'].every(k=>/^\d{4}-\d\d-\d\d$/.test(raw[k]) && Number.isFinite(Date.parse(raw[k])) &&
      new Date(raw[k]).toISOString().slice(0,10)===raw[k]) || !(raw.from<=raw.through && Date.parse(raw.through)<=+now)
    || raw.finished>raw.started || raw.returns>raw.orders || raw.shopVisits>raw.sessions ||
       raw.engaged>raw.sessions || raw.started>raw.sessions || raw.shopVisits>raw.clicks) return null;
  const ratio=(a,b)=>b?100*a/b:null;
  const net=raw.settledUSD-raw.costsUSD;
  return {period:raw.from+' — '+raw.through,sessions:raw.sessions,interaction:ratio(raw.engaged,raw.sessions),
    completion:ratio(raw.finished,raw.started),exit:ratio(raw.shopVisits,raw.sessions),orders:raw.orders-raw.returns,
    conversion:ratio(raw.orders-raw.returns,raw.clicks),net,net1000:raw.sessions?net*1000/raw.sessions:null};
}
// Store-wide data can give context, never performance for any individual item.
export function amazonCuts(raw,now) {
  if(!Array.isArray(raw)) return [];
  const date=d=>typeof d==='string' && /^\d{4}-\d\d-\d\d$/.test(d) && Number.isFinite(Date.parse(d)) &&
    new Date(d).toISOString().slice(0,10)===d;
  return raw.filter(p=>p?.market==='US' && date(p.from) && date(p.through) && p.from<=p.through &&
    Date.parse(p.through)<=+now && [p.clicks,p.orderedItems].every(n=>Number.isSafeInteger(n)&&n>=0) &&
    Number.isFinite(p.earningsUSD) && p.earningsUSD>=0).slice(0,6)
    .map(({from,through,clicks,orderedItems,earningsUSD})=>({from,through,clicks,orderedItems,earningsUSD}));
}
function accountPanel(a) {
  if(!a)return '';
  const head='<h2>SwitchBot · Acceso de CJ</h2><p>Última consulta de la cuenta · '+esc(a.checkedAt)+' (UTC)</p>';
  if(a.status!=='joined')return head+'<p>No se pudo confirmar la afiliación en este control. Estado · '+esc(a.status)+'</p>';
  if(a.feed!=='complete')return head+'<p>Afiliación activa. No se pudo comprobar el catálogo completo. Estado · '+esc(a.feed)+'</p>';
  const last=a.latestUpdate?esc(a.latestUpdate.slice(0,10)):'sin fecha válida';
  return head+'<p><b>Afiliación activa</b> · '+esc(a.usRecords)+' productos de EE. UU. de '+esc(a.usdRecords)+' en USD. Última actualización informada por CJ · '+last+'.</p>'+
    '<p>En ese control, '+esc(a.freshRecords)+' tenían precio y actualización de menos de 24 horas. '+
    (a.freshRecords?'La oferta todavía requiere verificar variante y enlace.':'En ese catálogo el stock queda sin confirmar. Los precios antiguos no se publican.')+'</p>';
}
export function commercialBoard(r,raw,amazon) {
  const m=metrics(raw,new Date(r.generatedAt));
  const cuts=amazonCuts(amazon,new Date(r.generatedAt));
  const live=r.market.rows.filter(p=>p.directCheck===true);
  const s=r.switchBotCJ;
  const pc=n=>Number.isFinite(n)?n.toFixed(1)+'%':'Sin datos';
  const cards=[['Fichas editoriales',r.summary.catalogRecords],['Con referencia de EE. UU.',r.maintenance?.usCoverage],
    ['Fichas con stock observado',r.maintenance?.usAvailable],['Variantes revisadas',live.length],['Variantes con stock',live.filter(p=>p.available).length],
    ['Ofertas autorizadas',r.summary.currentListings],['Destacadas',r.summary.eligibleFeatured],['Enlaces CJ aptos',s.listings]];
  const kpis=[['Sesiones',m?.sessions],['Interacción',pc(m?.interaction)],['Planes completos',pc(m?.completion)],
    ['Salida a tienda',pc(m?.exit)],['Ventas retenidas',m?.orders],['Ventas por clic',pc(m?.conversion)],['Neto',money(m?.net)],['Neto por mil visitas',money(m?.net1000)]];
  const grid=arr=>'<section>'+arr.map(([label,n])=>'<div>'+label+'<b>'+esc(n??'Sin datos')+'</b></div>').join('')+'</section>';
  const rows=live.map(p=>{
    const cj=s.rows.find(i=>i.variantId===p.variantId && p.storeId==='switchbot');
    const row=r.evaluations.find(e=>e.view?.sourceUrl===p.url);
    return '<tr><td>'+esc(p.name)+'<small>'+esc(p.variant==='Default Title'?'Estándar':p.variant)+'</small></td><td>'+(!p.available?'Agotado':money(p.price))+'</td><td>'+esc(row?.salesScore??'—')+'</td><td>'+esc(row?.state??(cj?.reason==='local_link'?'SwitchBot + CJ · local':cj?.slug?'Revisar CJ':'Solo referencia'))+'</td></tr>';
  }).join('');
  const expiry=live.length?Math.min(...live.map(p=>Date.parse(p.validUntil)),
    ...((r.catalogReview??[]).flatMap(p=>p.references??[])).filter(p=>p.market==='US').map(p=>Date.parse(p.validUntil))):0;
  return `<!doctype html><html lang="es"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>FLOWHOME · Ventas</title>
<style>body{font:16px/1.55 system-ui;color:#102f47;background:#edf3f5;max-width:1120px;margin:auto;padding:4vw}h1{letter-spacing:-.04em}header{background:#092e50;color:white;border-radius:18px;padding:24px}header b{color:#82e3d2}section{display:grid;grid-template-columns:repeat(auto-fit,minmax(145px,1fr));gap:10px;margin:16px 0}div{padding:18px;background:white;border-radius:14px}div b{display:block;font-size:1.4rem;color:#006961}table{border-collapse:collapse;width:100%;background:white}td,th{padding:12px;text-align:left;border-bottom:1px solid #dde}small{display:block;color:#456}article{overflow:auto}a{color:#075d73}input{box-sizing:border-box;width:100%;padding:12px;border-radius:8px;border:1px solid #91aaba}</style>
<header><b>FLOWHOME / V8 · Panel privado</b><h1>Ventas y catálogo</h1>Actualizado ${esc(r.generatedAt)} · Próximo control previsto ${esc(r.nextScheduledCheck)} (UTC)</header>
${accountPanel(r.cjAccount)}
${s.summary?.linkStatus==='ready'?'<p><b>'+esc(s.summary.localLinks)+' variantes con enlace de CJ en la última revisión local.</b> El precio y la disponibilidad provienen de SwitchBot US. Cada enlace conserva la variante y el identificador de FLOWHOME.</p>':''}
<p>Ofertas de CJ para publicación · <strong>${s.status==='disabled'?'desactivadas':esc(s.status)}</strong>. ${s.listings?'Revisá los destinos habilitados.':'Las referencias de las tiendas son privadas. No acreditan comisiones.'}</p>
<p><a href="switchbot.html">Diagnóstico SwitchBot</a> · <a href="mantenimiento.html">Control de referencias</a> · <a href="mercado.html">Mercado de EE. UU.</a></p>
${cuts.length?'<h2>Amazon Estados Unidos</h2><p>Informe de la tienda completa. Los períodos pueden superponerse. No sumar clics ni repartirlos por modelo.</p>'+
    cuts.map(p=>'<b>'+esc(p.from)+' — '+esc(p.through)+'</b>'+grid([['Clics',p.clicks],['Artículos pedidos',p.orderedItems],['Ingresos reportados',money(p.earningsUSD)]])).join('')+
    '<p>Lectura manual de <a href="https://affiliate-program.amazon.com/home/reports">Amazon Associates</a>. No incluye visitas a FLOWHOME ni costos.</p>':''}
<h2>Desempeño del sitio</h2><p>${m?esc(m.period):'Sin período de medición válido. Cargá un corte agregado en kpis.local.json para calcular el rendimiento.'}</p>
${grid(kpis)}<h2>Última revisión de tiendas</h2><p id="expired">Las referencias caducaron o requieren JavaScript. Consultá el nuevo control antes de usarlas.</p>
<article hidden>${grid(cards)}<p>Las fichas editoriales y el sondeo de variantes se superponen. Evitá sumar ambos grupos. La tabla contiene solo variantes verificadas directamente.</p><input aria-label="Buscar" placeholder="Filtrar por modelo o estado"><table><thead><tr><th>Producto</th><th>Referencia</th><th>Comercial / 100</th><th>Canal</th></tr></thead><tbody>${rows}</tbody></table></article>
<p>Las referencias de tienda no prueban demanda. Solo se puntúan ofertas autorizadas con rendimiento observado. Un guion significa datos insuficientes.</p>
<script>const panel=document.querySelector('article'),field=document.querySelector('input');function update(){panel.hidden=!(Date.now()<${Number.isFinite(expiry)?expiry:0});document.querySelector('#expired').hidden=!panel.hidden}update();setInterval(update,1000);field.oninput=()=>document.querySelectorAll('tbody tr').forEach(row=>row.hidden=!row.textContent.toLowerCase().includes(field.value.toLowerCase()));</script></html>`;
}
