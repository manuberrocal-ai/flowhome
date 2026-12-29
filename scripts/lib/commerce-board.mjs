import { writeLocal } from './commerce-atomic.mjs';
import { join } from 'node:path';

const esc=v=>String(v).replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;').replaceAll("'",'&#39;');
const money=n=>Number.isFinite(n) ? 'US$ '+n.toFixed(2).replace('.',',') : '—';
const date=value=>value ? new Intl.DateTimeFormat('es-AR',{timeZone:'America/Argentina/Buenos_Aires',dateStyle:'short',timeStyle:'short'}).format(new Date(value)) : 'Sin consulta';
const link=(url,label)=>{
  try{const u=new URL(url); if (u.protocol==='https:' && !u.username && !u.password) return `<a href="${esc(u.href)}" target="_blank" rel="noopener noreferrer">${esc(label)} ↗</a>`;}catch{ /* Text-only fallback */ }
  return esc(label);
};
const reasons={out:'Sin stock',other:'Fuera del foco',no_terms:'Sin tasa pública',small:'Comisión baja',no_signal:'Sin señal reciente'};
const status=r=>r.hold?reasons[r.hold]:'En evaluación';
const variant=r=>r.variant==='Default Title' ? r.sku : r.variant+' · '+r.sku;
const term=r=>r.plan ? (r.plan.kind==='application'?'Solicitud CJ ':r.plan.kind==='standard'?'Base ':'Hasta ')+String(r.plan.pct).replace('.',',')+' %' : 'Sin verificar';
const csvCell=v=>{
  const value=String(v??'').replace(/[\r\n]/g,' ');
  return '"'+(/^\s*[-=@+]/.test(value)?"'":'')+value.replaceAll('"','""')+'"';
};
export function inventoryCSV(market) {
  const rows=[['Observación UTC','Caduca UTC','Tienda','Producto','Variante','SKU','Identificador de variante','Precio USD','Disponible','Colección de la marca','Días presente','Muestras de colección','Pico en Trends US','Programa anunciado','Bruto teórico USD','Motivo','Ficha del fabricante','Programa']];
  for(const r of market.rows) rows.push([r.observedAt,r.validUntil,r.store,r.name,r.variant,r.sku,r.variantId,r.price.toFixed(2),r.available?'Sí':'No',r.collection,r.appearances,r.sampledDays,r.search?'Sí':'Sin señal',term(r),r.available?r.scenario?.toFixed(2):null,status(r),r.url,r.plan?.url]);
  return '\uFEFF'+rows.map(row=>row.map(csvCell).join(';')).join('\r\n')+'\r\n';
}
export function marketBoard(report) {
  const {market,summary,evaluations}=report;
  const {rows,shortlist}=market;
  const available=rows.filter(r=>r.available).length;
  const winners=evaluations.filter(r=>r.state==='featured');
  const picks=new Set(shortlist.map(r=>r.url));
  const programs=new Map(rows.filter(r=>r.plan).map(r=>[r.store,r.plan]));
  const total=rows.length;
  const validUntil = market.observedAt ? Date.parse(market.observedAt)+86400000 : 0;
  return `<!doctype html><html lang="es"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="referrer" content="no-referrer"><meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src 'unsafe-inline'; script-src 'unsafe-inline'; base-uri 'none'; form-action 'none'"><title>FLOWHOME · Selección diaria</title><style>
*{box-sizing:border-box}body{margin:0;background:#f4f7fa;color:#122f48;font:15px/1.5 'Segoe UI',sans-serif}header{background:linear-gradient(120deg,#0c2847,#114975);color:white;border-bottom:4px solid #38ccbb}main,.wrap{max-width:1220px;margin:auto;padding:26px 4%}header .top,.row{display:flex;align-items:center;justify-content:space-between;gap:12px;flex-wrap:wrap}.brand{font-weight:750;font-size:20px;letter-spacing:1px}.brand span,header small{color:#80e7d8}h1,h2,h3,p{margin:0}h1{font-size:clamp(29px,4vw,44px);line-height:1.13;letter-spacing:-1.3px;margin:19px 0 10px}h2{font-size:24px;line-height:1.2;margin-bottom:7px;letter-spacing:-.6px}h3{font-size:18px;line-height:1.25}small{font-size:13px;color:#516578;display:block;overflow-wrap:anywhere}p{max-width:92ch}p,td{overflow-wrap:anywhere}header p{color:#e3edf6}.numbers,.cards{display:grid;gap:13px;grid-template-columns:repeat(4,minmax(0,1fr));margin-top:22px}.numbers b{display:block;font-size:32px;line-height:1.15;font-variant-numeric:tabular-nums}.numbers div{border-left:2px solid #55d7cb;padding-left:13px;color:#eef9ff}.numbers span{font-size:13px}section{margin-bottom:30px}.cards{grid-template-columns:repeat(3,minmax(0,1fr));margin-top:14px}article,.notice,.table{background:white;border:1px solid #d6e1ea;border-radius:14px;box-shadow:0 4px 11px #173c5a09;min-width:0}.notice{border-left:4px solid #087c77;padding:16px 20px}.notice strong{font-size:17px}.notice p{margin-top:5px}article{padding:17px;display:flex;flex-direction:column;gap:8px}article .row{align-items:end;border-top:1px solid #e1eaf0;padding-top:12px;margin-top:auto}article b{font-size:18px}article h3{overflow-wrap:anywhere}em{font-size:12px;text-transform:uppercase;font-style:normal;font-weight:700;letter-spacing:1px;color:#006e68}a{color:#005f72;text-decoration-thickness:1px;text-underline-offset:3px}a:hover{color:#124b96}.value{color:#006c63;font-weight:700}.neutral{color:#805617}input,select,button{border:1px solid #a6b8c6;color:inherit;padding:10px 14px;border-radius:9px;max-width:100%;font:inherit;background:white}input{width:330px}button{cursor:pointer}button:hover{background:#e2f6f4}.controls{display:flex;flex-wrap:wrap;gap:10px;margin:14px 0;align-items:center}.table{overflow:hidden}table{border-collapse:collapse;width:100%;text-align:left;table-layout:fixed}th{background:#e1edf2}th,td{padding:12px;vertical-align:top;border-bottom:1px solid #e5edf2;font-size:14px}th:first-child{width:34%}td:first-child{font-weight:600}td:first-child small{font-weight:400}td strong{font-variant-numeric:tabular-nums}summary{cursor:pointer;font-weight:600;margin-bottom:12px}details p{margin:8px 0}.warn{border-color:#ad6506;margin-bottom:20px}footer{padding-bottom:30px}.gone,[hidden]{display:none!important}
@media(max-width:850px){.cards{grid-template-columns:repeat(2,minmax(0,1fr))}.numbers{grid-template-columns:repeat(2,1fr)}thead{display:none}tr{display:grid;grid-template-columns:1fr 1fr;padding:8px;border-bottom:2px solid #c6d7df}td{display:block;border:none;padding:7px}td:first-child{grid-column:1/-1;font-size:16px}td:before{display:block;font-size:12px;color:#52687a;content:attr(data-label)}}@media(max-width:540px){.cards{grid-template-columns:1fr}.controls>*{width:100%}h2{font-size:21px}.wrap,main{padding:20px 16px}.numbers{gap:18px 8px}.numbers div{padding-left:9px}}
</style></head><body><header><div class="wrap"><div class="top"><div class="brand">FLOW<span>HOME</span></div><small>US · Panel privado · ${esc(date(market.observedAt))} ART</small></div>
<h1>Selección diaria de catálogo</h1><p>Precios de venta directa en EE. UU. Cada importe corresponde a una variante concreta. Esta consulta excluye Amazon.</p>
<div class="numbers">${[[total,'Variantes observadas'],[available,'Con stock al consultar'],[shortlist.length,'Para investigar'],[winners.length,'Destacados por rentabilidad']].map(([n,title])=>`<div><b>${n}</b><span>${title}</span></div>`).join('')}</div></div></header>
<main><div class="notice warn" id="expired" hidden>Esta captura tiene más de 24 horas o no hay una lectura vigente. Revisá el último ciclo antes de usar estos valores.</div>
<p><a href="mantenimiento.html">Ver precios por tienda y cobertura de las ${summary.catalogRecords} fichas</a></p>
${report.switchBotCJ?.summary ? `<p><a href="switchbot.html">SwitchBot US · Ver seguimiento de ${report.switchBotCJ.summary.verified} variantes y cambios de stock</a></p>` : ''}
<section class="notice"><strong>${winners.length?'Selección comercial con evidencia':'Todavía no hay productos con rentabilidad acreditada'}</strong>
${winners.length?winners.map(r=>`<p>${esc(r.view.name)} · ${esc(r.view.store)} · ${money(r.dailyNetUSD)} netos estimados por día · ${money(r.observedNetPer100ClicksUSD)} observados por 100 clics</p>`).join(''):'<p>Para dar prioridad a un producto hacen falta un acuerdo vigente, stock confirmado y resultados por modelo y tienda. Las tasas que anuncian las marcas sirven para negociar. FLOWHOME todavía no tiene ingresos acreditados para estas opciones.</p>'}
<small>${summary.catalogRecords} fichas editoriales · ${summary.currentListings} ofertas de socios verificadas · Próximo ciclo previsto el ${esc(date(report.nextScheduledCheck))} ART</small></section>
<section><h2>Oportunidades para investigar</h2><p>Hasta dos opciones por tienda. El bruto teórico supone una venta elegible al precio observado. Una tasa máxima puede ser menor en la práctica. Se excluyen agotados y accesorios de poco valor.</p>
<div class="cards">${shortlist.map(r=>`<article><em>${esc(r.store)} · ${r.catalogReference?'Familia en catálogo':'Nuevo candidato'}</em><h3>${link(r.url,r.name)}</h3><small>${esc(variant(r))}</small>
<div class="row"><div><small>Precio directo</small><b>${money(r.price)}</b></div><div><small>${esc(term(r))} · bruto</small><b class="value">${r.plan.kind==='ceiling'?'≤ ':''}${money(r.scenario)}</b></div></div>
<small>${r.collection ? link(r.collection,'Selección de la marca')+' · '+r.appearances+'/'+r.sampledDays+' días observados':''}${r.search?' · Tendencia en EE. UU.':''}</small></article>`).join('')}</div>${shortlist.length?'':'<p>Sin opciones vigentes con señal de demanda y condiciones públicas.</p>'}</section>
<section><h2>Observaciones por variante</h2><p>La presencia en la colección de más vendidos de una marca es una señal de interés. Se desconoce el volumen de ventas y el orden real por unidades.</p>
<div class="controls"><input id="query" aria-label="Buscar tienda, producto o SKU" placeholder="Buscar tienda, producto o SKU" type="search"><select aria-label="Filtrar variantes" id="filter"><option value="all">Todos los estados</option><option value="available">Con stock</option><option value="out">Sin stock</option><option value="local">Familia en FLOWHOME</option><option value="picked">Preselección</option></select><button id="clear">Restablecer</button><small id="count" role="status">${total} de ${total}</small></div>
<div class="table"><table><thead><tr><th>Producto y variante</th><th>Precio directo</th><th>Disponibilidad</th><th>Señal de interés</th><th>Comisión anunciada</th></tr></thead><tbody>
${rows.map(r=>`<tr data-tags="${r.available?'available':'out'} ${r.catalogReference?'local':''} ${picks.has(r.url)?'picked':''}"><td>${link(r.url,r.name)}<small>${esc(r.store)} · ${esc(variant(r))}</small></td><td data-label="Precio directo"><strong>${money(r.price)}</strong></td><td data-label="Disponibilidad"><span class="${r.available?'value':'neutral'}">${r.available?'Con stock':'Agotado'}</span><small>${picks.has(r.url)?'Preselección':esc(status(r))}</small></td><td data-label="Señal">${r.collection?link(r.collection,'Más vendidos'):'Sin lista'}<small>${r.search?'Búsqueda en alza':''}</small></td><td data-label="Programa">${r.plan?link(r.plan.url,term(r)):'Sin verificar'}</td></tr>`).join('')}</tbody></table></div></section>
<footer><details open><summary>Fuentes y criterios</summary><p>${[...programs].map(([store,plan])=>link(plan.url,store)).join(' · ')}</p>
${report.switchBotCJ ? `<p><strong>SwitchBot · CJ</strong> · ${report.switchBotCJ.summary?.linkStatus==='ready'?report.switchBotCJ.summary.localLinks+' enlaces en la última revisión de V8 local. Precios y stock de SwitchBot US.':report.switchBotCJ.status==='received'?'Catálogo de CJ recibido.':'Sin enlaces verificados.'} La tasa de la solicitud sirve para estimar el bruto. La comisión efectiva depende del contrato y de cada compra válida.</p>`:''}
<p>Se consultan las fichas seguidas y las primeras variantes de las colecciones seleccionadas. Cada tienda define su lista. Los importes excluyen gastos de envío e impuestos adicionales. La composición de un paquete de Amazon puede ser diferente.</p>
<p>La preselección reserva un lugar para una familia del catálogo si cumple los requisitos. Los demás lugares priorizan señales de búsqueda, presencia en las listas y potencial bruto. El nivel comercial usa los clics atribuibles, las compras que no se devolvieron, las comisiones liquidadas, los costos y la evolución de demanda comparable.</p>
<small>${report.errors.length?'Incidencias del ciclo: '+report.errors.map(i=>esc((i.source??'entrada')+' · '+i.reason)).join(' / '):'Sin incidencias registradas en el ciclo.'} Documento privado. Consultá la fecha de lectura al reabrirlo.</small></details></footer></main>
<script>
const q=document.querySelector('#query'),f=document.querySelector('#filter'),all=[...document.querySelectorAll('tbody tr')];
function refresh(){let n=0;for(const row of all){row.hidden=!(f.value==='all'||row.dataset.tags.split(' ').includes(f.value))||!row.cells[0].textContent.toLowerCase().includes(q.value.toLowerCase().trim());if(!row.hidden)n++}document.querySelector('#count').textContent=n+' de '+all.length}
q.addEventListener('input',refresh);f.addEventListener('change',refresh);document.querySelector('#clear').addEventListener('click',()=>{q.value='';f.value='all';refresh();q.focus()});
function expiry(){document.querySelector('#expired').hidden=Date.now()<${validUntil || 0}}expiry();setInterval(expiry,30000);
</script></body></html>`;
}

export async function writeMarketBoard(directory,report) {
  if(report.switchBotCJ?.summary) await writeLocal(join(directory,'switchbot.html'),switchBotBoard(report));
  for(const [name,body] of [['mercado.csv',inventoryCSV(report.market)],['mercado.html',marketBoard(report)]]) {
    await writeLocal(join(directory,name),body);
  }
}

const stage={
  disabled:'Lectura de CJ desactivada', credentials_required:'Falta la credencial de CJ',
  approval_required:'Revisar permisos de lectura', awaiting_refresh:'Pendiente de actualización',
  received:'Catálogo de CJ recibido', unavailable_or_invalid:'CJ sin datos verificables',
  cj_http_401:'Credencial rechazada', cj_http_403:'Acceso denegado', cj_http_429:'Límite de consultas de CJ'
};
const decisions={
  local_link:'Enlace de CJ en V8 local',
  waiting:'Pendiente de CJ', discovery:'En observación', listed:'Oferta verificada', out_of_stock:'Agotado en ambas fuentes',
  review_required:'Revisar coincidencia', review_invalid:'Revisar aprobación', editorial_hold:'Revisar ficha',
  price_conflict:'Precios distintos', stock_conflict:'Stock distinto', no_feed_match:'Sin variante en CJ',
  invalid_or_expired:'Dato vencido o inválido', store_unconfirmed:'Falta confirmar en tienda',
  identity_conflict:'Revisar variante', ambiguous_template:'Ficha duplicada', not_immediate:'Reserva o entrega diferida'
};
const deltaLabels={first_seen:'Nueva en la muestra',lower:'Bajó el precio',higher:'Subió el precio',back:'Volvió el stock',sold_out:'Se agotó'};
const boardStyle=`*{box-sizing:border-box}body{margin:0;font:16px/1.48 'Segoe UI',sans-serif;color:#102e49;background:#f3f7fb}main,header>div{max-width:1130px;margin:auto;padding:28px 5%}header{background:linear-gradient(115deg,#09233e,#134e77);color:white;border-bottom:4px solid #24c9bb}nav,.line{display:flex;align-items:center;justify-content:space-between;flex-wrap:wrap;gap:10px}nav{font-weight:750}nav span{color:#71f1d8}nav a{font-size:14px;color:#d4f3f8}h1{font-size:clamp(29px,4vw,44px);letter-spacing:-.035em;margin:24px 0 0}p{margin:6px 0}header p{color:#d6eaf8;font-size:14px}
.stats{display:grid;grid-template-columns:repeat(4,1fr);gap:14px;margin:23px 0 0}.stats div{border-left:2px solid #5acac6;padding-left:14px;font-size:14px}.stats b{display:block;font-size:26px}
aside,section{background:white;box-shadow:0 5px 16px #102c4610;border:1px solid #dbe6ef;border-radius:16px}aside{padding:18px 22px}aside p,small{font-size:14px;color:#46617a}small{display:block;overflow-wrap:anywhere}section{overflow:hidden}article{display:grid;grid-template-columns:minmax(0,2fr) 1fr 1fr 1.2fr;gap:16px;align-items:center;padding:18px 22px}article+article{border-top:1px solid #e2ebf2}article a{font-weight:700;color:#064e75;text-underline-offset:3px;overflow-wrap:anywhere}article b{font-variant-numeric:tabular-nums}article div:last-child{font-size:14px}em{font:600 13px 'Segoe UI',sans-serif;padding:5px 9px;border-radius:16px;background:#daf5ee;color:#005545}.out,#expired,.warn{background:#fff0cf;color:#744709}.warn,#expired{margin:12px 0;padding:12px 16px;border-radius:10px;overflow-wrap:anywhere}h2{margin:26px 0 12px;font-size:21px}footer{margin:16px 0 26px}article:hover{background:#f6fbff}strong{color:#125c75;font-size:14px}a:focus-visible{outline:3px solid #e49622;outline-offset:3px}
@media(max-width:760px){.stats{grid-template-columns:1fr 1fr}article{grid-template-columns:1fr auto;gap:10px;padding:16px}article div:first-child,article div:last-child{grid-column:1/-1}aside{padding:16px}nav a{font-size:13px}}`;

export function maintenanceBoard(report) {
  const {maintenance:m,catalogReview,generatedAt,nextScheduledCheck,promotions}=report;
  const actions={
    missing_card:'Falta la ficha. Corregir la selección.', destination:'Revisar el destino antes de recomendar.',
    lost:'Se perdió la lectura de EE. UU. Revisar la fuente.', incomplete:'Falló una fuente. Reintentar antes de interpretar el stock.',
    sold_out:'Se perdió la última opción disponible. Revisar alternativas.', return:'Volvió a haber disponibilidad. Verificar el programa comercial.',
    review_match:'Nueva coincidencia. Confirmar modelo y paquete.',lower:'Bajó el precio en una tienda con disponibilidad. Revisar condiciones.',
    repeat_gap:'Falta cobertura en varios controles. Buscar otra fuente.', regional:'Confirmar la tienda estadounidense.',
    price_only:'Falta verificar disponibilidad.', unverified:'Buscar una coincidencia exacta en EE. UU.',
    unavailable:'Sin disponibilidad en las tiendas verificadas. Revisar alternativas.',ready:'Revisar atribución y comisión antes de ofrecer.'
  };
  const watch=report.watch;
  const tasks=(rows)=>rows.map(r=>{
    const card=catalogReview.find(c=>c.slug===r.slug);
    const name=esc(card?.model??r.slug);
    return `<li>${card?`<a href="#record-${esc(r.slug)}">${name}</a>`:name}
      ${r.room?` · <b>${esc(r.room)}</b>`:''} · ${esc(actions[r.reason])}
      ${r.gaps>1?`<small>${Number(r.gaps)} días de consulta sin cobertura de EE. UU.</small>`:''}</li>`;
  }).join('');
  const checks={returned:'ASIN devuelto',blocked:'Revisar enlace',missing:'ASIN ausente',ambiguous:'ASIN duplicado',unavailable:'Consulta fallida',not_checked:'ASIN sin consultar'};
  const deals={archived:'Archivada',invalid:'Datos inválidos',expired:'Vencida',needs_evidence:'Falta evidencia',upcoming:'Programada',unknown:'Fecha inválida'};
  const stores=p=>[p.manufacturer,...(p.references??[])].filter(Boolean);
  const group=p=>stores(p).some(r=>r.market==='US')?0:stores(p).length?1:p.monitor?.status==='price_only'?2:3;
  const priorities=catalogReview.slice().sort((a,b)=>group(a)-group(b) ||
    Number(stores(b).some(r=>r.available))-Number(stores(a).some(r=>r.available)) || String(a.model).localeCompare(String(b.model)));
  const row=ref=>{
    const stock=ref.kind==='delivery'?(ref.available?'Con entrega':'Sin entrega'):(ref.available?'Con stock':'Agotado');
    return `<div class="source"><div><b>${ref.url?link(ref.url,ref.store):esc(ref.store)}</b> · ${esc(ref.sku)}
      <small>${esc(ref.variant==='Default Title'?'Variante única':ref.variant)}</small>
      ${ref.market!=='US'?`<strong>Región ${esc(ref.market)} · Sin validar en EE. UU.</strong>`:''}</div>
      <div><span data-until="${esc(ref.validUntil)}" data-from="${esc(ref.observedAt)}" hidden><b>${money(ref.price)}</b> <em class="${ref.available?'':'out'}">${stock}</em><small>${esc(deltaLabels[ref.change]??'')}</small></span>
      <small class="expired-price">Consulta vencida</small>
      <small>Consulta · ${date(ref.observedAt)}<br>Vence · ${date(ref.validUntil)}</small></div></div>`;
  };
  const card=p=>{
    const refs=stores(p);
    const pack=p.variant==='conflicting_pack'?'Confirmar cantidad de cámaras':p.variant==='check_EP10P2_two_pack'?'Confirmar paquete EP10P2 de dos unidades':'';
    return `<article id="record-${esc(p.slug)}"><div><b>${esc(p.model??p.slug)}</b><small>${esc(p.asin)} · ${esc(checks[p.amazonIdentity])}</small>
      ${pack?`<strong>${pack}</strong>`:''}</div>
      <div><strong>${!p.linkValid?'Revisar destino':p.held?'Datos retenidos':p.currentRetailerOffer?'Con oferta verificada':refs.length?'Referencia privada':'En revisión'}</strong>
      <small>Último dato manual<br>${esc(p.lastPriceCheck??'Sin fecha')}</small></div>
      <div class="sources">${refs.length?refs.map(row).join(''):esc(p.note??'Sin lectura vigente para esta variante.')}
      ${p.monitor?`<small>${link(p.monitor.url,p.monitor.store)} · ${date(p.monitor.observedAt)}</small>
      <span data-until="${esc(p.monitor.validUntil)}" data-from="${esc(p.monitor.observedAt)}" hidden>
      ${p.monitor.status==='price_only'?'<b>'+money(p.monitor.price)+'</b> · Stock sin confirmar':p.monitor.status==='review_candidate'?'Nueva coincidencia para revisar':p.monitor.status==='model_only'?'Modelo identificado, sin oferta':p.monitor.status==='variant_not_listed'?'La tienda muestra otras variantes':'Sin coincidencia exacta en el índice de la marca'}</span><small class="expired-price">Consulta vencida</small>`:''}
      ${p.failedSources?.length?`<small>Sin verificación en ${esc(p.failedSources.join(', '))}</small>`:''}</div></article>`;
  };
  return `<!doctype html><html lang="es-AR"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<meta name="referrer" content="no-referrer"><meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src 'unsafe-inline'; script-src 'unsafe-inline'">
<title>Mantenimiento de catálogo · FLOWHOME</title><style>${boardStyle}
article{grid-template-columns:minmax(0,1.65fr) 1fr 1fr 1.35fr;overflow-wrap:anywhere}article div{min-width:0}em{white-space:nowrap;display:inline-block}
.sources{grid-column:3/-1}.source{display:grid;align-items:center;gap:10px;grid-template-columns:1fr 1fr}.source+.source{border-top:1px solid #dbe6ef;margin-top:10px;padding-top:10px}.expired-price{color:#9a4216}span:not([hidden])+.expired-price{display:none}
@media(max-width:760px){article{grid-template-columns:1fr 1fr}.sources{grid-column:1/-1}.source{grid-template-columns:1fr}.source small{margin-top:3px}}</style></head>
<body><header><div><nav><div>FLOW<span>HOME</span></div><a href="mercado.html">Ver mercado de EE. UU.</a></nav>
<h1>Control del catálogo</h1><p>Informe privado del ${date(generatedAt)} · Hora argentina · Datos al cierre del control</p>
<div class="stats">${[[m.usCoverage+' / '+catalogReview.length,'Con precio y stock de EE. UU.'],[m.usAvailable,'Disponibles en alguna tienda'],[m.regionalOnly,'Solo en otra región'],[m.missing,'Sin precio verificado']].map(([n,t])=>`<div><b>${n}</b>${t}</div>`).join('')}</div></div></header>
<main><aside><div class="line"><b>Amazon · ${m.identityMatches} identificadores confirmados por API</b><small>Próximo control · ${date(nextScheduledCheck)}</small></div>
<p>${m.identityAccess==='ready'?'La consulta de Amazon solo verifica identificadores.':'La consulta automática de Amazon está inactiva.'} Cada importe en dólares corresponde a la variante y la tienda indicadas. En Staples se verifica la entrega. El retiro local puede variar.</p>
<p>Cambios de precio o disponibilidad · ${m.storeChanges} &nbsp; Precio sin stock confirmado · ${m.priceOnly} &nbsp; Promociones de afiliación verificadas · ${m.activePromotions}</p></aside>
<div class="warn" id="expired" hidden>Hay datos vencidos. Abrí de nuevo el informe después del siguiente control.</div>
<noscript><p>Activá JavaScript para ver los precios que siguen vigentes.</p></noscript>
${watch?.placed?`<aside><h2>Prioridades de portada · ${watch.covered} de ${watch.placed} con disponibilidad al cierre</h2>
<p>Referencias privadas en tiendas de EE. UU. No confirman stock de Amazon ni comisiones. Elegí un modelo para revisar la fuente y el vencimiento.</p>
<ol>${tasks(watch.rows.filter(r=>r.room))}</ol>
<details><summary>Revisar el resto del catálogo</summary><ol>${tasks(watch.rows.filter(r=>!r.room))}</ol></details></aside>`:''}
${['Tiendas de EE. UU.','Variantes de EE. UU. consultadas desde otra región','Precio sin disponibilidad confirmada','Pendientes de verificación'].map((title,i)=>{
  const records=priorities.filter(p=>group(p)===i);
  return records.length?`<h2>${title} · ${records.length}</h2><section>${records.map(card).join('')}</section>`:'';
}).join('')}
<h2>Promociones editoriales</h2><section>${promotions.records.map(d=>`<article><div><b>${esc(d.productSlug)}</b></div><div>${esc(deals[d.state])}</div><div><small>Fin UTC · ${esc(d.end?.slice(0,10)??'Desconocido')}</small></div><div>${d.linkValid?'Destino coherente':'Revisar destino'}</div></article>`).join('')||'<article>Sin registros</article>'}</section>
<footer><small>Los paquetes de otras tiendas pueden diferir de los de Amazon. Una respuesta incompleta tampoco confirma que un producto se haya agotado.</small></footer></main>
<script>
function refresh(){
  const now=Date.now();
  let expired=now>=${Date.parse(nextScheduledCheck)} || now<${Date.parse(generatedAt)};
  for(const item of document.querySelectorAll('[data-until]')){
    item.hidden=!(Date.parse(item.dataset.from)<=now && now<Date.parse(item.dataset.until));
    if(item.hidden) expired=true;
  }
  document.getElementById('expired').hidden=!expired;
}
refresh();setInterval(refresh,1000);addEventListener('pageshow',refresh);document.addEventListener('visibilitychange',refresh);
</script></body></html>`;
}

export function switchBotBoard(report) {
  const paused=report.errors.some(i=>i.reason==='switchbot_written_exception_required');
  const {rows,summary:s,missing,comparedWith,status,fetched,rejected,listings}=report.switchBotCJ;
  const dateAt=date(report.market.observedAt);
  const until=rows.length?Math.min(...rows.map(r=>Date.parse(r.validUntil))):0;
  const issues=report.errors.filter(i=>['switchbot','switchbot-cj-us','switchbot-links','market'].includes(i.source));
  const sorted=[...rows].sort((a,b)=>Number(!!b.changes.length)-Number(!!a.changes.length) ||
    Number(!!b.slug)-Number(!!a.slug) || Number(b.inCatalog)-Number(a.inCatalog) || b.price-a.price);
  return `<!doctype html><html lang="es-AR"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="referrer" content="no-referrer">
<title>SwitchBot US · FLOWHOME</title><style>
${boardStyle}
</style></head><body><header><div><nav><div>FLOW<span>HOME</span></div><a href="mercado.html">Catálogo completo</a></nav>
<h1>SwitchBot en EE. UU.</h1><p>Seguimiento privado · ${dateAt} · Hora argentina</p>
<div class="stats">${[[s.verified,'Variantes verificadas'],[s.inStock,'Con stock en la tienda'],[s.matched+' / '+s.tracked,'Modelos en seguimiento fijo'],s.linkStatus==='ready'?[s.localLinks,'Enlaces CJ en V8 local']:[listings,'Ofertas de afiliado']].map(([n,title])=>`<div><b>${n}</b>${title}</div>`).join('')}</div></div></header>
<main><aside><div class="line"><b>${s.linkStatus==='ready'?'SwitchBot US · Enlaces de CJ verificados en la última lectura':s.linkStatus==='unconfirmed'?'Enlaces de CJ pendientes de verificación':esc(stage[status]??'Revisar conexión')}</b><small>Próximo control previsto · ${date(report.nextScheduledCheck)}</small></div>
<p>${paused?'Consulta directa suspendida por las condiciones de SwitchBot. La revisión de CJ sigue separada. La falta de datos no significa que un producto se agotó.':status==='received'?`CJ entregó ${fetched} registros. Se descartaron ${rejected} y quedan ${s.review} coincidencias para revisar.`:'Los precios y el stock corresponden a la tienda de SwitchBot. Los enlaces de este panel son directos y no generan comisiones.'}</p>
<p>${comparedWith?`Cambios en ${s.changes} variantes desde el control del ${date(comparedWith)}.`:'Primera lectura comparable pendiente. Los próximos controles marcarán cambios de precio y stock.'}</p></aside>
<p id="expired" hidden>La lectura ya venció o está incompleta. Abrí el informe más reciente antes de usar estos datos.</p>
${issues.length||missing.length?`<p class="warn">Verificación incompleta. ${esc([...missing,...issues.map(i=>i.reason)].join(' · '))}. Un dato faltante no indica falta de stock.</p>`:''}
<h2>Precios y disponibilidad</h2><section>${sorted.map(r=>`<article><div>${link(r.url,r.name)}<small>${esc(variant(r))}</small></div>
<div><b>${r.available?money(r.price):'—'}</b></div><div><em class="${r.available?'':'out'}">${r.available?'Con stock':'Agotado'}</em></div>
<div>${esc(decisions[r.reason]??'Revisar')}<small>${r.inCatalog?'Ficha V8':r.slug?'Modelo preparado':'Lista del fabricante'}</small>${r.changes.map(k=>`<strong>${esc(deltaLabels[k])}</strong>`).join(' · ')}</div></article>`).join('')||'<article>Sin variantes verificadas.</article>'}</section>
<footer><small>Importes en dólares estadounidenses para la variante indicada, sin envío ni impuestos adicionales. La presencia en la selección del fabricante no acredita ventas. Cada oferta requiere permisos y una coincidencia con CJ.</small></footer></main>
<script>function check(){const expired=Date.now()>=${until||0};document.getElementById('expired').hidden=!expired;document.querySelector('section').hidden=expired}check();setInterval(check,15000)</script></body></html>`;
}
