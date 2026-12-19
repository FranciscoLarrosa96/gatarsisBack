# Pruebas y evidencia esperada

| Nivel | Escenarios obligatorios |
| --- | --- |
| Unitario backend | Cotización exacta, expiración local, reconocimiento público, avance de mural, meta neta y conciliación incompleta. |
| Integración aislada en PostgreSQL | Migración y reversión sobre base local de prueba, permisos, ciclo de campaña, borrador invisible, pausas/cierre, reintentos y conflictos idempotentes, acreditación tardía, segundo cobro y moneda/importe inesperados en revisión, remanentes, parcial colectivo, aportes por centavo, reversos y restituciones exactas, auditoría, historial y estados de conciliación. |
| Concurrencia | Créditos y repeticiones simultáneos, numeración única, cruces de meta, reversos duplicados, rollback sin cambios parciales y coherencia entre conteo vigente y secciones. |
| Regresión obligatoria DEC-004 | Alcanzar 850, registrar pérdida de ARS 3.000, verificar 847 activos, registrar ARS 3.000 nuevos con números 851–853, verificar 850 activos y cero adicionales. Mantener URLs de 848–850 como retiradas. |
| Contrato de aporte online · AC-02 y AC-16 | Admitir `quantity: 3` y guardar 300.000 centavos de ARS. Rechazar cantidad fraccionaria, cero, negativa o campos de importe enviados por el cliente. Para esa intención, registrar cobros verificados de 299.999, 300.001 o 400.000 centavos en revisión, con su importe observado y sin efecto sobre el saldo, la recaudación pública, los corazones ni los remanentes. Verificar la coincidencia exacta y mantener la regresión de aportes externos y devoluciones parciales de AC-14. |
| Integración sandbox Fase 3 | Inbox, versiones y evidencia contradictoria, firma, expiración con pago válido tardío, devolución parcial, contracargo, restitución y deduplicación entre API y reportes. Mantener regresiones de tienda y rifa. |
| Frontend / QA | Integrar API en fase posterior. Mantener pendencias de revisión visual y dispositivos reales, Safari iOS, Chrome Android, navegadores integrados, lector de pantalla, accesibilidad y movimiento reducido. |

Backend `npm test -- --runInBand`, `npm run test:e2e` con PostgreSQL aislado y credenciales de prueba, `npm run build`. Registrar resultados en [estado](implementation-status.md).

## Evidencia de Fase 4

| Verificación | Entorno y evidencia |
| --- | --- |
| API pública y escenarios | Navegador → proxy Angular → Nest → PostgreSQL `gatarsis_phase4_test`. Se verificaron campaña vacía, parcial de 369 corazones y ARS 800 de remanente colectivo, excedente de dos corazones, campaña pausada y cerrada, y 800 vigentes con números 801–803 y el 798 retirado. El fallo HTTP en progreso mostró error y permitió reintentar sin mostrar cifras de prueba. |
| Bloqueo financiero | En el navegador, la vista de solo lectura y la selección de lugares disponibles generaron cero POST. En Nest, una solicitud de checkout válida devolvió `503 CAMPAIGN_SANDBOX_DISABLED`. |
| Frontend | `npm test -- --watch=false`, 286 de 286 pruebas en 38 suites. Las cuatro nuevas cubren bloqueo, cantidad y precio dinámico, clave de reintento, respuesta de cotización inválida, bearer y retorno manipulado. |
| Backend | `npm test -- --runInBand`, 53 de 53. `npm run test:e2e -- --runTestsByPath test/solidarity-campaigns.e2e-spec.ts test/campaign-sandbox-payments.e2e-spec.ts`, 19 de 19. Verificación de tipos en ambos repositorios. |
| Regresión de pagos legacy | Las suites `payments-webhook-reconciliation.e2e-spec.ts` y `raffle-payments.e2e-spec.ts` dieron 46 de 51. Las cinco fallas son las mismas de la [línea base](#línea-base-de-webhooks-de-tienda-y-rifa). |
| Compilación y aislamiento | Las builds Angular de desarrollo y producción completaron. Se comprobó que los artefactos de producción excluyen las rutas de revisión, el cliente de checkout de campañas, sus fixtures y las entradas de indexación. Persisten avisos de presupuesto CSS en pantallas existentes y de dependencia CommonJS de Flatpickr. El lint de backend quedó sin ejecutar sobre los archivos porque ESLint 10 no encontró una configuración del repositorio. |
| Navegador y capturas | Chromium con movimiento reducido, siete anchos de 320 a 1440 px, verificación de ausencia de scroll horizontal y foco con activación por teclado. Capturas a 390 y 1440 px. Safari iOS y Chrome Android físicos, lectores de pantalla y navegadores integrados quedan pendientes. |
| Checkout con dobles | Selector, respuesta de intención, error del checkout, pendiente, aprobación, rechazo, cancelación y revisión. La evidencia del agradecimiento pertenece al escenario controlado. La validación directa de Mercado Pago sigue pendiente. |
| Inicialización de lanzamiento | `npm run db:seed:campaign` creó el borrador en PostgreSQL aislado. Dos ejecuciones de `npm run db:seed:campaign -- --publish-local` dejaron una campaña activa y cero aportes y movimientos. En la base independiente con aportes se comparó el contenido persistido antes y después de una ejecución. La fila, los aportes, el diario y los corazones conservaron sus huellas. Chromium verificó `localhost:4200/corazones` por el proxy corregido, con progreso en cero, checkout 503 y cero solicitudes de escritura desde la interfaz. |
| Actualización a 850 | El seed actualizó una copia aislada con cinco aportes existentes de 800 a 850 corazones. Coincidieron las huellas de los aportes, asientos, corazones, tramos colectivos e historial antes y después. Se verificó en Chromium el título y el progreso en la campaña local. Pasaron 15 pruebas de frontend del módulo y 19 E2E de campañas en una base PostgreSQL de prueba nueva. |

| Muro vivo · DEC-006 y DEC-007 (2026-12-18) | Backend `npm test -- --runInBand` 56 de 56 y `npm run build`. `npm run test:e2e -- --runTestsByPath test/solidarity-campaigns.e2e-spec.ts test/campaign-sandbox-payments.e2e-spec.ts` con PostgreSQL de `compose.yaml` y base `gatarsis_test`: 21 de 21, con AC-14 reescrito. La suite E2E completa dio 354 de 362: las 8 fallas están en `campaign-sandbox-payments` y no aparecen al correrla aislada. Frontend: pruebas del módulo 18 de 18 y build `production,campaign-release`. Chromium con API simulada: 0, 237, 850 y 875 corazones, claro y oscuro, 390 y 1440 px, sin scroll horizontal; flujo de aporte hasta el resumen sin solicitudes de escritura, búsqueda del #91 retirado y del #500 inexistente, y latido del mosaico con la meta. |

Guía de arranque y escenarios en [Fase 4](plan.md#levantar-la-revisión-local). La revisión de composición y texto de Gatarsis sigue pendiente.

## Evidencia de Fase 5

| Verificación | Resultado |
| --- | --- |
| Navegador y API local | Chromium a 1440 y 390 px con Nest en 4311 y PostgreSQL aislado. La ruta administrativa exigió sesión y su API sin bearer devolvió 401. Se consultó la campaña inicialmente en cero y se ingresaron aportes externos de ARS 1.500, 2.800, 500, 1.000 y 3.000. Nest conservó ARS 8.800 vigentes, ocho corazones, uno colectivo y ARS 800 de remanente. |
| Operación de campaña | Se aprobó una dedicatoria consentida y se verificó publicada en el mural de la misma instancia. Se retiró el nombre sin retirar el texto o los fondos. En el backoffice se filtró por referencia, se registró evidencia de liquidación, se consultó el número histórico y se verificó pausa y reanudación. Se registraron en UI una devolución externa de ARS 100,01 y su restitución vinculada, ambas de prueba. El checkout siguió en 503 y no hubo solicitudes al proveedor. |
| Angular | `npm test -- --watch=false`: 288 pruebas en 39 suites. Build de desarrollo local y build productiva verificadas. La build productiva excluye la ruta y el código del panel de campañas. |
| Backend | `npm test -- --runInBand`: 53 aprobadas. E2E de campañas: 20 aprobadas sobre una base nueva, con autorización, alcance entre campañas, filtros, detalle, dedicatoria, retiro de nombre, auditoría y caso 850 → 847 → 850. Las suites legacy de webhooks conservaron las mismas cinco fallas documentadas. |
| Regresión administrativa | 30 E2E aprobadas en autenticación administrativa, listado y baja de productos, inventario y pedidos/pagos administrativos. Las cinco fallas legacy de rifas y tienda corresponden a la línea base descrita abajo. |

Los aportes de navegador pertenecen exclusivamente a la base de revisión. Las pruebas de pago automatizadas usan fixtures, mientras que las lecturas, los registros externos y el mural de este recorrido pasan por la API local real. Sigue pendiente la validación directa con Mercado Pago.

## Línea base de webhooks de tienda y rifa

Las cinco fallas se reprodujeron en el commit base `0d15bb7` y en Fase 2. El receptor vigente confirma HTTP 200 cuando persiste o reencola el evento, y el worker realiza la consulta al proveedor después. El arranque del worker no forma parte del contrato HTTP del webhook.

En Fase 6 se corrigieron las cinco pruebas para ejecutar explícitamente el consumidor y mantener las aserciones de acreditación, stock, números y deduplicación. La prueba de la carrera enfrenta al consumidor con la reconciliación luego de confirmar la recepción. No se modificó el comportamiento asíncrono del endpoint legacy.

| Prueba existente | Esperado y observado | Causa y clasificación | Impacto y riesgo | Resolución propuesta |
| --- | --- | --- | --- | --- |
| `applies an approved payment from the webhook without waiting for a scheduler` | Espera una orden pagada tras HTTP 200. La orden seguía pendiente y el inbox conservaba el evento. | La prueba depende de aplicación síncrona, aunque el receptor encola. Deuda de contrato de prueba. | La interfaz puede mostrar verificación mientras se procesa. Un worker inactivo prolongaría la espera. | Verificar persistencia tras 200 y luego ejecutar y verificar el worker, conservando las aserciones de dinero y stock. |
| `logs a sanitized diagnostic that identifies the webhook URL and TEST event` | El diagnóstico esperado existe, pero la orden todavía no estaba pagada al terminar la petición. | La comprobación de diagnóstico se mezcla con una aserción síncrona de aplicación. Deuda de prueba. | El diagnóstico de recepción sirve para rastrear la cola. La acreditación necesita su propia evidencia. | Mantener la comprobación de sanitización en recepción y verificar por separado la aplicación del evento. |
| `repairs a duplicate inbox event whose resource was incorrectly stored as the notification id` | Espera una consulta inmediata al ID corregido. El receptor refresca el ID del recurso y reencola; el mock todavía registra cero consultas. | La prueba observa un efecto del worker en el límite HTTP. Deuda de prueba, con un caso de recuperación válido. | Si no se reprocesa el recurso corregido, el pago puede quedar pendiente. Campañas persiste y consulta el ID firmado del recurso. | Verificar el ID persistido tras el reproceso del webhook y ejecutar el worker para comprobar la consulta al ID correcto y la aplicación única. |
| `processes a valid inbox webhook immediately for RAFFLE` | Espera una consulta y reserva pagada al responder. La consulta aún no ocurre. | Mismo desacuerdo de tiempo en la prueba de rifa. | Un retorno de checkout no autoriza la asignación. La disponibilidad depende del worker y su recuperación. | Verificar inbox y ejecutar el worker antes de las aserciones de pago y números asignados. |
| `settles once when a valid webhook and early reconciliation race` | Espera el evento en estado procesado y una sola venta. En la carrera observada, el evento sigue en cola. | La prueba compite con el encolado, no con la aplicación del worker. Deuda de prueba de concurrencia. | El riesgo real es una doble aplicación entre worker y reconciliación. La prueba de campañas hace competir ambos aplicadores después del encolado. | Ejecutar worker y reconciliación de forma concurrente y conservar las aserciones de aplicación única. |

Las cinco expectativas no impiden implementar campañas con recepción asíncrona, worker recuperable y deduplicación de movimientos. El código y los tests legacy conservan su cobertura y las fallas se comparan contra la línea base. En testing se debe comprobar el avance de la cola y monitorear reintentos agotados.

## Evidencia de Fases 6 y 7

- Angular: 288 pruebas automatizadas. El artefacto estándar excluye las rutas de campañas y la variante `production,campaign-release` incluye la ficha, retorno y administrador protegido. Se verificaron entradas estáticas HTTP 200, `noindex` en retorno, ausencia de fixtures en la build optativa y los avisos preexistentes de presupuesto CSS y Flatpickr.
- Nest: 56 pruebas unitarias. Regresión E2E completa por lotes en PostgreSQL aislado: 362 aprobadas de 362 en 27 suites. Se verificó el inbox productivo con proveedor simulado, la exclusión de referencias de campañas del flujo de pedidos y la independencia de los dos consumidores. La invocación monolítica sufrió una interrupción nativa de Windows y se reemplazó por lotes en bases independientes.
- Ensayo de release: Chromium con la build de producción, API Nest compilada y PostgreSQL aislado. Se observó borrador 404, acceso anónimo administrativo 401, CORS restringido, publicación autenticada, meta de ARS 850.000, teclado en móvil y checkout bloqueado con 503. El navegador bloqueó el tráfico externo; no hubo llamadas a Mercado Pago. En este entorno las builds se escribieron a directorios temporales porque las carpetas `dist` preexistentes tenían permisos insuficientes.
- Rendimiento de lectura en loopback: 30 solicitudes de progreso, cinco en paralelo, todas HTTP 200. p50 de 5 ms y p95 de 53 ms. Estos tiempos corresponden al ensayo local.
- Migraciones: se aplicaron al esquema limpio; se revirtió y reaplicó la segunda migración sin datos. Se indujo una fila pendiente en el inbox productivo dentro de la base aislada y se comprobó que la reversión se rechazó preservando esa fila. El seed ejecutado repetidamente en modo de preparación productiva dejó una única campaña en borrador, con 850 corazones de meta.
- Pendientes: validación directa del flujo de corazones con Mercado Pago, revisión en dispositivos físicos y aprobación de lanzamiento. Ver [despliegue y activación](release.md).

## Preparación del sandbox de campañas

Gatarsis difirió la configuración de vendedor y comprador de prueba. Los escenarios de esta sección quedan pendientes de ejecución directa. La cobertura automatizada existente utiliza fixtures, transporte simulado y PostgreSQL aislado. La Fase 4 puede avanzar con el backend local real para las lecturas y con pruebas de contrato para checkout y retorno. Ver [estado de implementación](implementation-status.md) y [preparación de Fase 4](plan.md#preparación-de-fase-4).

El entorno local usa `mercadopago@3.4.0`, `@nestjs/schedule@6.1.3`, `typeorm@0.3.28` y `pg@8.23.0`. El modo de campañas queda apagado por defecto. Para una prueba directa, provisionar únicamente en el entorno aislado:

| Configuración | Valor esperado |
| --- | --- |
| `DATABASE_HOST`, `DATABASE_NAME` | PostgreSQL de loopback, base con sufijo `_test` y migraciones aplicadas. |
| `CAMPAIGN_MP_SANDBOX`, `MP_ENABLED` | `true` para campañas, `false` para el cliente legado. El proceso debe ejecutarse fuera de producción. |
| `CAMPAIGN_MP_TEST_ACCESS_TOKEN`, `CAMPAIGN_MP_TEST_SELLER_ID` | Credencial de aplicación de pruebas e ID del vendedor de prueba dedicado. La identidad consultada debe coincidir y devolver la etiqueta `test_user`. |
| `CAMPAIGN_MP_TEST_WEBHOOK_SECRET`, `CAMPAIGN_MP_TEST_WEBHOOK_URL` | Secreto de esa aplicación y destino HTTPS aislado que termina en `/api/v1/webhooks/mercado-pago/campaigns`. Habilitar notificaciones de pagos y contracargos de testing. |
| `CAMPAIGN_MP_TEST_RETURN_URL` | URL HTTPS de retorno de testing para la campaña. Abrir el checkout con una cuenta compradora y tarjetas de prueba. |

### Recorrido y evidencia de cierre

1. Confirmar que el destino sea la base PostgreSQL aislada `_test` antes de ejecutar `npm run db:migration:run`. Iniciar el backend con el modo de prueba habilitado. Limitar el acceso HTTPS público al webhook de campañas y a la página de retorno. Usar la API local para crear y publicar una campaña de prueba con `unitAmountInCents: 100000` y consultar su progreso inicial.
2. Crear una intención de tres corazones con `POST /campaigns/:slug/donations`, cuerpo `{"quantity":3}` e `Idempotency-Key` nueva. Verificar ARS 3.000 (300.000 centavos). Enviar el `publicToken` como bearer a `POST /campaign-payments/checkout` con cuerpo vacío. Verificar que el reintento devuelva la misma preferencia y que el checkout muestre tres unidades de ARS 1.000.
3. Pagar con la cuenta compradora y una tarjeta de prueba. Comprobar que Mercado Pago entregue la notificación firmada, que el receptor responda 200 y que el worker verifique vendedor, entorno, referencia y orden comercial. Consultar `GET /campaign-payments/status` con el bearer y confirmar tres corazones y un único movimiento de crédito. Comparar el saldo y el mural con el progreso inicial. En el navegador, comprobar que el retorno ocurra y que su URL esté libre del token privado.
4. Crear otra intención y completar el checkout con la entrega del webhook temporalmente interrumpida en testing. Confirmar que el worker recupere el pago por referencia sin que el comprador vuelva a Gatarsis. Restablecer la entrega y verificar que el reproceso conserve un único crédito para ese pago.
5. Verificar devoluciones, contracargos, comisiones, liquidación y discrepancias de importe en los escenarios que la cuenta de prueba permita reproducir. Si el checkout no permite un cobro discrepante o el reporte viene vacío, registrar la limitación y conservar la cobertura con fixtures. Para AC-16 comprobar que el cobro quede en revisión y que el saldo y el mural se mantengan.

Usar las rutas bajo `/api/v1` y los cuerpos de la [API canónica](api-contract.md). Registrar en el estado la fecha, el escenario, los resultados observados y si la evidencia proviene del sandbox o de un fixture. Conservar referencias no secretas para identificar cada operación. Excluir tokens, firmas y datos del comprador de la evidencia. [Realizar compras de prueba](https://www.mercadopago.com.ar/developers/es/docs/checkout-pro-preferences/integration-test/test-purchases) · [Limitaciones de reportes de liquidación](https://www.mercadopago.com.ar/developers/es/docs/reports/released-money/introduction)

## DEC-008 · Evidencia local del 2026-12-18

- Backend compilado. Jest unitario 57/57. Suite E2E con Node 24.19.0, ejecución secuencial y dos bases PostgreSQL nuevas, 362/362 antes y después del ajuste de aislamiento. Incluye pruebas de tienda, rifas y campañas. La ejecución inicial con Node 24.15.0 se interrumpió en Windows sin resultado válido.
- En una base reutilizada se reprodujeron cuatro fallas. Las preferencias tenían identificadores únicos fijos y los eventos y las tareas de recuperación reutilizaban vendedor e identificadores de corridas anteriores. Con vendedor y secuencia propios de cada corrida, el archivo de pagos pasó 13/13 sobre esa misma base. No se pudo atribuir individualmente cada una de las ocho fallas históricas.
- AC-21 verifica configuración compartida, rechazo de secretos ambiguos, URL de notificación de la preferencia y exclusión de un pago con referencia de comercio. Se conserva la cobertura de firmas, duplicados, pagos tardíos y conciliación. El proveedor es simulado.
- release:campaign en PostgreSQL local con entorno production y MP desactivado, seguido de otro seed --deploy, mantuvo DRAFT. Angular 291/291 y prod:campaign con NG_BUILD_MAX_WORKERS=2. Se comprobaron los HTML de corazones, retorno y admin/campana. La activación externa sigue pendiente.

## DEC-011 y DEC-012 · 2026-12-19 UTC

Compilaciones Angular y Nest correctas. Angular 298/298 y backend unitarias 59/59. En PostgreSQL local nuevo 356/361 E2E. Los mismos cinco nombres de pruebas fallan en 0d15bb7 sin campaña (46/51 en los dos archivos originales). Tres casos de payments-webhook-reconciliation y dos de raffle-payments esperan el procesamiento del webhook sin ejecutar el worker. No se modificaron esas pruebas ni los módulos de tienda o rifas. Se excluyeron cambios locales ajenos al integrar en ramas separadas. Dos ejecuciones de npm run db:migration:run con configuración de producción sobre PostgreSQL local ya migrado terminaron en DRAFT. Pruebas de identidad con fetch simulado. No se hizo compra real.
