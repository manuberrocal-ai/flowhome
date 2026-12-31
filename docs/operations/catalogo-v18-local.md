# FLOWHOME V18 · catálogo en vista previa

La V18 usa el mismo catálogo editorial de 28 fichas. Los seis accesos por necesidad son filtros opcionales. Los modelos sin una equivalencia editorial se pueden guardar y consultar en su ficha. El selector de comparación opera sobre las alternativas de src/lib/card-compare.ts y conserva la búsqueda. En el porche se excluyen las cámaras exclusivas para interiores.

## Inicio y alcance

1. Usar la compilación local en la carpeta preview, con Analytics e inicio de sesión deshabilitados. Ejecutar Abrir-V18.ps1 desde la entrega para comprobar el entorno y servir en http://127.0.0.1:4388/products/. La V17 usa otro puerto.
2. La variable de servidor FLOWHOME_REVIEWED_PROJECT indica el directorio local del proyecto que ya recibe el monitor diario. El lanzador la define para el servidor. Nunca usar un prefijo PUBLIC_ ni guardar aquí credenciales o informes de comisiones.
3. Desde la carpeta web, el proceso Node ejecuta `node scripts/commerce-preview.mjs 4388 ../preview`. El modo revisado lee el monitor por solicitud a /__local/catalog. El navegador consulta los datos como máximo una vez por minuto mientras la página está abierta y retira ofertas vencidas con un control local por segundo. La tarea de Windows debe actualizar el monitor para renovar el acceso. Este servidor no ejecuta la tarea ni llama a las tiendas. La ruta de vista previa no debe exponerse a Internet.
4. Para volver a la versión anterior, usar la V17 en el puerto 4387. Si se desea apagar la vista previa, verificar el proceso registrado en preview.pid, su línea de comando y el puerto antes de detener únicamente ese servidor. La vista pública no depende de estos procesos.

## Reglas de publicación de datos

El modo revisado exige monitor válido, identidad del modelo, vínculo de la cuenta, relación CJ activa y permiso vigente para enlazar. Una tienda con enlace habilitado puede recibir un botón de consulta sin importe ni promesa de stock. Si el monitor caduca, las condiciones dejan de cumplirse o la lectura falla, no se conserva la última oferta.

Para presentar precio o disponibilidad se requiere además autorización documentada para el sitio y las variantes en data/us-public-rights.json, una fuente CJ completa, SKU y pack aprobados, vigencia y moneda correctas. Los precios privados de investigación no sirven como alternativa. Con una baja de stock confirmada se suprime el enlace de esa tienda. Solo se indica públicamente la falta de stock cuando está autorizada. El estado de una tienda no decide la disponibilidad en otra.

## Comprobación

- Desde web, ejecutar `node --test test/reviewed-catalog.test.mjs` y el control normal de compilación y navegador.
- Con la vista local activa, ejecutar `node ../comercio-qa.mjs` desde web. Simula las respuestas de CJ en una ventana aislada y bloquea las solicitudes externas. El comprobante qa/comercio-qa.json contiene estados de prueba, sin precios reales.
- Desde la carpeta superior a web, ejecutar `node integrada.mjs` para verificar la navegación en cuatro tamaños. Este recorrido espera vigentes los enlaces sin precios del monitor de la entrega. Si el estado comercial cambia, verificarlo primero.

El paso a producción requiere revisar permisos y comprobar la fuente y la vigencia del servicio público por separado. Los controles locales no prueban atribución de ventas.
