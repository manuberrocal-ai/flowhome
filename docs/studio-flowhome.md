# Configurador de FLOWHOME

## Planes por tarea · V21 local

Una misma entrada admite cámara, cerradura y timbre. Al guardar una segunda tarea, el configurador conserva la primera con su límite, equipo y cantidades. Para modificarla, abrir su tarjeta con «Edit plan». «Undo save», «Undo update» y «Undo removal» solo actúan sobre esa tarea y se inhiben cuando el registro que se quiere recuperar cambió.

La grabación local con Tapo C120 agrega un requisito de microSD. Mientras el comprador no indique que ya tiene una compatible, el presupuesto incluye un gasto pendiente. La tarjeta de memoria no tiene precio, referencia de venta ni cantidad transferible. El enlace público omite tanto el límite como la declaración de propiedad.

La lista ofrece revisar juntas las cantidades de las tareas de una habitación si cada modelo tiene destino Amazon directo, supera los controles y ya está en la lista separada. Si hay artículos repetidos, destinos mixtos o falta una verificación se revisan por separado. Confirmar siempre las cantidades en esa lista antes de abrir el carrito.

Se conserva la clave por perfil y el primer registro válido por habitación de la versión previa. El primer guardado escribe registros normalizados con `planVersion: 2`. Las rutas de edición identifican ambiente y tarea, por ejemplo `/#room-plan-entry-camera`. Un enlace antiguo identifica una habitación solo si queda una tarea. Al volver a V20, los planes adicionales no son visibles y un nuevo guardado desde V20 puede descartarlos. Para conservarlos, mantener este lector y escritor al revertir el resto de la interfaz.

La portada incluye un simulador para evaluar un conjunto de dispositivos. El cliente puede probar una escena, abrir los requisitos del modelo y guardar los productos. El sitio conserva el idioma inglés para los compradores de EE. UU.

## Entrada y grabación · V10 local

En la [guía de cámaras](http://127.0.0.1:4362/plans/front-door/) se elige alimentación. Al tocar una opción se abre la misma cámara en la entrada. El control de dirección ilustra el encuadre. Los botones de grabación cambian los requisitos del equipo. El comprador puede revisar la oferta de una cámara o guardar el plan con sus accesorios. La ficha de la portada, el botón comercial y el plan guardado deben identificar el mismo modelo.

- Para la [Blink Outdoor 4](https://support.blinkforhome.com/en_US/1801814), revisar los [requisitos de almacenamiento](https://support.blinkforhome.com/en_US/sync-module-2-local-storage-operation). El módulo Core no ofrece grabación local. Verificar el módulo y el medio antes de trasladar un precio del equipo a un presupuesto.
- Para la [Tapo C120](https://www.tp-link.com/us/home-networking/cloud-camera/tapo-c120/), el [manual de EE. UU.](https://static.tp-link.com/upload/manual/2024/202410/20241030/7106511094_Tapo%20C120%28US%291.0_QIG_V1.pdf) indica que el adaptador debe quedar adentro.
- El acceso rápido se oculta al agregar accesorios, si el sistema carece de respaldo para el modelo o si una cotización vigente supera el límite. Comprobar los dos sistemas de grabación en las cuatro opciones de hogar. El enlace de la cámara se mide como `affiliate_click` en `home_camera_kit` con consentimiento. Una salida de la web no acredita una compra.
- La transición del cuestionario usa `flowhome:camera-limit:v1` en la sesión de la pestaña. Solo admite USD 50 o 150 para el mismo enlace y perfil durante un minuto, con un único uso. El enlace compartido no incluye el límite. Si el almacenamiento está bloqueado el comprador puede ingresarlo otra vez.
- La cabecera suma dispositivos individuales y planes únicos del perfil en uso. Al cambiar de versión se conserva el esquema de los planes. Los planes anteriores de cámara mantienen Blink hasta una elección explícita. Para retirar la funcionalidad, recuperar la compilación anterior a esta entrega y comprobar los planes sin borrar el almacenamiento del comprador. Una versión previa que no reconoce Tapo puede volver a mostrar Blink. Verificarlo antes de habilitar la compra tras una reversión.

## Recorridos

- [Configurar persianas](http://127.0.0.1:4354/#studio-blinds). Arrastrar sobre la foto cambia la inclinación de las lamas. Probar las opciones de cercanía, control remoto y hub existente. Las persianas verticales, de cordón sin varilla y enrollables excluyen tanto el motor como el hub de la recomendación. El estado de duda conserva una advertencia y el enlace a la ficha.
- [Ver Blind Tilt](http://127.0.0.1:4354/#studio-motor) y [ver Hub 2](http://127.0.0.1:4354/#studio-hub). Girar el modelo o usar las flechas sobre el control. Separar las piezas, volver a unirlas y seguir el enlace a la instalación. Son ilustraciones creadas para la web. Las dimensiones y lecturas no son datos técnicos de la unidad.
- [Iluminación](http://127.0.0.1:4354/#studio-lighting). Un enchufe se propone para encendido simple. La regulación de intensidad y de color selecciona la bombilla. El simulador de lámparas y la ficha del living comparten esa elección.
- [Cine](http://127.0.0.1:4354/#studio-movie). La escena ilustra un resultado posible con luz tenue y lamas cerradas. Cada dispositivo exige revisar su propia configuración. No se certifica una rutina conjunta ni se envían comandos a la vivienda.
- [Limpieza](http://127.0.0.1:4354/#studio-cleaning) y [cámara](http://127.0.0.1:4354/#studio-camera). El trazo y la zona de visión sirven para visualizar la colocación. No representan mediciones de alcance o de rendimiento.

## Datos y venta

La lista usa el almacén del sitio. El botón de guardado añade únicamente los dispositivos que faltan. Los cambios del simulador no eliminan modelos guardados, que pueden quitarse en la lista. El botón de reinicio borra las preferencias de la vista. En el navegador solo se guardan opciones validadas por `readSetup` bajo la clave `flowhome:studio:v1` con el espacio de usuario actual. Los datos del vendedor y las credenciales quedan fuera de esa clave.

El presupuesto utiliza `offerFor` y las reglas de [comercio](commerce-cycle-local.md). La vista previa privada de la tienda queda fuera del cálculo. Se comprueban modelo, marca, identificador y vigencia. Un presupuesto completo usa un paquete por modelo y excluye impuestos y envío. Un precio faltante da lugar a un subtotal parcial o a la omisión del importe. El cálculo de la lista es independiente de las cantidades elegidas para la transferencia a Amazon.

Las ofertas comerciales y su retirada siguen el [procedimiento de SwitchBot](switchbot-v7.md). Si faltan permisos o datos, siguen funcionando las fichas y comparaciones. Los botones de comercios se generan con el componente existente. El guardado aprovecha el evento de lista después de verificar el alta efectiva. El simulador no activa servicios de medición ni envía las preferencias del hogar.

## Del ambiente a la tienda

La foto ilustra el ambiente. La ficha de la portada, el producto del configurador y el guardado usan el primer modelo del plan. Al cambiar de opción se actualizan también la miniatura y la guía. Las opciones exclusivas de SwitchBot llevan al configurador o al plan revisado y carecen de botón para guardar un modelo de Amazon distinto.

Cuando queda un solo modelo y se verificaron los requisitos, el configurador puede reutilizar el enlace de Amazon validado en la compilación. El botón identifica su posición como `home_room_quick`. El sistema elegido debe tener respaldo documental si se especifica uno. Un presupuesto inválido, otra tienda activa o un producto sin stock impiden el atajo. Con un precio desconocido se pide comprobarlo en la tienda. Cámaras, ventanas y planes con accesorios conservan sus recorridos propios.

Para la siguiente publicación del rediseño, mantener `flowhomedev-20` en la misma entrega. Verificar el informe de `postbuild`, el cuestionario, la lista y los enlaces de la página generada antes de publicar. Tras el despliegue autorizado, comprobar también el HTML servido en el dominio y los botones dinámicos sin generar clics de afiliado. Un enlace correcto permite comprobar el destino. La atribución se comprueba en los informes del programa.

## Garaje · MSG100

La ficha estadounidense del controlador Meross ofrece una guía independiente de la foto de ambientes. Desde la opción de garaje en el cuestionario de seguridad, el visitante puede abrir la ficha y consultar el modelo exacto del motor con Meross. Tras elegir «Needs accessory» o «No match or unsure», la ficha da prioridad a resolver la duda y oculta las salidas comerciales de ese modelo. Se puede corregir la elección o borrarla. No se envían las respuestas ni se incorporan al enlace.

En la ilustración se puede tocar cada punto o usar el teclado para abrir la explicación del motor, la red o el sensor. Si se desactiva JavaScript, los tres apartados siguen disponibles con sus fuentes. No es un diagrama de conexión. La variante HomeKit se comprueba en la caja. La información se contrastó el 28 de diciembre de 2026 con [el verificador del motor](https://www.meross.com/en-gc/compatibility-check/garage-door-opener), [los requisitos del kit](https://shop.meross.com/products/smart-wifi-garage-door-opener), [la elegibilidad del accesorio](https://www.meross.com/en-gc/support/FAQ/79.html) y [la identificación de HomeKit](https://www.meross.com/en-gc/support/FAQ/205.html).

## Fuentes de compatibilidad

Se revisaron la [guía de dimensiones de la varilla](https://support.switch-bot.com/hc/en-us/articles/11696634725783-What-types-of-blinds-does-Blind-Tilt-support), las [exclusiones del fabricante](https://support.switch-bot.com/hc/en-us/articles/11642036286359-Does-Blind-Tilt-support-vertical-blinds) y los [métodos de control de Blind Tilt](https://us.switch-bot.com/products/switchbot-blind-tilt). El resto de las condiciones se apoya en las fichas documentadas del catálogo.

## Comprobación y recuperación

Ejecutar `node --test test/setup-studio.test.mjs test/room-motion.test.mjs` y los controles generales de AGENTS.md. En la vista previa comprobar el arrastre interrumpido, el siguiente toque, la navegación por teclado, el movimiento reducido, los datos vencidos y la selección tras recargar. Las pruebas sintéticas de ofertas deben interceptar la respuesta solo en un navegador de prueba.

Para retirar el simulador se puede revertir su integración en la portada, el menú, las fichas y la lista. Los controles históricos de la habitación, la lista original y el lector comercial funcionan de forma independiente. No requiere migración de datos ni un nuevo servicio.
