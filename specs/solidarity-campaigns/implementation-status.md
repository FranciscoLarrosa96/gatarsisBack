# Estado de implementación

| Fase | Estado |
| --- | --- |
| 0 · Discovery y SDD | Completa. |
| 1 · Prototipo UX | Implementado y verificado en desarrollo. Pendientes revisión visual de Gatarsis, QA en dispositivos reales y navegadores integrados. |
| 2 · Backend y persistencia | Implementada con DEC-001 a DEC-005. Verificada en PostgreSQL local aislado y con evidencia de pagos simulada. |
| 3 · Integración de pagos | Implementada y verificada mediante pruebas automatizadas y simulaciones en PostgreSQL aislado. Validación directa con Mercado Pago pendiente y diferida por Gatarsis. |
| 4 · Integración frontend | Implementada para revisión local con API real y pagos deshabilitados. Selectores y retorno cubiertos con dobles de HTTP. Pendientes revisión visual de Gatarsis y QA en dispositivos reales. |
| 5 · Administración | Implementada y verificada en entorno local aislado para la campaña inicial. |
| 6 · QA y hardening | Verificación automatizada y ensayo local de la build de producción. Pendientes validación directa del proveedor y QA físico. |
| 7 · Preparación de lanzamiento | Artefactos, configuración, seed y guía de activación preparados. Despliegue y activación productiva pendientes de autorización. |

## DEC-008 · MP compartido · 2026-12-18

AC-21 implementado localmente. La opción CAMPAIGN_MP_SHARED se activa solo en live. Lee los dos secretos de comercio y exige vendedor, URLs e interruptores de campaña. Se descartan referencias de otros productos al consultar el recurso remoto. Sin cambios de esta entrega en los servicios de tienda, rifas o su webhook. El frontend añade npm run deploy:campaign y conserva deploy. Ver [registro de entrega y reversión](release.md#registro-de-entrega-y-reversión-dec-008).

Verificación local con MP simulado y PostgreSQL aislado en [testing.md](testing.md). Pendientes versionar los dos árboles completos de campaña, verificar directamente la compra de corazones y su notificación con el proveedor, QA físico, respaldo y activación autorizada. No se modificó producción. No marcar VALIDATED solo con evidencia simulada.

## Muro vivo y corazones solo directos · 2026-12-18

- Backend: `campaign-heart-assignment.ts` asigna solo directos (DEC-006). El progreso público dejó `collectiveHearts` y `collectivePartial`; el historial administrativo dejó `shares` y expone `donationId`. `CampaignHeartShare` salió de las entidades; la tabla queda sin uso en la migración inicial.
- Frontend: `campaign-page` implementa el muro vivo con `HeartMosaicComponent` (canvas) y `CampaignArtComponent` (gato, destellos, estetoscopio, huellitas y corazón que late). `campaign-donation` es un panel lateral o una hoja inferior con vista previa de corazones. `campaign-return` celebra con el corazón que late. El admin dejó los contadores y etiquetas de colectivos.
- Verificado: backend 56 de 56 unitarias y build; E2E de campañas 21 de 21 aisladas; frontend 288 pruebas previas más 3 nuevas de la ficha; build `production,campaign-release`; capturas Chromium 390 y 1440 px en claro y oscuro con API simulada en escenarios 0, 237, 850 y 875.
- Antecedente previo a DEC-008: en la suite E2E completa, `campaign-sandbox-payments` da 8 fallas que no aparecen al correrla sola; no se pudo comparar con una línea base porque esos archivos no están versionados. Revisión visual de Gatarsis y QA físico. El seed usa `/images/cases/tiky/cover.avif` (foto con luz roja); se recomienda `04.avif`.

## Fase 2 entregada

- Módulo NestJS `src/campaigns/` registrado en `src/app.module.ts`. Entidades del dominio y migración registradas en `src/config/database.config.ts`.
- Migración `1767830400000-SolidarityCampaigns.ts`: campañas, aportes, diario financiero append-only, corazones, tramos colectivos e historial de transiciones. Se verificaron aplicación, reversión y reaplicación sobre una base de prueba vacía. Con historial financiero, PostgreSQL rechaza revertir la migración y conserva las filas.
- Estados y admisión, acreditación y ajustes verificados, idempotencia por operación, asignación bajo lock de campaña, números históricos, posición visual independiente, parcial colectivo, objetivos público y neto, y conciliación administrativa documentada.
- [API de Fase 2](api-contract.md): configuración y progreso público, mural e historial, intención y estado privado, y administración de campaña, aportes manuales, ajustes, moderación, historial y conciliación.
- El frontend mantiene el prototipo de desarrollo. Su índice enlaza a este conjunto de documentos.

## Evidencia

- Compilación TypeScript del backend a un directorio temporal y `git diff --check` satisfactorios.
- 51 pruebas unitarias del backend aprobadas, incluidas cuatro del módulo. 7 pruebas E2E de campañas aprobadas, incluida concurrencia, replay, cierre y vencimiento locales, restauración, protección del diario y rollback inducido de una asignación.
- DEC-004 verificada en HTTP y PostgreSQL: 800 → 797 → 800, con números 801 a 803, tres URLs históricas revertidas y cero corazones adicionales.
- Regresión E2E completa por lotes en PostgreSQL aislado: 342 pruebas aprobadas de 347, en 26 suites. Las cinco fallas de pagos y rifas se reprodujeron en una copia limpia del commit base (46 aprobadas de 51 en las dos suites). Esas pruebas esperan que el webhook aplique el pago antes de responder, mientras que el código existente encola y procesa después mediante el worker.
- Evidencia frontend previa: 282 pruebas en 37 archivos, pruebas Chromium de siete anchos y aislamiento de los fixtures en producción.

## Fase 3 · Implementación y evidencia automatizada

- [Contrato](api-contract.md) y [diagrama](payment-flow.md) actualizados con intención, preferencia, webhook, worker, conciliación y estado privado. El precio unitario se toma del snapshot del backend. Un cobro discrepante se registra para revisión sin modificar el saldo ni los corazones.
- `src/payments/campaign-*.ts` incorpora Checkout Pro, búsqueda recuperable por referencia, consumidor aislado del inbox, validación de vendedor y entorno, proyección de estados, devoluciones, contracargos y observaciones de comisiones. Usa el módulo de pagos vigente y los recursos del SDK `mercadopago@3.4.0`. El consumidor legacy conserva su proveedor de cola.
- `1767916800000-CampaignSandboxPayments.ts` crea el vínculo intención/preferencia y la observación por pago de proveedor, con índice del inbox. Se aplicó, revirtió y reaplicó sobre PostgreSQL de pruebas vacío. En la base con historial, la reversión se bloqueó y conservó los 15 pagos observados.
- 53 pruebas unitarias aprobadas. 354 de 359 pruebas E2E aprobadas, incluidas las 12 nuevas de Fase 3 y las siete de Fase 2. Las cinco fallas restantes coinciden con la línea base de webhooks de tienda y rifas. Compilación TypeScript y chequeo de whitespace satisfactorios.
- Los fixtures verifican preferencia única y recuperación tras respuesta ambigua, manipulación de importes, aprobación, pago pendiente/rechazado/cancelado, firma real del SDK con secreto de prueba local, concurrencia, deduplicación y snapshots tardíos. Verifican también acreditación sin webhook, después del vencimiento, con campaña cerrada y después de la meta, segundo cobro, referencia ambigua, vendedor/entorno/moneda/importe inesperados, devoluciones, contracargos, solapamientos, rollback inducido y conciliación separada de comisiones y liquidaciones.
- Gatarsis difirió la configuración del vendedor y comprador de prueba. El checkout, las notificaciones, la recuperación, las devoluciones, los contracargos, las comisiones y las liquidaciones de campañas siguen sin evidencia directa de Mercado Pago. La integración operativa de tienda y rifas es independiente de esa validación.
- Se repitieron las pruebas unitarias con Mercado Pago desactivado (53 de 53) y la comprobación de tipos del backend. El [recorrido de sandbox](testing.md#recorrido-y-evidencia-de-cierre) queda disponible cuando se retome la validación directa.

## Fase 4 · Frontend conectado

- Angular consulta configuración, progreso, mural paginado, detalle histórico y actividad desde Nest a través del proxy de desarrollo. La API agrega estado de publicación y límite online efectivo al DTO público. El progreso toma el bruto vigente y el mural usa posiciones devueltas por separado de los números históricos. Progreso y actividad se actualizan cada minuto mientras la pestaña está visible.
- `/corazones?corazon=798` ejemplifica el formato de enlace histórico. El escenario local `/corazones-historico?corazon=798` conserva el corazón retirado y muestra 800 corazones vigentes, cero adicionales y números 801–803 en el mural. El caso intermedio de 797 se verifica también en la suite E2E del backend.
- Las rutas de campaña, su acceso desde home y la semilla de revisión quedan fuera del frontend de producción. La vista local y su retorno usan `noindex, nofollow`. Los metadatos de la página integrada son de cliente; la validación de tarjetas por rastreadores corresponde al lanzamiento.
- Checkout deshabilitado en la configuración Angular de desarrollo y en Nest durante la revisión. El endpoint responde `503 CAMPAIGN_SANDBOX_DISABLED`. La selección de cantidad, los reintentos idempotentes y el estado de pago se ejercitan con dobles de HTTP. El token de retorno queda en la sesión de pestaña y se envía por bearer. El cliente muestra el agradecimiento solo ante una respuesta confirmada.
- [Instrucciones de revisión local](plan.md#levantar-la-revisión-local) y [evidencia de Fase 4](testing.md#evidencia-de-fase-4). La autorización para publicar y la validación directa contra Mercado Pago siguen pendientes. La especificación administrativa y su contrato quedan disponibles para Fase 5.

## Revisión del lanzamiento inicial

- `npm run db:seed:campaign -- --publish-local` inicializa `corazones` en PostgreSQL local aislado, con ARS 1.000 por corazón, meta de 800 y objetivo neto de ARS 800.000. El seed no incorpora aportes y permite publicar en desarrollo solo desde borrador. En la base vacía, tres ejecuciones conservaron una sola campaña y cero movimientos. En la base QA con aportes previos, las huellas de campaña, donaciones, diario y corazones permanecieron idénticas tras ejecutarlo.
- El error de `/corazones` se originaba en Angular en el puerto 4200, iniciado antes de cargar el proxy. `GET /api/v1/campaigns/corazones` devolvía HTTP 200 con HTML del frontend. Nest devolvía JSON, con la campaña pública y persistida. Tras reiniciar Angular con el proxy configurado y apuntar a `gatarsis_launch_test`, las lecturas salen de la API local y muestran la campaña inicial sin aportes de prueba.
- Fase 5 queda limitada a la operación de la campaña inicial. La interfaz de creación, personalización y gestión de múltiples campañas queda pospuesta. Se conservan el modelo, los contratos administrativos y las reglas financieras del backend.

## Meta pública definitiva

- El seed y la ficha local usan «850 corazones, un deseo.», con meta de ARS 850.000 en aportes confirmados vigentes. Se mantiene ARS 1.000 por corazón y la meta interna independiente de ARS 800.000 netos.
- El seed aplica el cambio a la configuración original de `corazones` y preserva la identidad, el estado de publicación, las donaciones, el diario y la numeración histórica. El mural usa la nueva posición de corte. La evidencia anterior con 800 corazones se conserva como registro histórico.

## Fase 5 · Panel operativo

- `/admin/campana` está disponible en la configuración Angular `campaign-local`. Reutiliza autenticación, shell y rol `ADMIN`, y resuelve `corazones` por slug.
- El panel muestra el progreso y la liquidación por separado. Permite operar aportes externos, filtros, moderación, retiro del nombre, diario e historial de corazones, ajustes confirmados y evidencia de conciliación. Pausa, reanudación y cierre pasan por los endpoints existentes y dejan auditoría. La meta visible es 850 corazones y ARS 850.000. El objetivo neto interno es independiente.
- En Chromium, el recorrido partió de una base vacía e incorporó cinco aportes manuales por ARS 8.800. El mural mostró ocho corazones vigentes, uno colectivo y ARS 800 de remanente. Se comprobó la publicación de una dedicatoria autorizada, el retiro independiente del nombre, el registro de evidencia, el historial y el ciclo pausa/reanudación. El checkout respondió 503 sin llamadas al proveedor.
- El diario incluye incidencias atribuibles y registradas como `REVIEW`. La consulta del inbox técnico de Mercado Pago depende del entorno de pruebas del proveedor y sigue diferida. La administración de esta fase no inicia operaciones externas. La revisión visual de Gatarsis y las pruebas en dispositivos físicos siguen pendientes.
- [Arranque seguro y preparación de Fase 6](plan.md#revisión-de-fase-5). La siguiente fase permanece pendiente.

## Preparación y riesgos pendientes

- Fases 6–7: la build optativa incluye las rutas de campaña y administración. El backend controla por separado la visibilidad, el receptor de Mercado Pago y la admisión real. Se ensayaron migraciones, reversión protegida, seed idempotente, publicación en entorno aislado, CORS, el bloqueo de checkout y la navegación de rutas directas. Ver el [procedimiento de lanzamiento](release.md).
- Se corrigieron las cinco pruebas legacy para verificar recepción en inbox y procesamiento asíncrono por separado. Las pruebas confirman que el consumidor legado no toma filas del inbox productivo de campañas y que las referencias de campañas no llegan a la aplicación de pedidos de tienda o rifa.

- Aclaración de negocio previa a Fase 3 registrada en DEC-002 y DEC-003, con criterios AC-02, AC-14 y AC-16. El dominio de Fase 2 ya valida cantidades enteras, calcula el importe esperado y registra discrepancias en revisión. La verificación del checkout y de la conciliación contra Mercado Pago corresponde a Fase 3.

- Fase 3: confirmar identidad, recuperabilidad y campos reales de órdenes comerciales, pagos, devoluciones y contracargos contra el servicio de pruebas. Los casos con pérdidas posiblemente superpuestas quedan en revisión. Las comisiones informadas nunca se consideran fondos liquidados sin evidencia del reporte. Comprobar la preparación de reportes y los límites de los datos disponibles en testing.
- La estrategia por fila mantiene el historial de cada número. Medir latencia y volumen en staging antes de habilitar campañas de tamaño considerablemente mayor o con unidades muy pequeñas.
- Pendientes frontend: completar la revisión visual, evaluar el flujo en dispositivos físicos y probar navegadores integrados de Instagram y WhatsApp.
- La próxima intervención parte de [tareas](tasks.md), [decisiones](decisions.md) y [flujo](payment-flow.md).

## DEC-009 · Galería de casos

AC-22 implementado en CampaignCasesComponent con los nueve casos del catálogo y enlaces a /casos/:slug. Se compactó el selector de bloques en escritorio. Sin cambios de API ni de pagos. Angular 292/292 y build prod:campaign. Tras aislar la clase CSS del anillo se repitieron build y pruebas de campaña (19/19). En Chromium se verificaron las nueve fotos, arrastre, controles, teclado, rotación y movimiento reducido a 390 y 1440 px con datos de campaña simulados. Pendiente QA en dispositivos físicos.

## DEC-011 y DEC-012 · 2026-12-19 UTC

Rama release/corazones-sdd. Frontend [14cbe67](https://github.com/FranciscoLarrosa96/gatarsis/commit/14cbe67) desde 528f6d1. Render sirve 0d15bb7, deploy dep-dc8ea04ipgvc73bta490. Se verificaron 17 migraciones instaladas sin tabla campaigns. Nueve claves de campaña preparadas sin deploy. El ID es opcional en modo compartido. Ver testing.md. Gatarsis informa que no dispone de respaldo. Antes de aplicar migraciones, generar y verificar el respaldo. Orden de entrega en release.md. Pendientes verificación física, publicación y primera conciliación.

## DEC-013 - Mural y dedicatorias

Cambios locales. Frontend de desarrollo con 20 pruebas aprobadas. Build de entrega del frontend y 8 pruebas de integración de campañas aprobadas en PostgreSQL local con pagos deshabilitados. En Chromium local se verificó la silueta y el contador en 500 al pegar 501 caracteres. Sin despliegue. Aplicar CampaignDedicationLength1768003200000 antes de habilitar el nuevo límite. Para revertir, volver al formulario anterior y conservar la columna ampliada si hay mensajes mayores a 180. La migración inversa se bloquea en ese caso para evitar pérdida de datos.

## DEC-014 - Espiral

Frontend local y copia de entrega actualizados. 20 pruebas de campañas aprobadas y compilación prod:campaign correcta. Chromium local a 390 y 1440 px confirmó las 13 imágenes, movimiento y pausa al pasar el mouse. Con movimiento reducido, las flechas recorrieron los índices 0, 12 y 0. Sin publicación. Próximo paso pendiente de revisión visual de Gatarsis.

AC-22 actualizado a color. En Chromium local se verificaron 13 imágenes cargadas sin filtro de escala de grises. Se conserva la animación.

AC-22. Se incorporaron las 9 portadas de RescueCasesService. Chromium local verificó la carga de 22 imágenes y sus enlaces durante una vuelta completa con teclado. Pasaron 20 pruebas de campañas. Pendiente revisión visual antes del despliegue.

## DEC-015 - Navegación

Chromium local en 13 anchos de 320 a 1584 px en Inicio y Corazones. Se conservaron los ocho destinos sin desborde en escritorio y los siete inferiores más Corazones arriba en móvil. Se verificó la barra en simulación y retorno a 390 px. Sin corazones seleccionables en la simulación vacía, queda por revisar el detalle con datos. 21 pruebas de campañas aprobadas y build prod:campaign correcto. Sin despliegue.

## DEC-016 - Latido del mural

Se conservan 850 posiciones únicas y simétricas. Latido doble de 4 s y halo sin alterar el avance. Verificación en Chromium local con 0 aportes, escritorio oscuro y móvil claro con movimiento reducido. 21 pruebas de campaña y compilación prod:campaign correctas. Pendiente revisión con aportes antes del despliegue.

## Transición del formulario de aporte

El diálogo nativo entra en 440 ms y sale en 280 ms con fondo gradual. Escape permite cancelar cuando el formulario está inactivo. Chromium local verificó desplazamiento lateral a 1440 px, vertical a 390 px y apertura y cierre inmediatos con movimiento reducido a 375 px. Se probaron Escape, fondo y botón de cierre en simulación. 21 pruebas de campaña y compilación prod:campaign correctas. Sin envío de aportes ni publicación.

## Mural con datos de prueba

Solo en desarrollo, /corazones-simulacion inicia con 237 posiciones ficticias y el formulario cerrado. En Chromium se recorrieron los números 226 a 229 y 237. A 390 px el detalle largo queda sobre la barra móvil. A 1440 px el título del bloque queda a 88 px del borde tras abrir un enlace directo o elegir otro corazón. Ajuste del ancla también en la copia local de entrega. Sin operaciones de pago ni publicación.

## DEC-017 - Celebración de la meta

En Chromium local se registró el paso de 849 a 850, el dibujo de partículas, su limpieza y el latido posterior. A 390 px se verificó el ancho de página y el 100 % con y sin movimiento reducido. Compilación prod:campaign y 21 pruebas de campaña correctas. Repetir con recarga en /corazones-simulacion. Pendiente revisión visual, sin publicar.

## DEC-018 - Celebración recurrente

En Chromium local se midieron 10,011 segundos entre inicios. Tras desplazar el mural fuera de pantalla por 10,4 segundos no hubo otra explosión y se pausó el latido. Al regresar comenzó un nuevo ciclo. También se simuló el cambio de visibilidad de pestaña y se activó movimiento reducido. 21 pruebas y compilación prod:campaign correctas. Sin publicación.

## Agradecimiento al completar el mural

Mensaje destacado con entrada breve y alternativa sin animación. Verificado con Chromium a 1440 y 360 px en temas oscuro y claro respectivamente. Prueba de excedentes actualizada. Pasaron 21 pruebas y la compilación prod:campaign. Pendiente revisión visual sin publicación.

## Respaldo previo al despliegue · 19/12/2026

Exportación de Render 09:56 UTC en formato directory, SHA-256 30E75247DC4CDC55B9832CF8F7F8D5580F1F53B89B26F221FEDA2709097CC4EB. Restauración de esquema y datos en PostgreSQL 17 local temporal con pg_restore --single-transaction --exit-on-error --no-owner --no-privileges. Se verificaron 21 tablas públicas, 17 migraciones registradas y ausencia de campaigns. Se eliminó únicamente la copia temporal. No se ensayaron roles ni permisos. No se modificó producción. Pendiente autorización para desplegar, revisar cambios remotos y confirmar borrador antes de activar cobros.

## Simplificación del aporte online

- Frontend de Gatarsis, `src/app/solidarity-campaigns/`: campo de nombre visible por defecto, anonimato opcional y dedicatoria sin casillas de autorización. La simulación publica la dedicatoria cuando el resultado se confirma. Pasaron 309 pruebas Angular, incluidas las variantes con nombre y anónima, y la compilación de producción de campañas.
- Backend: las nuevas intenciones online con dedicatoria publicable usan el estado existente `APPROVED`. La lectura pública sigue limitada a corazones vigentes. Pasaron 59 pruebas unitarias, el build y 10 pruebas de campañas sobre PostgreSQL local aislado, incluidas la acreditación, la ocultación y el reintento.
- Entrega publicada y verificada en producción el 24/12/2026 UTC. El [historial de versiones](CHANGELOG.md) registra ambas revisiones de v1.1.0 y su reversión.

## DEC-019 - Celebración de los hitos

Frontend implementado en `campaign-road.component.*`, sin cambios de contrato. Pasaron 315 pruebas y la compilación de campaña. En Chromium con API simulada se verificaron 115 corazones a 1440 px (claro y oscuro) y 390 px, 715 a 320 px con el hito fuera de la pantalla inicial, y movimiento reducido. Sin desborde horizontal ni errores JS. Publicado y verificado en producción el 24/12/2026 UTC como [v1.1.1](CHANGELOG.md).

## DEC-020 - Pueblo de fondo en el hero

Frontend implementado en `campaign-town.component.ts`, sin cambios de contrato. Pasaron 317 pruebas y la compilación de campaña. En Chromium con API simulada se verificaron 0, 118, 400, 600 y 850 corazones entre 390 y 1600 px, claro y oscuro, API de progreso caída, movimiento reducido y la ventana destacada con `?corazon=30`, sin desborde horizontal. Publicado y verificado en producción el 24/12/2026 UTC como [v1.2.0](CHANGELOG.md). Pendiente la prueba en celulares reales.

## DEC-021 - Aporte manual sin casillas de autorización

Implementado en ambos repositorios, en la rama `claude/exciting-fermi-o6qx2n`, sin publicar. Agrega un endpoint y no requiere migraciones ni variables de entorno. Publicar primero el backend: el botón nuevo del panel depende de ese endpoint.

Verificado: 59 pruebas unitarias y compilación del backend, 11 E2E de campañas en PostgreSQL 16 aislado, 321 pruebas del frontend y compilación de campaña. La prueba de fecha del panel requiere la zona horaria de Argentina. Registro y corrección recorridos en Chromium a 390 px con API simulada, sin desborde horizontal. Pendiente la publicación y la prueba en celulares reales.
