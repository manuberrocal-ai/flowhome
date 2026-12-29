# Acceso local de FLOWHOME a CJ

Para consultar el programa de SwitchBot, empezar con `npm run commerce:cj-status` desde el repositorio. Si la API funciona, se puede trabajar con el catálogo privado sin iniciar una sesión web. Para una gestión que necesite la interfaz, usar el [panel de CJ](https://members.cj.com/member/app/publisher/home) en el navegador integrado de Codex y aprovechar la sesión o el autocompletado existente. No cerrar una sesión para comprobar una tarea diaria.

## Operación

- El ejecutable está en `%LOCALAPPDATA%\FlowHome\CJ\FlowHomeCJ.exe`. Su código fuente es [FlowHomeCJ.cs](../scripts/windows/FlowHomeCJ.cs). Usa el Administrador de credenciales de Windows con el nombre fijo `FlowHome.CJ.Api.v1`, de tipo genérico y persistente para el mismo usuario en este equipo. La contraseña de la web y el token de la API son credenciales distintas.
- `--status` comprueba la presencia de la entrada y devuelve un booleano. `--self-test` crea y elimina su propia entrada aleatoria. `--save-api` permite registrar una credencial nueva en un campo protegido solo si todavía no hay una en ese destino. El ejecutable no ofrece una opción para mostrar valores guardados.
- El cliente consulta la cuenta, los productos y, si está habilitado, los enlaces de SwitchBot. Comprueba el estado de SwitchBot en [Advertiser Lookup](https://docs.cj.com/docs/advertiserlookup-api) y obtiene productos del anunciante afiliado con la [consulta de productos](https://docs.cj.com/docs/productfeed-api-search). El token puede tener más permisos en el servicio. Estas operaciones usan los destinos fijos de CJ, sin seguir redirecciones ni inyectar la clave en la web, los comandos, las variables de entorno o los informes. Los procesos del mismo usuario de Windows se consideran parte del entorno de confianza.
- El lector de Windows valida el identificador de empresa, el de la propiedad y la huella del ejecutable con `reports/commerce/cj-windows.local.json`. Este archivo ignorado por Git no contiene la credencial. La identidad local de la propiedad se obtiene de `reports/commerce/switchbot-cj.local.json`.
- El ciclo diario ya existente consulta esta integración cuando llega el momento de refrescar las fuentes. El informe privado `reports/commerce/v8.html` muestra la última lectura con su fecha. El estado de la cuenta se registra en `cjAccount`. El lector de ofertas para publicación tiene controles separados. Una afiliación activa no habilita la publicación automática de precios.
- El primer bloque de productos de la API real debe empezar en la posición cero. Se verifican cantidad total, paginación, anunciante, moneda, identificadores duplicados y fecha de actualización. Las observaciones con 24 horas o más no cuentan como actuales. Un error o un corte incompleto no equivale a falta de stock.
- El acceso depende del perfil local de Windows, de que la tarea pueda ejecutarse y de que CJ mantenga válida la credencial. Si la API responde 401 o 403, comprobar los permisos en el portal antes de cambiar la sesión web. Para suspender este cliente local, cambiar únicamente `enabled` a `false` en su archivo de vinculación. Para revocar la autorización en CJ, identificar el token exacto en la [página oficial](https://developers.cj.com/account/personal-access-tokens). No revocar ni reemplazar credenciales sin autorización.

## Enlaces de producto de SwitchBot en la V8

La opción `productLinks: true` del archivo privado `cj-windows.local.json` habilita una tercera lectura. Tras confirmar la afiliación, el cliente consulta [Link Search](https://docs.cj.com/docs/linksearch-api) en `link-search.api.cj.com` para la propiedad de FLOWHOME y el anunciante SwitchBot. La consulta de enlaces se ejecuta aunque el catálogo de productos esté desactualizado. Se exige una respuesta completa, el anuncio general 15037301, la relación vigente y permiso explícito para [cambiar el destino](https://junction.cj.com/article/digging-cj-deep-linking-tool). El lector descarta cupones y creatividades con fechas de campaña.

La V8 conserva el dominio y la ruta devueltos por CJ con el identificador de la propiedad, el del anuncio y su revisión. Agrega una única URL codificada con la variante de la tienda. La vista local vuelve a verificar la vinculación, el plazo y la identidad de la variante en cada consulta. Si falla la autorización se oculta ese canal de compra. La comprobación evita generar clics de prueba. Una comisión solo queda demostrada por una conversión atribuida en CJ.

Antes de la actualización se guardaron el ejecutable y el manifiesto anteriores en `%LOCALAPPDATA%\FlowHome\CJ\before-product-links`. Para deshacer el cambio, restaurar ambos juntos en sus ubicaciones originales con la tarea inactiva. El token permanece en el Administrador de credenciales.

## Reconstrucción local

Si cambia el código fuente, compilar con el compilador de .NET Framework instalado en Windows. Conservar el binario anterior hasta verificar el reemplazo.

```powershell
$fx = Join-Path $env:WINDIR 'Microsoft.NET/Framework64/v4.0.30319'
$dir = Join-Path $env:LOCALAPPDATA 'FlowHome/CJ'
$next = Join-Path $dir 'FlowHomeCJ.next.exe'
& "$fx/csc.exe" /nologo /optimize+ /target:winexe /platform:x64 /codepage:65001 /out:"$next" /reference:"$fx/WPF/PresentationCore.dll" /reference:"$fx/WPF/PresentationFramework.dll" /reference:"$fx/WPF/WindowsBase.dll" /reference:System.Xaml.dll /reference:System.Net.Http.dll /reference:System.Xml.Linq.dll /reference:System.Web.Extensions.dll ".\scripts\windows\FlowHomeCJ.cs"
if ($LASTEXITCODE -ne 0) { throw 'Error de compilación' }
& $next --self-test | Out-String
Get-FileHash -LiteralPath $next -Algorithm SHA256
```

La huella en minúsculas debe corresponder al binario revisado y colocado en la ruta original. El programa rechaza un binario que no coincide. El token permanece en Windows al actualizar el ejecutable.
