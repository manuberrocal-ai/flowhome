# FLOWHOME V4 — alternativa local, 16 de diciembre de 2026

V4 usa azul marino y turquesa en las superficies, una escena por tareas y un panel de decisión estable. El logo y los recursos de marca permanecen intactos. La escena ilustra un ambiente; las fichas mantienen sus modelos y límites documentales. No se añadió proveedor, dependencia ni seguimiento.

- V4: `node scripts/commerce-preview.mjs 4351` sirve `dist` y la proyección comercial local vigente.
- Referencia editorial: `node scripts/commerce-preview.mjs 4349 ../editorial-v3` mantiene su HTML congelado y consulta la misma proyección comercial, con caducidad.
- Fuente editorial anterior: `../editorial-v3-source`. No sobrescribir el checkout desde esta copia mientras existan cambios nuevos que conservar.
- El proceso `node scripts/commerce-cycle.mjs --watch` existente sigue separado de estas vistas. No arrancar otro sin comprobar el proceso y bloqueo actuales. No hay tarea persistente del sistema.

La interacción usa botones nativos, estados `aria-pressed`, paneles inactivos `inert`, foco visible y enlaces de respaldo sin JavaScript. Las transiciones de panel duran 200 ms y afectan opacidad y transformación; teclado y movimiento reducido eliminan esa transición. La imagen conserva 3:2 en todos los tamaños; sus puntos permanecen vinculados al encuadre. En móvil el enlace al resultado cambia con la selección y sólo desplaza si el visitante lo activa.

Referencia de inspiración consultada con el buscador local WebViSE: `corner_panel_reveal_image_cards`, revisión `82c65aee`. Se adaptó la relación imagen–panel informativo con implementación propia. Se descartaron revelado exclusivo al pasar el mouse, desaturación, letras por etapas y demoras. No se incorporó código ni activos del proveedor al sitio.

La herramienta local WebVibe, revisión `217b4549`, comprobó selección de tareas, entrada a Alexa, comparación y limpieza de filtros en 1366 y 390 px. Contrato y recibos están en la carpeta `work` de la entrega. `python scripts/qa/v4-local.py OUTPUT_DIRECTORY WORK_DIRECTORY` complementa ese recorrido con captura, interacción táctil en 320/360, teclado, movimiento reducido, contraste de cabeceras, búsqueda, ausencia de resultados y recuperación. Bloquea todo destino ajeno a las vistas locales; no hace clics comerciales. El video bruto queda en `work`.

Pruebas de proyecto: lint, typecheck, npm test, build, SEO y diff-check. `scripts/qa/alexa-commercial-local.py` verifica rutas y destinos de afiliación desde los archivos, sin acceder al comercio. La prueba de commerce-cycle incluye vista congelada con API vigente y retirada por caducidad.

Entrega final y recibos: `FLOWHOME-v4-entrega-local.md`. Es una revisión local; no acredita ventas, aumento de conversión, disponibilidad comercial ni rendimiento en teléfonos físicos.
