# FLOWHOME V8 · Operación local

El sitio en inglés se dirige a hogares de Estados Unidos. La moneda es USD. La portada, los enlaces y los contenidos se sirven desde el último build local. Antes de publicar se necesitan autorización, controles de despliegue y validación de cada canal.

## Qué cuenta como oferta

- Una ficha editorial contiene un enlace de Amazon y conserva sus requisitos de instalación. Una etiqueta de afiliado en la URL no prueba que la cuenta atribuya compras. El precio y el stock se confirman en la tienda cuando faltan datos autorizados.
- Una referencia de tienda es una observación privada de variante, paquete, fecha y disponibilidad. El control de las fichas originales puede incluir tiendas distintas de los fabricantes. Un fabricante puede aparecer en ambos controles.
- La ruta privada con `--switchbot-preview` proyecta la selección de `data/market-preview.json` y las variantes seguidas de SwitchBot. El cruce exige coincidencia de tienda, identificador, modelo, SKU, paquete, URL, moneda y plazo. Un agotado pierde precio y enlace. La referencia se retira al vencer, como máximo a las 24 horas. La vista incluye únicamente las variantes con una correspondencia preparada. Por ejemplo, el paquete de dos bombillas de Wyze queda en el panel hasta validar su equivalencia con la ficha.
- Cada precio privado se mantiene fuera del presupuesto confirmado, los eventos de afiliados y el orden comercial. El filtro de stock funciona con observaciones vigentes dentro de la vista elegida. Si vence el último dato, se desactiva para evitar dejar al comprador con una lista vacía.
- La portada puede destacar hasta tres opciones. Para ser candidato hace falta una oferta actual con permiso y stock, confianza editorial de al menos 0,70, comisión mínima de US$1, neto esperado y observado por cada 100 clics de al menos US$1, 30 clics observados como mínimo, una venta retenida y datos de rendimiento de hasta 14 días. Las hipótesis quedan excluidas. Un accesorio se ofrece como complemento.
- La base del orden es el menor neto diario entre proyección y liquidación, ponderado por confianza editorial y evolución de demanda. La señal adicional de 0 a 100 pondera demanda (25), comisión bruta (20), ventas retenidas por clic (20), respaldo editorial (15), frescura (10) y ventas retenidas por día (10). Sin demanda reciente se usan ventas retenidas diarias como aproximación. Modula la base entre 0,8 y 1. Los importes hipotéticos de los programas y la popularidad de una colección no habilitan destacados.

## Uso

1. Desde el repositorio, ejecutar `npm run build`. Para ver solo el canal comercial usar `npm run commerce:preview -- 4354`. Para revisar además las referencias locales usar `npm run commerce:preview -- 4355 --switchbot-preview`. Ambos escuchan en 127.0.0.1. La página de catálogo está en `/products/`.
2. La tarea local de Windows corre a las 10:07 de Argentina. Requiere que el equipo pueda ejecutar la tarea y consultar las tiendas. Revisar con `npm run commerce:status`. El ciclo lee la configuración, los datos de tiendas y las fuentes habilitadas. Para recalcular desde el último corte local usar `node scripts/commerce-cycle.mjs --offline --force`. Para leer las fuentes habilitadas de nuevo usar `node scripts/commerce-cycle.mjs --force`.
3. Abrir [el panel](../reports/commerce/v8.html) después de cada corte. La tabla se oculta al vencer la primera referencia. Las dos vistas y el panel se actualizan desde el estado privado del equipo. Una web publicada requiere un canal autorizado de entrega separado.
4. Para CJ, consultar [la guía del lector](commerce-cycle-local.md#activating-the-approved-feed). El comando `npm run commerce:cj-status` usa únicamente el CID vinculado, la autorización explícita para lectura del proceso y su credencial privada. Nunca incluir credenciales en archivos de proyecto ni en chat. Consulta [Advertiser Lookup](https://docs.cj.com/docs/advertiserlookup-api) para SwitchBot y comprueba relación activa. Si recibe `joined`, pide el total de registros USD en [Product Feed](https://docs.cj.com/docs/productfeed-api-search). Un total cero, una consulta sin respuesta o la falta de permisos no prueban un rechazo. El diagnóstico nunca activa canales. Revisar el PID, condiciones, permisos de exhibición, dominios, SKU y destino antes de activar.
5. El configurador admite cuatro ambientes en el dispositivo. El visitante selecciona mecanismo, control, cantidad y límite de gasto. El plan guarda las elecciones y recalcula al volver. El aviso de presupuesto solo se confirma con precios autorizados completos y vigentes, antes de envío e impuestos. El total privado es ilustrativo y se distingue visualmente. La lista de modelos de Amazon es independiente de las cantidades en el plan. Una simulación visual no certifica compatibilidad.
6. La medición respeta el consentimiento. `setup_start`, `setup_no_fit`, `setup_complete` y `retailer_click` cubren interacción, incompatibilidad, guardado y salida. El guardado de un plan no equivale a una compra. Para medir cada visita una sola vez, deduplicar sesiones antes de consolidar. La confirmación de pedidos y comisiones debe venir del comercio. Evitar clics propios para probar afiliación.

## Corte de negocio

Los cortes de Amazon se conservan en `reports/commerce/amazon-summary.local.json` como una lista de hasta seis períodos con mercado US, fechas `from` y `through`, clics `clicks`, unidades pedidas `orderedItems` e ingresos `earningsUSD`. Son lecturas manuales del informe por tienda. El ciclo las muestra por separado aunque las fechas se solapen. Están excluidas de la selección de productos y de las métricas del sitio.

La entrada opcional `reports/commerce/kpis.local.json` queda fuera de Git. Debe contener solo los siguientes agregados del mismo período y mercado. Si faltan, el panel muestra “Sin datos”. El ciclo puede leer este archivo automáticamente, pero la obtención de estadísticas de cada cuenta sigue pendiente de acceso.

| Campo | Significado |
| --- | --- |
| from, through | Fechas UTC inclusivas con formato AAAA-MM-DD |
| sessions, engaged | Sesiones medidas y sesiones con interacción |
| started, finished | Sesiones que inician y que guardan una configuración |
| shopVisits, clicks | Sesiones con salida al comercio y total de clics |
| orders, returns | Pedidos atribuidos y pedidos devueltos en la misma cohorte |
| settledUSD, costsUSD | Comisiones liquidadas tras reversiones y costos totales asignados en USD |

El neto por mil visitas se calcula sobre comisiones liquidadas menos costos. Las comisiones ya revertidas no se descuentan dos veces. Para decidir por modelo, los cortes por producto se incorporan a las [fuentes del ciclo](commerce-cycle-local.md) con evidencia y período. El panel global no reparte los ingresos entre productos.

## Próximas decisiones comerciales

Priorizar el recorrido de persianas por su capacidad para resolver una duda de compatibilidad antes de vender. Comparar contra lámparas y acceso a la casa usando visitas, guardados, clics y comisiones liquidadas por mil visitas. Si hay clics sin atribución, verificar la cuenta y los destinos antes de invertir. Si hay visitas con pocas selecciones, revisar la primera pregunta y el ejemplo. Si hay selecciones sin clics, revisar el costo del conjunto y las alternativas de la tienda.

Para diversificar, evaluar [Roborock US](https://us.roborock.com/pages/roborock-affiliate-program) para limpieza y [Govee US](https://us.govee.com/pages/affiliate) para iluminación. Son candidatos. Falta confirmar elegibilidad, condiciones y permisos de catálogo para FLOWHOME antes de solicitar o estimar ingresos.
