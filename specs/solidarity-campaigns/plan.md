# Plan de implementación

| Fase | Entrega y salida |
| --- | --- |
| 0 · Discovery y SDD | Inventario de arquitectura, propuesta, contratos, decisiones, riesgos, pruebas y backlog canónico. |
| 1 · Prototipo UX | `/corazones` en Angular development, interacción completa con fixtures, resultados alternativos y verificación de exclusión en producción. Validación visual de Gatarsis antes de conectar operaciones financieras. |
| 2 · Backend | Entidades, migración aditiva, diario auditable, asignación, conciliación local, endpoints y pruebas transaccionales conforme a DEC-001 a DEC-005. Las campañas nacen en borrador. La revisión visual del prototipo y los dispositivos reales siguen pendientes. |
| 3 · Pagos | Frontera reutilizable, checkout de prueba, firma e inbox, aplicación idempotente, conciliación, reversión y regresiones de tienda y rifa. Implementación verificada mediante pruebas automatizadas y simulaciones. La validación directa con Mercado Pago queda diferida. |
| 4 · Frontend | Conectar Angular con el backend real en un entorno aislado. Integrar campaña pública, recuperación del estado, carga y errores, mural, compartir, acceso desde home y SEO. Cubrir checkout y retorno con simulaciones mientras el acceso al proveedor esté diferido. |
| 5 · Admin operativo | Una pantalla para la campaña inicial con progreso, aportes manuales, donaciones, moderación, conciliación y pausa, reanudación y cierre. Reutilizar permisos y auditoría del backend. |
| 6 · QA | Accesibilidad, rendimiento, responsive, in-app, concurrencia, privacidad, SEO, regresiones y ensayo de despliegue/reversión. |
| 7 · Lanzamiento | Lanzar únicamente «850 corazones, un deseo.». Configurar entorno de staging y producción, revisar migraciones, compatibilidad, monitoreo y reconciliación. Mantener borrador o activación controlada hasta autorización explícita. |

La gestión de múltiples campañas, el editor avanzado y la exportación podrán retomarse si la operación los necesita. Los contratos y el dominio multicampaña permanecen disponibles en el backend.

## Orden de entrega propuesto

Revisar compatibilidad y respaldos. En staging aplicar migraciones aditivas, desplegar backend compatible con consumidores actuales y verificar salud y regresiones. Desplegar frontend apuntando al ambiente adecuado. Validar publicación y retiro, monitoreo y revisión de pagos antes de habilitar recepción. En un incidente, deshabilitar nuevos checkouts y conservar el receptor de pagos ya iniciados. Revertir UI primero si corresponde y mantener el esquema con historia financiera. Cualquier reversión estructural requiere plan probado de conservación de datos.

## Preparación de Fase 4

El punto de partida es `src/app/solidarity-campaigns/` de `rescatadosTandil`. Angular reemplaza `campaign-preview.routes.ts` en desarrollo para registrar la página integrada y su retorno privado. El proxy Angular dirige las rutas de campañas al Nest local. `PUBLIC_API_BASE_URL` de comercio apunta a producción. El adaptador usa `HttpClient` y las vistas reutilizan `ShareService`.

1. **Entorno.** Ejecutar Nest con PostgreSQL local aislado y migraciones aplicadas, `MP_ENABLED=false` y `CAMPAIGN_MP_SANDBOX=false`. Inicializar «850 corazones, un deseo.» con el seed. Usar una base separada si se necesitan escenarios QA con aportes de prueba. La ficha, el mural y el progreso se leen del backend real.
2. **Lecturas y navegación.** Adaptar los DTO del [contrato](api-contract.md) a la vista existente. Integrar configuración, progreso, actividad, mural paginado `MAIN/EXTRA` y detalle histórico. Usar la posición devuelta para el mural y el número histórico para los enlaces. Mostrar el bruto vigente y el parcial colectivo como datos independientes. Manejar error, reintento, vacío y 404 de borrador. Para home y SEO usar la visibilidad de la campaña. Compartir la URL pública sin identificación privada. Indexar solo URLs canónicas de campañas publicadas cuando se autorice su publicación.
3. **Donación y retorno.** Tratar la admisión de la campaña y la disponibilidad del checkout como condiciones separadas. `acceptingDonations` describe la admisión y puede ser verdadero aunque el checkout esté desactivado. Con checkout desactivado, dejar la ficha en solo lectura, explicar la indisponibilidad y evitar crear intenciones. Con disponibilidad habilitada en pruebas, enviar cantidad entera y reconocimiento opcional; usar el importe del backend y mantener la clave de idempotencia al reintentar el mismo envío. Conservar el token en la sesión de la pestaña durante la navegación y enviarlo solo en el bearer de `/campaign-payments`. Ignorar parámetros del proveedor como prueba de pago. Dar feedback de consulta, pendiente, revisión, rechazo, cancelación, expiración y confirmación según el backend. Mostrar agradecimiento y refrescar el mural cuando el estado confirmado lo permita.
4. **Entrega.** Verificar lecturas y navegación contra Nest y PostgreSQL aislados. Para checkout y retorno, usar pruebas de contrato con respuestas controladas, incluida la respuesta `503 CAMPAIGN_SANDBOX_DISABLED`. Cubrir que un retorno sin confirmación conserve el muro y el bruto, que no se filtre el token y que las pruebas de tienda, adopciones y rifas pasen. Mantener los fixtures en pruebas o desarrollo y verificar su ausencia en la build pública. Registrar revisión visual y QA móvil según su estado real.

La validación directa del proveedor queda como pendiente de Fase 3 y puede retomarse por separado. La Fase 4 puede verificar la integración de la API pública local y los estados simulados de checkout. Habilitar operaciones reales requiere validación directa de la integración de campañas y autorización explícita de Gatarsis.

### Levantar la revisión local

Crear una base PostgreSQL local dedicada llamada `gatarsis_launch_test` y configurar `DATABASE_USER`, `DATABASE_PASSWORD` y `DATABASE_PORT` según esa instancia. Mantener los valores en el entorno de la terminal. Desde el backend, en PowerShell:

```powershell
$env:DATABASE_HOST = '127.0.0.1'
$env:DATABASE_NAME = 'gatarsis_launch_test'
$env:DATABASE_SSL = 'false'
$env:NODE_ENV = 'development'
$env:DOTENV_CONFIG_PATH = Join-Path (Get-Location) '.env.phase4.local'
$env:MP_ENABLED = 'false'
$env:CAMPAIGN_MP_SANDBOX = 'false'
$env:BIND_HOST = '127.0.0.1'
$env:PORT = '4310'
npm run db:migration:run
npm run db:seed:campaign -- --publish-local
node -r ts-node/register src/main.ts
```

Para revisar únicamente la ficha con esta base separada, ejecutar `npm start -- --configuration campaign-public-local --host localhost --port 4204 --prebundle=false` y abrir [la campaña pública aislada](http://localhost:4204/corazones). Para operar juntos el mural y el administrador, usar el arranque integrado de la sección siguiente. El seed registra la campaña con una meta pública de 850 corazones y la recaudación arranca en cero sobre una base nueva. Sin `--publish-local`, las altas quedan en borrador. La opción solo publica borradores locales. Si existe la configuración original de 800 corazones, el seed actualiza la meta pública y el título original sin tocar aportes, historial, precio, meta neta ni estados de pausa o cierre.

Si el Angular de desarrollo estaba iniciado antes de configurar el proxy, reiniciarlo. En el modo público aislado, comprobar que `GET http://localhost:4204/api/v1/campaigns/corazones` devuelva el mismo JSON que Nest en 4310. En el modo integrado, Angular en 4200 usa Nest en 4311. HTML en la ruta de API indica que Angular devolvió el fallback del frontend. Una respuesta 404 de Nest puede indicar que la campaña todavía está en borrador.

Para pruebas de datos enriquecidos, usar `gatarsis_phase4_test` y `npx --no-install ts-node src/database/seeds/campaign-phase4.seed.ts` con pagos desactivados. Esa base separada contiene las variantes de QA `/corazones-vacia`, `/corazones-excedentes`, `/corazones-historico`, `/corazones-pausada` y `/corazones-cerrada`. Los escenarios históricos previamente sembrados conservan sus metas y números originales.

## Revisión de Fase 5

Preparar una base PostgreSQL separada, por ejemplo `gatarsis_admin_preview_test`. Reutilizar las variables de aislamiento de Fase 4 y cambiar `DATABASE_NAME` a esa base y `PORT` a `4311`. Aplicar las migraciones y ejecutar `npm run db:seed:campaign -- --publish-local`. Mantener ambas integraciones de pagos apagadas. Para el primer usuario, usar el flujo existente `npm run admin:bootstrap` con `ADMIN_BOOTSTRAP_ENABLED=true`, un correo de desarrollo y una contraseña local de al menos 14 caracteres cargada en el entorno. El bootstrap se ejecuta una vez y el administrador se autentica con el login existente.

Levantar Nest con `node -r ts-node/register src/main.ts`. Desde Angular, ejecutar `npm start -- --host localhost --port 4200 --prebundle=false`. El modo por defecto de `npm start` usa la misma configuración que `campaign-local` y redirige el login, el API administrativo, el mural y el checkout de campañas al mismo Nest aislado. Abrir [el mural](http://localhost:4200/corazones) o [el panel local](http://localhost:4200/admin/campana). La campaña se resuelve por slug.

En la instancia de revisión ya levantada en este equipo, se creó una cuenta local `campaign-review@example.test`. Su credencial de desarrollo quedó protegida con DPAPI en el perfil de Windows. Si corresponde usar esa misma instancia, el titular de la sesión de Windows puede copiar la contraseña desde PowerShell al portapapeles, sin imprimirla:

```powershell
$secure = Get-Content -Raw (Join-Path $env:TEMP 'gatarsis-phase5-admin.dpapi') | ConvertTo-SecureString
[pscredential]::new('campaign-review@example.test', $secure).GetNetworkCredential().Password | Set-Clipboard
```

Para registrar un aporte externo, ingresar importe, medio y fecha, marcar la recepción comprobada, revisar el resumen y confirmar. Para una transferencia, usar su referencia única. Un error incierto permite reenviar el mismo formulario con la misma clave. Si se cerró la vista, revisar el listado y la referencia antes de recrear la operación. Desde Moderación, aprobar una dedicatoria autorizada y abrir el mural de la misma instancia para corroborar su visibilidad. Desde el diario, registrar únicamente ajustes externos y observaciones de liquidación con evidencia comprobada.

### Preparación para Fase 6

- Revisar operación con teclado y lector de pantalla, dispositivos físicos y permisos desde sesiones autorizadas, expiradas y anónimas.
- Ensayar duplicados, pérdida de respuesta, errores de red y concurrencia en aportes y conciliación. Revisar alertas de cola y cobertura de liquidación.
- Revisar deuda de pruebas legacy, privacidad y monitoreo con el equipo. Confirmar la validación externa de campañas antes de autorizar el lanzamiento.
