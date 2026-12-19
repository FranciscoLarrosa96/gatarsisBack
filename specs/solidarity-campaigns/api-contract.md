# Contrato de API de campañas

Rutas bajo `/api/v1`. Importes enteros en centavos con nombres `*InCents`. Las fechas se serializan ISO 8601. Paginación desde 1 con máximo 100 elementos. Configuración, mural y estado se sirven sin cachear en esta fase. Las rutas administrativas usan la sesión de administración existente. Los DTOs públicos excluyen IDs internos de donaciones, emails, referencias del proveedor, motivos privados y preferencias sin publicar.

Para `corazones`, la meta pública definitiva es `heartGoal: 850` y `goalInCents: 85000000`. La unidad permanece en `unitAmountInCents: 100000`. El objetivo neto administrativo se configura de forma independiente.

En producción, `CAMPAIGN_PUBLIC_ENABLED` habilita las lecturas de campañas ya publicadas. El DTO público agrega `checkoutAvailable`, independiente de `acceptingDonations`. El servidor rechaza nuevas intenciones y preferencias mientras la admisión financiera esté desactivada. El retorno, el inbox y el conciliador permanecen disponibles con la integración configurada, incluso si se deshabilitan las nuevas operaciones.

En producción, `CAMPAIGN_PUBLIC_ENABLED` habilita las lecturas de campañas ya publicadas. El DTO público agrega `checkoutAvailable`, independiente de `acceptingDonations`. El servidor rechaza nuevas intenciones y preferencias mientras la admisión financiera esté desactivada. El retorno, el inbox y el conciliador permanecen disponibles con la integración configurada, incluso si se deshabilitan las nuevas operaciones.

## Público

`acceptingDonations` describe el estado y las fechas de la campaña. Con el proveedor desconfigurado, las rutas de checkout y estado privado devuelven `503 CAMPAIGN_SANDBOX_DISABLED`. Con el proveedor productivo configurado y la admisión deshabilitada, las nuevas intenciones y preferencias devuelven `503 CAMPAIGN_CHECKOUT_DISABLED`; las consultas de estado y el procesamiento de webhooks siguen disponibles. Ver [controles de activación](release.md#controles-de-activación).

| Método y ruta | Contrato |
| --- | --- |
| GET `/campaigns/:slug` | Configuración pública con `slug,title,description,story,fundsPurpose,surplusPurpose,currency,unitAmountInCents,heartGoal,goalInCents,blockSize,acceptingDonations,heroImageUrl,heroImageAlt`. Fase 4 agrega `status` (`ACTIVE/PAUSED/CLOSED`) para mostrar disponibilidad y `maxOnlineQuantity` para reflejar el límite de cantidad y de rango monetario. Borradores devuelven 404. |
| GET `/campaigns/:slug/progress` | `grossRaisedInCents,goalInCents,excessInCents,completedHearts,remainingHearts,extraHearts,highestHeartNumber`. El importe público es bruto vigente antes de comisiones. Desde DEC-006 ya no incluye `collectiveHearts` ni `collectivePartial`; el frontend se actualizó en la misma entrega. |
| GET `/campaigns/:slug/hearts?section=MAIN&page=1` | `{section,page,pageSize,totalCount,hearts}`. `MAIN` o `EXTRA`. Corazones vigentes en orden histórico con número, posición dentro de la sección, origen y reconocimiento publicado. No hay filas ficticias por cupo ni números asignados a parciales. |
| GET `/campaigns/:slug/hearts/:number` | Recurso por número histórico. El estado `REVERSED` permanece consultable, sin posición ni dedicatoria. |
| GET `/campaigns/:slug/recent-donations?page=1&pageSize=10` | Aportes con saldo vigente, fecha, cantidad directa, monto agregado fuera de esta vista. El alias solo se publica con consentimiento y sin anonimato. Sin consumidor en la ficha pública desde DEC-007. |
| POST `/campaigns/:slug/donations` | `Idempotency-Key` obligatorio. `{quantity,recognition?}` con `quantity` entero positivo dentro del rango admitido. Reconocimiento con `anonymous,displayName,publishName,message,publishMessage` opcionales. Los importes enviados por el cliente, como `amountInCents` o `unitAmountInCents`, devuelven 400. La respuesta incluye `publicToken`, importe calculado por el backend, cantidad y estado. Crea la intención. |
| GET `/donations/:publicToken/status` | Ruta de compatibilidad disponible en desarrollo. Producción usa la consulta privada mediante bearer y responde 404 en esta ruta. |
| POST `/campaign-payments/checkout` | `Authorization: Bearer <publicToken>` y cuerpo vacío. Devuelve `checkoutState`, `checkoutUrl` anulable, `expiresAt`, `currency` y el importe calculado al admitir. Repetir la petición consulta el intento existente. `CREATING` y `REVIEW` pueden quedar sin URL. |
| GET `/campaign-payments/status` | Mismo bearer, con vigencia de 60 días. Conserva el estado y saldo del dominio y agrega `checkoutState`, `paymentState` y `requiresReview`. Usar este endpoint tras el retorno. |
| POST `/webhooks/mercado-pago/campaigns` | Endpoint firmado de Mercado Pago para pagos y contracargos. HTTP 200 significa recepción en el inbox de campañas para el entorno configurado. La consulta y acreditación ocurren posteriormente. |

## Administración

El panel local reutiliza la sesión con rol `ADMIN`. Resuelve la campaña con `GET /admin/campaigns/by-slug/:slug`. El detalle `GET /admin/campaigns/:id/donations/:donationId` devuelve el aporte y hasta 100 corazones relacionados con su total. Las proyecciones administrativas del aporte incluyen `status`, `expiresAt` y `heartQuantity` para las unidades directas vigentes. El listado acepta `origin`, `moderation`, `state`, `from`, `to` y `search` (ID, referencia o nombre público consentido). `from` es inclusivo y `to` exclusivo en ISO 8601. El filtro de moderación limita la selección a dedicatorias autorizadas. El diario acepta `kind` y `donationId`. El retiro independiente del nombre se registra mediante `POST /admin/campaigns/:id/donations/:donationId/recognition/withdraw-name` con auditoría.

El panel local reutiliza la sesión con rol `ADMIN`. Resuelve la campaña con `GET /admin/campaigns/by-slug/:slug`. El detalle `GET /admin/campaigns/:id/donations/:donationId` devuelve el aporte y hasta 100 corazones relacionados con su total. El listado acepta `origin`, `moderation`, `state`, `from`, `to` y `search` (ID, referencia o nombre público consentido). `from` es inclusivo y `to` exclusivo en ISO 8601. El diario acepta `kind` y `donationId`. El retiro independiente del nombre se registra mediante `POST /admin/campaigns/:id/donations/:donationId/recognition/withdraw-name` con auditoría.

Para esta campaña, el importe esperado de una intención es `quantity × 100_000` centavos de ARS. Un cobro verificado con importe distinto queda registrado como `REVIEW` con motivo `AMOUNT_OR_CURRENCY_MISMATCH` y el importe observado. La revisión se consulta en el diario administrativo. Ese asiento no modifica el saldo vigente ni asigna corazones.

| Método y ruta | Contrato |
| --- | --- |
| GET/POST `/admin/campaigns` | Lista y crea borrador. Creación con slug, título, destino, destino del excedente, `unitAmountInCents,heartGoal,netGoalInCents`. Descripción, historia, imagen y alt, tamaño de bloque y fechas son configurables. |
| GET/PATCH `/admin/campaigns/:id` | Consulta y actualización por campos explícitos. Moneda, precio, slug y metas quedan fijos tras publicación. |
| POST `/admin/campaigns/:id/:action` | `publish/pause/resume/close`. Terminal `CLOSED`. Una campaña activa dentro de las fechas puede recibir intenciones nuevas. |
| GET `/admin/campaigns/:id/dashboard` | Progreso público, bruto histórico, bruto vigente, devoluciones, contracargos, restituciones, comisiones verificadas, neto conocido, fondos liquidados, fondos pendientes conocidos, meta interna y porcentaje calculado sobre fondos liquidados observados. Identifica cobertura incompleta y casos que requieren revisión. |
| GET `/admin/campaigns/:id/donations` | Lista paginada de aportes y saldos. |
| GET `/admin/campaigns/:id/financial-entries` | Diario paginado incluyendo cobros en revisión y observaciones de conciliación. |
| GET `/admin/campaigns/:id/hearts/:number/history` | Identidad histórica con su aporte (`donationId`), evento de emisión y transiciones causadas por movimientos confirmados. Sin tramos desde DEC-006. |
| POST `/admin/campaigns/:id/donations/manual` | `Idempotency-Key`. Registra y confirma aporte externo con `amountInCents,method,reference?,occurredAt,recognition?`. |
| POST `/admin/campaigns/:id/donations/:donationId/adjust` | `Idempotency-Key`. Movimiento externo confirmado `REFUND/CHARGEBACK/RESTORE` con monto, fecha, evidencia de operación y motivo. Una restitución enlaza al asiento de la pérdida. Este endpoint registra el hecho externo y no ejecuta una devolución al proveedor. |
| POST `/admin/campaigns/:id/financial-entries/:entryId/reconcile` | `Idempotency-Key`. Observación con `reference`, `feesInCents?`, `netInCents?`, `settledInCents?`, `fullySettled`. Los campos nulos representan dato desconocido. Los importes de egreso se representan con signo. Actualiza la vista de un movimiento confirmado sin duplicar principal. |
| POST `/admin/campaigns/:id/donations/:donationId/moderation` | Aprueba u oculta la dedicatoria con auditoría. |
| GET `/admin/campaign-payments/review` | Revisiones de pagos, notificaciones reintentables o agotadas y conciliaciones pendientes del vendedor de campañas del entorno activo. Paginación por lista. |
| POST `/admin/campaign-payments/webhooks/:id/retry` | Reencola una notificación en revisión técnica. Responde 202 y registra la acción administrativa. |

Los errores de dominio usan `{code,message,details?}`. Claves repetidas con diferentes datos dan 409. Generar claves de intención con un generador criptográfico, por ejemplo `crypto.randomUUID()`, y conservarlas solo para el reintento correspondiente. El token opaco de estado se reemite al reintentar y el backend guarda su hash. Las rutas de `/campaign-payments` aceptan el token durante 60 días desde la creación de la intención. El vencimiento local impide iniciar el checkout, pero un pago ya admitido sigue sujeto a conciliación. El retorno del navegador habilita la consulta de estado mediante bearer. La acreditación depende de la verificación del proveedor. El frontend de Fase 1 usa su fuente de prueba. En Fase 4 debe adoptar estos contratos y sincronizar sus tipos.
