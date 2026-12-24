# Despliegue y activación de «850 corazones, un deseo.»

Preparación para Render (Nest/PostgreSQL) y Vercel. El 19/12 UTC se identificó Vercel en la respuesta de gatarsis.com.ar. El gh-pages de origin no coincide y se excluye del despliegue. Las operaciones de esta guía se ejecutan únicamente después de autorización del despliegue. La campaña tiene una meta pública de ARS 850.000, un valor de ARS 1.000 por corazón y un objetivo interno independiente de ARS 800.000 netos.

## Controles de activación

| Control | Estado inicial | Efecto |
| --- | --- | --- |
| Build `npm run prod` | Habitual | Mantiene el sitio y el administrador existentes, sin las rutas de campañas. |
| Build `npm run prod:campaign` | Optativa | Incluye `/corazones`, `/corazones/retorno` y `/admin/campana`. La ruta administrativa exige el login y el rol `ADMIN` existentes. Los escenarios de desarrollo quedan excluidos. |
| `CAMPAIGN_PUBLIC_ENABLED` | `false` | Con `true`, la API expone la ficha y el mural de campañas publicadas. El borrador sigue devolviendo 404. |
| `CAMPAIGN_MP_SHARED` | `false` | En live, activar para reutilizar las credenciales actuales de MP (DEC-008). |
| `CAMPAIGN_MP_LIVE` | `false` | Con `true`, y con validación directa o la excepción DEC-010, habilita el receptor y el conciliador de campañas. |
| `CAMPAIGN_MP_ACCEPT_PAYMENTS` | `false` | Con `true`, habilita nuevas intenciones y preferencias si el modo productivo está validado, la ficha está habilitada y la campaña admite aportes. |
| `CAMPAIGN_MP_ACCEPT_UNTESTED_SHARED` | `false` | DEC-010 permite diferir la prueba directa exclusivamente con MP compartido. Registrar la primera conciliación. |
| `CAMPAIGN_MP_VALIDATED` | `false` | Cambiar a `true` exclusivamente después de ejecutar las pruebas directas y registrar su evidencia. El servidor rechaza una configuración real incompleta o ambigua. |

El frontend obtiene `checkoutAvailable` del backend. Pausar la campaña o apagar `CAMPAIGN_MP_ACCEPT_PAYMENTS` frena las nuevas donaciones y deja operativos el retorno por bearer, el webhook y la conciliación de pagos previos. El directorio de retorno y el administrador llevan HTML inicial `noindex`. La ficha pública carga metadatos de cliente después de verificar que la campaña esté publicada. El sitemap se conserva hasta aprobar su inclusión y revisar la indexación del sitio estático.

## 1. Preparar Render y PostgreSQL

1. Confirmar el repositorio, rama, revisión, servicio Render y base de datos de destino. Integrar primero los cambios remotos que falten. Verificar acceso administrativo y generar un respaldo con `pg_dump --format=custom --file=gatarsis-before-campaign.dump` usando las variables `PGHOST`, `PGDATABASE`, `PGUSER` y el mecanismo autorizado de credenciales. Ensayar la restauración en una base separada.
2. En Render configurar `NODE_ENV=production`, `DATABASE_HOST`, `DATABASE_PORT`, `DATABASE_NAME`, `DATABASE_USER`, `DATABASE_PASSWORD`, TLS según el servicio PostgreSQL y `ADMIN_JWT_ACCESS_SECRET`. Mantener `FRONTEND_URL=https://gatarsis.com.ar` y `CORS_ORIGINS=https://gatarsis.com.ar` junto a otros orígenes ya aprobados. Conservar la configuración de tienda, rifas y demás servicios existentes. Iniciar con `CAMPAIGN_PUBLIC_ENABLED=false`, `CAMPAIGN_MP_SANDBOX=false`, `CAMPAIGN_MP_LIVE=false`, `CAMPAIGN_MP_VALIDATED=false` y `CAMPAIGN_MP_ACCEPT_PAYMENTS=false`.
3. Render ya ejecuta npm ci --include=dev && npm run build && npm run db:migration:run. El hook postdb:migration:run llama al seed compilado --deploy solo en producción con CAMPAIGN_MP_SHARED=true. No ejecutar otro migrador en paralelo. Si se retira db:migration:run del build, configurar npm run release:campaign como pre-deploy.
4. Solo si no se ejecutó el hook, en una consola con el mismo artefacto y las variables productivas, ejecutar `node dist/database/seeds/campaign-launch.seed.js --production-draft`. Se crea un borrador si falta la campaña. El seed reconoce la configuración anterior de 800 corazones cuando conserva el valor de ARS 1.000 y actualiza la meta pública y el título original. Conserva aportes, historial, estados y meta neta; rechaza otros términos incompatibles. Repetir el comando y comprobar que sigue existiendo una sola fila `corazones`.
5. Comprobar HTTP 200 en `GET https://gatarsisback.onrender.com/api/v1/health`, 401 en `GET /api/v1/admin/campaigns/by-slug/corazones` sin sesión y 404 en `GET /api/v1/campaigns/corazones` mientras la ficha pública siga apagada.

## 2. Publicar el artefacto frontend y abrir la ficha

1. Ejecutar `npm ci && npm run prod:campaign`. Verificar `dist/rescatadosTandil/browser/index.html`, `CNAME`, `404.html`, `corazones/index.html`, `corazones/retorno/index.html`, `admin/campana/index.html` y `admin/login/index.html`. El build usa las URL productivas del proyecto. Para apuntar a otro API, ajustar las constantes centrales del frontend antes de compilar. [Configuraciones combinadas de Angular](https://angular.dev/reference/configs/workspace-config)
2. Producción usa Vercel con FranciscoLarrosa96/gatarsis, rama main. El archivo vercel.json selecciona npm run prod:campaign y el directorio dist/rescatadosTandil/browser. Comprobar la revisión y el dominio tras publicar. El rollback del sitio previo a campaña es 528f6d1, solo si no se necesitan retornos de pagos iniciados.
3. Abrir `https://gatarsis.com.ar/admin/campana/` e ingresar con un administrador existente. Confirmar que muestra la campaña y el estado operativo. Si la campaña está en borrador y su publicación está autorizada, obtener el ID mediante `GET /api/v1/admin/campaigns/by-slug/corazones` y ejecutar `POST /api/v1/admin/campaigns/{id}/publish` con el bearer de la sesión administrativa, desde un cliente privado. Usar el bearer solo en el header `Authorization`. También se puede usar Publicar campaña en el panel y confirmar la acción con la sesión ADMIN.
4. En Render cambiar `CAMPAIGN_PUBLIC_ENABLED=true` y mantener apagado el checkout. Verificar la ficha, la meta de 850, el enlace desde home, el HTML de las rutas directas al recargar, el mural, el administrador con y sin sesión y la respuesta 503 del inicio de donación. Los scripts de build generan el fallback de GitHub Pages y páginas estáticas de entrada para reducir las respuestas 404 en rutas directas.

Ejemplo para el paso 3 desde PowerShell. `GATARSIS_ADMIN_BEARER` debe contener una sesión administrativa vigente cargada en memoria y quitarse al terminar.

```powershell
$api = 'https://gatarsisback.onrender.com/api/v1'
$headers = @{ Authorization = "Bearer $env:GATARSIS_ADMIN_BEARER" }
$campaign = Invoke-RestMethod "$api/admin/campaigns/by-slug/corazones" -Headers $headers
if ($campaign.heartGoal -ne 850 -or $campaign.unitAmountInCents -ne 100000) {
  throw 'La campaña no tiene la meta pública y el valor unitario aprobados'
}
if ($campaign.status -eq 'DRAFT') {
  Invoke-RestMethod "$api/admin/campaigns/$($campaign.id)/publish" -Method Post -Headers $headers
} elseif ($campaign.status -ne 'ACTIVE') {
  throw 'Revisar el estado operativo antes de activar la ficha'
}
Remove-Item Env:GATARSIS_ADMIN_BEARER
```

## 3. Validar Mercado Pago y habilitar cobros posteriormente

1. Para esta entrega DEC-010 difiere el sandbox. Mantener CAMPAIGN_MP_VALIDATED=false y usar CAMPAIGN_MP_ACCEPT_UNTESTED_SHARED=true únicamente al preparar live compartido. Para retirar la excepción ejecutar el [recorrido de sandbox](testing.md#recorrido-y-evidencia-de-cierre), con su vendedor y comprador de prueba, credenciales dedicadas, la cuenta real de prueba verificada, la aplicación aislada, el webhook firmado, retorno, deduplicación, recuperación sin webhook y conciliación. Registrar devoluciones/contracargos según disponibilidad y evidencia de comisión y liquidación. Esta validación directa está pendiente. [Cuentas de prueba de Checkout Pro](https://www.mercadopago.com.ar/developers/es/docs/checkout-pro-preferences/test-accounts)
2. Con la decisión de lanzamiento registrada, usar la aplicación de tienda y rifas. Mantener intactos MP_ENABLED=true, MP_ACCESS_TOKEN, MP_WEBHOOK_SECRET y la URL global. Dejar vacíos CAMPAIGN_MP_LIVE_ACCESS_TOKEN y CAMPAIGN_MP_LIVE_WEBHOOK_SECRET. Configurar CAMPAIGN_MP_SHARED=true, omitir CAMPAIGN_MP_LIVE_SELLER_ID para resolverlo por /users/me (DEC-011), CAMPAIGN_MP_LIVE_WEBHOOK_URL=https://gatarsisback.onrender.com/api/v1/webhooks/mercado-pago/campaigns y CAMPAIGN_MP_LIVE_RETURN_URL=https://gatarsis.com.ar/corazones/retorno. La preferencia lleva su propia notification_url. Verificar recepción firmada y conciliación sin redirigir notificaciones globales de la aplicación.
3. Con DEC-010 o validación documentada, activar primero `CAMPAIGN_MP_LIVE=true`, con `CAMPAIGN_MP_ACCEPT_PAYMENTS=false`. Confirmar salud, conectividad, cuenta correcta, registro de eventos y ausencia de filtración de secretos. Al abrir la recaudación autorizada, cambiar `CAMPAIGN_MP_ACCEPT_PAYMENTS=true`. Verificar la disponibilidad desde la API, consultar el inbox y controlar la primera conciliación según el procedimiento aprobado por Gatarsis.

## Registro de entrega y reversión DEC-008

Antes de publicar, registrar fecha UTC, operador, SHA del backend y frontend salientes y entrantes, ID del deploy de Render, artefacto de Pages, respaldo verificado, estado de campaña y valores de los interruptores sin secretos. Los HEAD locales iniciales 0d15bb7 (back) y eb80993 (front) tenían cambios pendientes y no identifican lo desplegado. Conservar ambos artefactos previos. Registrar hora, síntoma, ID interno de evento y resultado al revertir. No registrar tokens, firmas ni datos personales.

Control de la primera compra autorizada: cotejar vendedor, referencia gatarsis-campaign-v1, importe, estado aprobado, un crédito y cantidad de corazones. Confirmar retorno y comprobar una operación de tienda y otra de rifa sin cruces. Consultar en modo lectura:

```sql
SELECT status, count(*), max(received_at)
FROM webhook_events WHERE provider='mercado_pago_campaign_live' GROUP BY status;
SELECT state, count(*) FROM campaign_checkouts GROUP BY state;
```

## Reversión operativa

Si todavía no hubo preferencias, desactivar primero la entrada, después LIVE, SHARED, ACCEPT_UNTESTED_SHARED, VALIDATED y PUBLIC, y restaurar las revisiones verificadas si hace falta. Si hubo preferencias, mantener SHARED y LIVE y seguir los pasos siguientes. Nunca rotar los secretos de comercio para pausar campañas. No restaurar un backend sin soporte para campañas con pagos en curso.

1. Ante un incidente, apagar `CAMPAIGN_MP_ACCEPT_PAYMENTS` o pausar en administración. Conservar `CAMPAIGN_MP_LIVE`, credenciales y endpoint para recibir y conciliar los pagos ya iniciados. Revisar trabajos con reintentos agotados, estados en revisión y liquidaciones pendientes.
2. Para retirar la ficha, configurar `CAMPAIGN_PUBLIC_ENABLED=false`. Mantener disponible la ruta de retorno privada y el backend que consume el inbox. Elegir el artefacto y revisión anterior según su compatibilidad con los eventos pendientes.
3. Mantener migraciones aditivas en incidentes. La segunda migración impide una reversión destructiva si hay checkouts, observaciones o filas de inbox de campañas en testing o producción. La primera protege el historial financiero. La restauración de datos requiere conciliar todas las operaciones posteriores al respaldo antes de reabrir.

## Publicación de dedicatorias online

1. Publicar primero el backend en Render y después el frontend en Vercel. El contrato conserva `publishName` y `publishMessage`, sin migración ni cambios de entorno. Desde el despliegue del backend, las dedicatorias de nuevas intenciones que traigan `publishMessage: true` serán visibles cuando se acredite el aporte. Las intenciones ya registradas conservan su estado.
2. Verificar que la campaña siga activa y que el formulario muestre el campo de nombre, el anonimato desmarcado y el aviso de publicación. La publicación al acreditar y la ocultación posterior se verificaron con PostgreSQL aislado y evidencia de pago simulada.
3. Para revertir el cambio, reponer primero la versión anterior del frontend y después la del backend. Los aportes conservan su estado de moderación. Para quitar una dedicatoria que ya se publicó, usar **Ocultar dedicatoria** en el panel y conservar su auditoría.
