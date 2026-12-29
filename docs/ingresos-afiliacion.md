# FLOWHOME · Medición privada de Amazon US, CJ y GA4

El informe vigente está en [income.md](../reports/commerce/income.md). Los datos permanecen en `reports/commerce/`, fuera de Git y del sitio. No se guardan usuarios, cuentas de compradores, pedidos individuales ni credenciales. Se leen totales y agregados. El enlace de entrada no identifica necesariamente el producto comprado.

## Cambio de tienda de Amazon US

Amazon cerró `flowhome-20` el 26/12/2026. La nueva inscripción de FLOWHOME recibió `flowhomedev-20` el 28/12/2026. La revisión definitiva sigue pendiente. Usá el campo `amazonTag` de `--period`. Los cortes que terminan antes del alta corresponden a la tienda anterior. Si no hay informe disponible para el identificador y el intervalo indicados, omití la observación. El primer corte de la nueva tienda abarca el 28 de diciembre y se calcula al finalizar ese día en Buenos Aires. Se reinicia el intervalo de las tres fuentes juntas para evitar mezclar identificadores. Una inscripción por sí sola no demuestra que el sitio esté publicado con ese ID ni que haya ventas.

## Comprobar qué cuenta usa la web pública

En cada ejecución normal, `scripts/commerce-income.mjs` lee la portada, las fichas públicas de Meross y del termostato de Amazon y el catálogo incluido en el cuestionario de flowhome.dev. Hace cuatro lecturas de HTML sin cookies, redirecciones, ejecución de scripts ni visitas a las tiendas. El interruptor `FLOWHOME_DAILY_KILL_SWITCH=true` también desactiva esta comprobación.

Para consultar solo esos destinos sin escribir informes, ejecutá `node scripts/commerce-income.mjs --check-public-store`. El código de salida 0 requiere coincidencia completa de la muestra. El código 2 indica que queda algo por comprobar, incluido el caso de un control desactivado. La ejecución normal conserva por separado el estado financiero y el de los enlaces.

| Estado de la muestra | Qué hacer |
| --- | --- |
| `retired` | Si el estreno está pendiente, conservar el cambio con el rediseño. Si se observó antes la cuenta nueva, revisar la versión publicada. |
| `mixed` | Revisar las rutas donde conviven las dos cuentas, incluido el catálogo del cuestionario. |
| `mismatch` | Comprobar destino, ASIN, modelo, etiqueta y atributos del enlace. |
| `unverified` | Falta una respuesta utilizable. No deducir que el cambio se publicó. |
| `current` | Las rutas seleccionadas pasaron el control. Verificar el resto de la entrega, el carrito y los informes de ventas. |

El campo `publicStore.firstMatch` en el informe local conserva la primera observación coincidente disponible para esa cuenta. Puede ser posterior a la publicación y no prueba una fecha de despliegue ni cobertura continua. La observación queda fuera del historial de comisiones y no cambia el intervalo de medición de cada red, el cálculo por cien usuarios ni la confirmación de ventas. Si se pierde el informe local, la fecha se vuelve a registrar desde la primera coincidencia posterior.

## Primeras señales y correcciones

Desde el 28 de diciembre la tarea diaria de Codex lee `amazonTag` del mismo comando `--period` que fija las fechas. Antes de ingresar Amazon, compará el filtro visible de Products con el identificador de ese corte. Si el identificador requerido no está disponible, dejá Amazon sin cobertura. La tarea sigue consultando CJ y Google. La etiqueta de la web se controla por separado y se actualizará con el rediseño.

La primera vez que hay una señal en un corte de días cerrados, el proceso crea `reports/commerce/commission-signals.local.json`. Guarda por separado la primera señal positiva pendiente de CJ, la primera firme de CJ y el primer saldo neto positivo de Amazon con envíos para cada ID de tienda. Solo necesita que la red correspondiente tenga datos verificados. Funciona aunque falten GA4 o la otra red. El informe del día en curso de CJ se consulta aparte.

Cada entrada indica cuándo se observó el dato, el intervalo, la cantidad y el importe agregado de la categoría. En CJ una venta positiva puede coexistir con otros ajustes negativos. La fecha de observación puede ser posterior a la compra. Dos señales podrían corresponder a operaciones distintas. Si hay devoluciones, el corte vigente refleja los cambios disponibles y la observación original se conserva como antecedente. Usá los informes de las redes para confirmar atribución, ajustes y cobro. No sumes estas señales ni las uses para calcular ganancias por visitante.

En Amazon, el [informe de ganancias](https://affiliate-program.amazon.com/help/node/topic/GCDWWRFEMW3Q2TE2) separa unidades enviadas, ventas brutas y comisiones. El control distingue tres casos.

| Estado | Evidencia y acción |
| --- | --- |
| `summary` | El total de la tienda es positivo y hay envíos. Falta el detalle por ASIN. Conservar el saldo y buscar el desglose antes de confirmar la primera comisión. |
| `review` | Revisar ajustes si el total es positivo sin envíos, si los importes positivos y los envíos corresponden a ASIN distintos o si otros ajustes compensan el saldo positivo de un producto. |
| `confirmed` | El saldo de la tienda es positivo y el detalle conciliado contiene al menos un ASIN con unidades enviadas y comisión neta positiva. Comprobar aparte la procedencia legítima, la tienda, el intervalo y las eventuales devoluciones antes de dar por alcanzado el objetivo comercial. |

El registro distingue el primer saldo agregado con envíos (`amazon_firm`) de la primera coincidencia por producto (`amazon_matched`). Esta última cuenta ASIN distintos. Ambos registros muestran el saldo neto de su respectivo corte y pueden corresponder a la misma operación. Nunca los sumes. La comparación se hace antes de agrupar artículos fuera del catálogo. Los estados `summary` y `review` dejan una advertencia de cobertura parcial y conservan el total válido de Amazon para el cálculo por 100 visitantes. Los cortes sin evidencia de Amazon siguen como `unknown`.

Si el archivo es ilegible o inconsistente, el informe muestra `registro_incompleto` y conserva el archivo sin reemplazarlo. El historial de cortes conjuntos sigue separado. Para probar ambos controles sin consultar las redes, ejecutá `node --test test/amazon-presence.test.mjs test/commission-signals.test.mjs test/income.test.mjs test/amazon-reconciliation.test.mjs`.

Para volver a una versión anterior del lector, conservá una copia privada íntegra del registro de señales. Un lector antiguo no reconoce `amazon_matched`. Si esa fila ya existe, mantené el lector actualizado hasta contar con una migración compatible. No edites el historial para que pase la validación.

## Rendimiento por página

El informe privado `income.md` identifica en qué página se registró cada vista, alta en la lista y salida de afiliado a Amazon o CJ. Usa `pagePath` sin la cadena de consulta y `eventName`, con el dominio exacto y las mismas fechas que el informe de ingresos. Compara las filas con una segunda lectura agrupada solo por evento. Los resultados parciales, con muestreo, umbrales, agregación por límites de filas o diferencias frente a los totales disponibles quedan fuera del desglose. Ver [dimensiones de Google](https://developers.google.com/analytics/devguides/reporting/data/v1/api-schema) y [respuesta de informes](https://developers.google.com/analytics/devguides/reporting/data/v1/rest/v1beta/RunReportResponse).

El lector usa el acceso de lectura de GA4 ya previsto. Si falta, admite en la observación de Google el campo opcional `pages`. Debe incluir `complete: true`, `rowCount`, `totals` con los cuatro recuentos verificados de `page_view`, `list_add`, `affiliate_click` y `cj_click`, y `rows` con una fila por combinación de `path`, `event` y `count`. Un informe vacío sin totales numéricos no justifica ingresar cero. No incluyas consultas, fragmentos ni identificadores. Solo se conservan las rutas del mapa de sitio compilado y las herramientas fijas. Las demás se agrupan como «Otras páginas». Sin el mapa se conserva solo el detalle de esas herramientas.

Salidas por 100 vistas se calcula por página con el recuento de clics a Amazon y CJ. Un visitante puede repetir el gesto. Este dato no mide la conversión a compra ni identifica la página de llegada a una sesión. Las comisiones por 100 visitantes se siguen calculando con el total de usuarios únicos del sitio y las comisiones verificadas por las redes. Ningún cambio en la página pública es necesario para ejecutar este informe local.

## Rutina diaria

La tarea de Codex de este equipo «FLOWHOME · Ingresos diarios por 100 visitantes» consulta los informes a las 21:50 en Buenos Aires. Utiliza las sesiones vigentes de Chrome y requiere que la PC y Codex estén disponibles. CJ tiene un lector local independiente. La [tarea de Windows existente](medicion-cj.md) también recalcula el cruce después de actualizar CJ a las 10:35, las 22:35 y al iniciar sesión. Cada lectura consulta la API de comisiones de SwitchBot. El cálculo reutiliza la vinculación privada del equipo. Si una entrada falta, la cobertura queda parcial. El último resultado completo de días anteriores se conserva con su fecha.

1. En la raíz de la V9 verificá que `FLOWHOME_DAILY_KILL_SWITCH` no sea `true` y ejecutá `node scripts/commerce-income.mjs --period`. Usá exactamente las dos fechas inclusivas `from` y `through`. Antes del primer día completo del 21 de diciembre de 2026 el período es histórico y está excluido del indicador. A partir del 22 de diciembre el primer cálculo toma el día 21. La ventana va creciendo hasta 28 días completos y después se desplaza. El día de prueba del 20 queda fuera del cálculo. Las cifras recientes pueden cambiar.
2. En Chrome abrí [Eventos de GA4](https://analytics.google.com/analytics/web/#/a184097493p543571866/reports/explorer?params=_u..nav%3Dmaui&ruid=top-events,business-objectives,examine-user-behavior&collectionId=business-objectives&r=top-events) de FlowHome. Verificá el intervalo y aplicá el filtro temporal de informe «Nombre de host» con coincidencia exacta `flowhome.dev` o regex anclada `^flowhome\.dev$`. Leé «Total de usuarios» de la fila total, con todos los eventos y sin umbrales, muestreo ni filas truncadas. No sumes usuarios diarios o por evento. Si hay una credencial válida de lectura para la [API de Analytics](https://developers.google.com/analytics/devguides/reporting/data/v1/rest/v1beta/properties/runReport), el proceso privado prefiere esa consulta a la observación. El acceso por navegador no genera credenciales renovables.
3. Para los desgloses de Google usá la métrica «Número de eventos» de `affiliate_click` y `cj_click` y, por separado, las dimensiones secundarias `product_slug` y `cta_position`. Registrá cada combinación una sola vez. Comprobá el total contra la fila de ese evento, con todas las páginas. Si el detalle no está disponible, usá null. Un clic no es una venta y sus dos desgloses nunca se suman entre sí. Los CTA de las especificaciones de producto pueden ser enlaces sin afiliación.
4. En [Amazon Associates US](https://affiliate-program.amazon.com/reporting?view=products) verificá la tienda, elegí el identificador que devolvió `--period` en `amazonTag` y «Custom» con las dos fechas en formato estadounidense. Si la tienda de ese corte ya no está disponible, omití la observación. Verificá de nuevo el intervalo tras «Show results». Leé las comisiones por artículos de Products, los clics, unidades pedidas y enviadas. Contabilizá el importe neto de devoluciones y ajustes de producto. Excluí bonos y bounties. Si hay bonos y falta una separación fiable, omití la observación. Evitá usar «Ordered revenue» o «Items shipped revenue» como ingreso del afiliado. El contador de clics de Overview para todos los identificadores va aparte en `allClicks`. Si falta ese control usá null.
5. Si hay ventas, buscá el [informe de ganancias](https://affiliate-program.amazon.com/help/node/topic/GQ5FS7J76MT59WLW) del mismo alcance. Agrupá por ASIN comprado con las unidades enviadas y la comisión neta, incluyendo devoluciones con signo. Nunca uses la URL de referencia como sustituto del ASIN vendido. Verificá que los subtotales de artículos y comisiones coincidan con el encabezado. Si solo se puede certificar el encabezado, guardá el total y `products: null`. Si falla también el encabezado, omití el origen. Restaurá los filtros iniciales en las pestañas de prueba. No solicites cambios de cuenta ni envíes datos a terceros.
6. Cargá solo observaciones verificadas, una por origen, mediante JSON por entrada estándar. En PowerShell usá las variables `$ga` y `$amazon` como tablas con los valores observados. Los nombres de campo son obligatorios salvo los detalles opcionales. Las fechas se expresan en formato ISO de día sin hora. El proceso sella el momento de lectura y conserva solo los campos permitidos.

```powershell
$ga | ConvertTo-Json -Compress -Depth 6 | node scripts/commerce-income.mjs --observe ga4
$amazon | ConvertTo-Json -Compress -Depth 6 | node scripts/commerce-income.mjs --observe amazon
node scripts/commerce-income.mjs
```

| Fuente | Constantes y campos | Desgloses opcionales |
| --- | --- | --- |
| Ambas | `from`, `through`, `complete=true` | Ninguna estimación |
| Google | `source=ga4.totalUsers`, `property="543571866"`, `host=flowhome.dev`, `zone=America/Argentina/Buenos_Aires`, `count` entero | `clicks` lista de objetos con event, slug, clicks. `positions` lista con event, position, clicks |
| Amazon | `source=amazon.products`, `market=US`, `currency=USD`, `tag` idéntico al `amazonTag` del corte, `excludesBonus=true`, `netUSD` numérico, `orders`, `shipped`, `clicks` enteros | `allClicks` y `products` con asin, netUSD, shipped |

## Interpretación y recuperación

La fórmula es 100 × (comisiones de productos Amazon US + comisiones firmes de SwitchBot en CJ) / usuarios únicos medidos en ese período. [CJ](https://docs.cj.com/docs/pub-commissiondetail-api) aporta movimientos por fecha de contabilización. El informe excluye acciones pendientes y calcula ajustes con signo. Si hay más de un SKU en una venta sin reparto verificable, el ingreso conserva su importe y queda sin asignar. Un importe reconocido no garantiza el pago final. Amazon usa el calendario de su informe. Diferencias horarias en los extremos, consentimiento y devoluciones posteriores limitan la comparación. No se atribuye una transacción a una persona.

La prioridad por producto usa importe neto. El umbral inicial de tres unidades enviadas o tres ventas firmes y saldo positivo sirve para decidir qué probar, sin prometer significación estadística. Los candidatos locales con importes estimados se muestran aparte hasta vencer su observación. Con 20 clics y sin comisión visible, revisar la página y la atribución. Los datos no modifican el orden público.

Un corte parcial devuelve código 2. El historial mantiene hasta 180 ventanas con agregados de los tres orígenes, una por fecha de cierre. No sumar ventanas solapadas. Las observaciones con fecha distinta o más de un día de antigüedad quedan fuera. Para detener solo la lectura por navegador, pausá su tarea en Codex. Para separar el cruce del monitor, quitá del bloque de ejecución de `scripts/commerce-measure.mjs` la llamada a `income()` y el manejo de su estado. Preservá la tarea preexistente de CJ. Para validar sin consultas externas usá `node --test test/income.test.mjs`.
