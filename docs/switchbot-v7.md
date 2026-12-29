# SwitchBot en FLOWHOME V7 y V8

La V8 incluye un [lector de cuenta y productos para Windows](cj-windows.md). Para comprobar el acceso usá primero `npm run commerce:cj-status`. Es independiente de la autorización para publicar ofertas y de la sesión web.

## Operación actual

Desde el 20 de diciembre de 2026, la tarea de Windows omite las consultas automáticas a la tienda de SwitchBot. La [sección 12, inciso i](https://us.switch-bot.com/pages/switchbot-terms-of-service) prohíbe extraer datos del sitio por ese medio. El control de CJ y las demás marcas conserva su horario de las 10:07 de Argentina. Los datos privados anteriores vencen en 24 horas como máximo. La [preparación del catálogo remoto](catalogo-remoto-v8.md) usa CJ como fuente preferente y mantiene la entrega pública desactivada.

## Referencias históricas de la tienda y controles para una eventual autorización

La V8 sigue 21 variantes en 20 páginas aunque salgan de la [colección del fabricante](https://us.switch-bot.com/collections/best-selling). También revisa hasta doce productos de esa colección. Cada coincidencia cuenta una sola vez. Las ocho referencias originales se detallan abajo. Se suman Solar Panel 3, Bot, Hub Mini Matter Enabled, Meter Plus, Meter Pro, Contact Sensor, Motion Sensor, Plug Mini, Remote, Meter, Keypad Touch, Keypad y Plug Mini con HomeKit. Los dos teclados comparten una página y tienen SKU y destinos distintos. La lista actual se eligió por la identidad de las variantes en tienda y es independiente de los 21 registros históricos del catálogo de CJ.

Con la opción privada de enlaces, cada lectura verifica el mercado estadounidense, el paquete, el SKU y el identificador de variante. Contrasta precio en dólares y disponibilidad entre la [respuesta de producto de Shopify](https://shopify.dev/docs/api/ajax/reference/product) y la oferta estructurada de SwitchBot US. Si la variante figura en la colección, exige coincidencia adicional. Un error de consulta deja el estado sin confirmar. Un agotado verificado retira el precio y el botón. Las referencias caducan en 24 horas como máximo. Se excluyen cupones, gastos de envío e impuestos.

| Modelo | Variante seguida | Uso en la V7 |
| --- | --- | --- |
| Hub 2 | Una unidad | Ficha existente |
| Hub Mini | Blanco estándar, una unidad | Control remoto en el configurador V8 |
| Blind Tilt | Una unidad | Ficha existente |
| K10+ Pro Combo | Variante estándar | Tarjeta preparada |
| Air Purifier | Variante estándar | Tarjeta preparada |
| Roller Shade | Gris, tamaño S, una unidad | Tarjeta preparada |
| Curtain 3 | Riel U, una unidad | Tarjeta preparada |
| Lock Pro | Plateado | Tarjeta preparada |

Las tarjetas nuevas usan íconos de categoría de FLOWHOME. No se copiaron fotos de la tienda. Los modelos adicionales pasan a observación en el panel privado. Los controles comparables marcan nuevas variantes, subas, bajas, faltantes confirmados y reposiciones. Cuando se modifica el listado fijo o falla un control, se establece una nueva base antes de comparar. El sistema guarda la dirección del cambio sin acumular un historial de precios.

## Comprobación local

Desde la raíz del proyecto, `npm run commerce:status` muestra la última lectura y el próximo control. En `switchBotCJ`, `verified` cuenta variantes comprobadas en tienda, `matched` cuenta las que coinciden con la lista fija y `localLinks` cuenta enlaces aptos para la V8 privada. Los campos `status`, `readerAccess` y `listings` pertenecen al canal de publicación por catálogo de CJ y pueden seguir desactivados.

Para probar la V8 en este equipo, ejecutá `npm run build` y `npm run commerce:preview -- 4357 dist --switchbot-preview`. Abrí [el catálogo filtrado](http://127.0.0.1:4357/products/?q=SwitchBot). Solo este servidor en la PC habilita `/__local/catalog` para esta vista. Las ofertas con destino de CJ participan de los presupuestos y filtros locales. Todas tienen `featured: false`. La selección destacada requiere rendimiento real. Las referencias de otras tiendas quedan fuera de los presupuestos. Cerrá la vista con Ctrl+C.

Para suspender los enlaces de la V8 local, establecé `productLinks` en `false` en el archivo privado de Windows y ejecutá `npm run commerce:cycle -- --offline --force`. El modo de investigación recupera sus enlaces directos sin comisión. Para reactivar, usá `true` y un ciclo con conexión. La entrega pública conserva los controles siguientes. Antes de publicar la ruta alternativa con datos directos, verificar los permisos de exhibición y configurar un origen remoto que aplique los mismos vencimientos. No abrir la PC a Internet.

## Canal separado de publicación por catálogo de CJ

1. Comprobar en [CJ](https://members.cj.com/member/app/publisher/home) la aceptación de SwitchBot, el acceso al catálogo de EE. UU., los dominios de atribución, la vigencia y los permisos de exhibición y conservación. Si no proporcionan un catálogo apto, mantener el canal comercial desactivado. Solicitar una fuente autorizada antes de usar información de tienda en la web pública.
2. Seguir la [configuración del lector](commerce-cycle-local.md#activating-the-approved-feed). Reservar `FLOWHOME_CJ_TOKEN` y `FLOWHOME_CJ_SWITCHBOT_READ_APPROVED` para el entorno privado del proceso de lectura. Nunca incluir la credencial en la web, en un informe ni en el archivo de identificadores. La [autenticación de CJ](https://developers.cj.com/authentication/overview) usa una credencial privada. El lector de Windows tiene su propia credencial para consultas privadas.
3. Hacer una primera lectura con `approved: []` y `deliveryEnabled: false`. El lector usa [Product Feed](https://developers.cj.com/graphql/reference/Product%20Feed), filtra la relación JOINED, el anunciante y USD. El desplazamiento inicial es cero y se admiten hasta 1.000 filas. Si las páginas se superponen, hay errores o cambia el total, se descarta el lote. Revisar los campos, la fecha de actualización, el formato real de los enlaces y el identificador de cada variante contra la primera respuesta autorizada.
4. Revisar `reports/commerce/report.json` en `switchBotCJ.checks`. Las coincidencias sin aprobar figuran como `review_required`. Una aprobación por identificador exige el mismo `productId` de CJ. La alternativa `matchBy: "verified-gtin"` omite `productId` y fija `gtin`, `variantId` y `pack` de la plantilla revisada. Exige un GTIN único, con dígito de control válido, y la misma presentación. Este criterio tolera un cambio de código interno de CJ. Ambas opciones requieren la aprobación editorial y su fecha límite. Las variantes sin revisar quedan fuera de venta.
5. Ejecutar `npm run commerce:cycle -- --force` y revisar la vista local. La oferta exige coincidencia de tienda, URL, paquete, stock y precio. Se aplica el vencimiento más próximo de los datos, condiciones de uso, vigencia editorial o promoción, con un máximo de 24 horas. Si ambas fuentes confirman que se agotó, se retiran el importe y el enlace de SwitchBot. Las fichas existentes conservan el aviso. Si la variante no está disponible de inmediato, falta información o las fuentes discrepan, se omite el bloque. La oferta vuelve con el siguiente control válido.
6. No completar comisiones o costos con estimaciones del formulario de inscripción. Para destacar productos se requiere rendimiento atribuido, según las [reglas de selección](commerce-cycle-local.md#selection-rules-and-their-units).

## Entrega dinámica y vuelta atrás

El servidor independiente arranca con `npm run commerce:switchbot-origin -- 4358` y escucha solo en 127.0.0.1. La única ruta permitida es `GET /api/catalog/switchbot`. El servidor de vista previa ofrece la misma ruta. Responde sin caché y sin acceso directo a la API de CJ. Lee el estado privado generado por la tarea y compara la configuración en cada solicitud. La respuesta expone solamente la versión, la hora, los productos aptos y los avisos de agotados. No sirve archivos.

Para una publicación futura se necesita primero un origen operativo con acceso al estado actualizado y un proxy HTTPS del mismo dominio que exponga exclusivamente esa ruta. La versión estática de Cloudflare Pages por sí sola no ejecuta ese proceso. No exponer el equipo personal ni la carpeta de informes. Probar en un entorno separado el cambio de precio, la retirada de stock, la caducidad, la revocación y la ausencia de datos privados antes de solicitar el despliegue.

La entrega exige `deliveryEnabled: true` y una lectura nueva. Para activar el cliente público en una compilación autorizada, configurar `PUBLIC_SWITCHBOT_TRACKING_HOSTS` solo con dominios exactos de los enlaces aprobados, separados por comas. El cliente consulta la ruta una vez por minuto y descarta respuestas vencidas o destinos inconsistentes. El control diario de la tienda mantiene su frecuencia independiente. No se publicaron cambios ni se configuró un origen remoto.

Para retirar ofertas, desactivar `deliveryEnabled` y `enabled`, retirar los permisos y la credencial del lector y ejecutar `npm run commerce:cycle -- --offline --force`. Verificar que la ruta devuelve listas vacías. Quitar los dominios públicos en la siguiente compilación. Para pausar además las lecturas privadas, consultar la [operación de la tarea de Windows](commerce-cycle-local.md#daily-selection-as-of-2026-12-16).
