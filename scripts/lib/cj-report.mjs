import {journeyLines} from './ga-journey.mjs';
const money=n=>Number.isFinite(n)?'US$ '+n.toLocaleString('es-AR',{minimumFractionDigits:2,maximumFractionDigits:4}):'Sin datos';
const date=t=>new Date(t).toLocaleString('es-AR',{timeZone:'America/Argentina/Buenos_Aires',hourCycle:'h23'});
export function reportText(r) {
  const {sales:s,period:p,visitors:v,today,catalog:c,contract,per100}=r;
  const complete=s?.status==='complete';
  const lines=[
    '# FLOWHOME · Comisiones de SwitchBot en CJ',
    '',
    'Actualizado el '+date(r.generatedAt)+' en Argentina. Período del '+p.from+' al '+p.through+' inclusive. El informe se vuelve a calcular en cada revisión.',
    '',
    '**Comisiones firmes por 100 usuarios medidos · '+money(per100)+'**',
    '',
    !complete?'CJ no devolvió un informe íntegro. Se suspendió el cálculo.':
    s.unassigned?'Hay movimientos sin sitio identificado. Hace falta conciliarlos antes de comparar períodos.':
    !v?'Falta un total de usuarios de GA4 del mismo período. El informe excluye sesiones, vistas y clics del denominador.':
    v.count===0?'GA4 reportó cero usuarios. Hay que verificar la recepción de datos antes de calcular el indicador.':
    per100===null?'Todavía falta confirmar cobertura desde el primer día del período.':
    'El cálculo divide las comisiones firmes por los usuarios únicos medidos en flowhome.dev y multiplica por 100.',
    ...(r.early?['','**Desde la recuperación** · '+r.early.period.from+' a '+r.early.period.through+
      ' · '+(r.early.users??'Sin lectura de')+' usuarios · '+money(r.early.firmUSD)+' firmes · '+money(r.early.per100)+' por 100. Muestra inicial.']:[]),
    '',
    '| Indicador | Resultado |','| --- | ---: |',
    '| Usuarios totales de GA4 | '+(v?.count??'Sin lectura')+' |',
    '| Ventas originales de la propiedad antes de ajustes | '+(s?.originals??'Sin lectura')+' |',
    '| Ventas con anuncio y referencia de entrada reconocidos | '+(s?.verifiedLinks??'Sin lectura')+' |',
    '| Pendientes o extendidas | '+money(s?.pendingUSD)+' |',
    '| Bloqueadas por CJ (locked) | '+money(s?.lockedUSD)+' |',
    '| Cerradas para pago (closed) | '+money(s?.closedUSD)+' |',
    '| Firmes tras ajustes (locked + closed) | '+money(s?.firmUSD)+' |',
    '| Ajustes incluidos en los importes anteriores | '+money(s?.adjustmentsUSD)+' |',
    '| Cobro en la cuenta bancaria | Sin conciliar |',
    '| Ventas de hoy hasta el corte, fuera del indicador | '+(today?.originals??'Sin lectura')+' |',
    '',
    ...journeyLines(r.journey),
    '## Control de atribución',
    '',
    complete?(s.records===0?'CJ no registró movimientos de SwitchBot en el período. Falta una compra real para comprobar la atribución de punta a punta.':
      'CJ devolvió '+s.records+' movimientos del anunciante. De las ventas, '+s.otherSites+' movimientos son de otra propiedad y '+s.unassigned+' carecen de propiedad identificable. '+s.corrections+' correcciones, '+s.priorAdjustments+' grupos con original fuera del corte. '+s.unmatchedLinks+' ventas sin la combinación esperada de anuncio e identificador de entrada. '+s.differentProduct+' con otra selección de artículos y '+s.unknownSKU+' sin detalle completo de producto.'):'Revisar la disponibilidad de la API y el último corte correcto.',
    '',
    'Se cuenta el movimiento por fecha de contabilización. Un pedido anterior puede generar una devolución en este período. Cada corrección se suma una sola vez con su signo. El identificador del enlace reconoce la variante de entrada. La compra se comprueba con el detalle de artículos informado por CJ.',
    '',
    '## Catálogo y contrato',
    '',
    'Afiliación y enlace para FLOWHOME · '+(c.grant?'verificados':'sin confirmar')+'.',
    '',
    contract?'Tasa base del '+contract.baseBps/100+' %. Ventana de atribución de '+contract.days+' días. Se comprobaron '+contract.lists.map(l=>l.count+' códigos de la lista '+l.id+' al '+l.bps/100+' %').join(' y ')+'.':'La lectura de condiciones o de las listas quedó incompleta. Se suspendió la prioridad comercial.',
    '',
    c.feedTotal!=null?'CJ entregó '+c.feedTotal+' filas. '+c.feedCurrent+' tienen menos de 24 horas y '+c.feedUsable+' ofrecen precio y disponibilidad verificables para el catálogo. Última actualización del proveedor en UTC · '+(c.feedLatest??'sin fecha')+'.':'Catálogo de CJ sin lectura completa.',
    '',
    'La vista privada tenía '+c.products+' productos SwitchBot con precio y existencia verificados al corte, '+c.out+' agotados y '+c.ranked+' con prioridad. Fichas de otras marcas con información vigente · '+(c.others??'sin lectura')+'. Los precios de la tienda conservan su fecha original. Al vencer se retiran automáticamente.',
    '',
    '## Estimaciones para una venta elegible',
    '',
    'Estas cifras dependen del precio al corte y de que CJ atribuya la venta. Se excluyen del indicador de ingresos.',
    '',
    '| Producto | Precio | Tasa | Comisión estimada | Vigente hasta (Argentina) |','| --- | ---: | ---: | ---: | --- |',
    ...r.estimates.map(x=>'| '+x.slug+' | '+money(x.priceUSD)+' | '+x.rateBps/100+' % | '+money(x.grossUSD)+' | '+date(x.validUntil)+' |'),
    '',
    '## Seguimiento de períodos anteriores',
    '',
    'Cada revisión vuelve a consultar los períodos para recoger cambios de estado y correcciones. Los períodos de 28 días son móviles.',
    '',
    '| Desde | Hasta | Ventas brutas | Firmes | Pendientes | Por 100 usuarios |','| --- | --- | ---: | ---: | ---: | ---: |',
    ...r.history.map(h=>'| '+h.period.from+' | '+h.period.through+' | '+(h.sales?.originals??'Sin lectura')+' | '+money(h.sales?.firmUSD)+' | '+money(h.sales?.pendingUSD)+' | '+money(h.per100)+' |'),
    '',
    'Fuentes de control · [Transacciones en CJ](https://members.cj.com/member/app/redirect?view=pubTransactions) · [Correcciones](https://docs.cj.com/docs/pub-commissiondetail-api) · [Tasas](https://docs.cj.com/docs/programterms-api) · [Listas](https://docs.cj.com/docs/itemlist-api) · [Usuarios de GA4](https://developers.google.com/analytics/devguides/reporting/data/v1/api-schema).',
  ];
  return lines.join('\n')+'\n';
}
