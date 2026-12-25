# Decisiones y validaciones

| ID | Estado | Decisión |
| --- | --- | --- |
| DEC-001 | Aprobada | La meta definitiva es 850 corazones, con recepción habilitada después del logro mientras la campaña esté activa. El excedente se destina a la deuda veterinaria. El mural principal muestra los primeros 850 corazones vigentes y la sección adicional muestra los siguientes. |
| DEC-002 | Aprobada | Acreditar intentos válidos admitidos con campaña habilitada incluso después de la meta, cierre, pausa o vencimiento local. Conservar hechos de cobro ambiguos, de importe inesperado o múltiples por intento para revisión. |
| DEC-003 | Reemplazada por DEC-006 | Conservar cada centavo, asignar directos por unidades enteras y agrupar remanentes con desglose por aporte. Proyectar una unidad colectiva parcial cuando haya saldo libre. Su asignación de número histórico ocurre al completarse. |
| DEC-004 | Aprobada con ajustes | Ajustar principal exacto confirmado por devolución o pérdida. Mantener estado, identificador histórico y posición visual independientes. Los URL históricos siguen resolviendo. Retirar los números directos más altos sin respaldo. Desde DEC-006 no hay colectivos que recomponer. Conciliar la identidad de la pérdida para evitar doble descuento. |
| DEC-005 | Aprobada con ajustes | Meta pública definitiva de ARS 850.000 de aportes confirmados vigentes antes de comisiones. Meta interna independiente de ARS 800.000 netos efectivamente liquidados. Mostrar conciliación incompleta cuando corresponda. |
| DEC-006 | Aprobada por Gatarsis (2026-12-18) | Solo existen corazones directos: la gente suma corazones enteros y listo. Cada aporte vigente tiene tantos corazones como unidades enteras cubre su saldo. El resto de un aporte externo, ajuste o devolución parcial suma a la recaudación pública pero no forma corazones. Se eliminan el corazón colectivo y el «colectivo en formación» de la asignación, del progreso público, del historial administrativo y del frontend. La migración inicial conserva la columna `origin` y la tabla `campaign_heart_shares` sin uso, para mantener las migraciones aditivas. |
| DEC-007 | Aprobada por Gatarsis (2026-12-18) | La ficha pública usa el concepto «muro vivo»: un mosaico de exactamente `heartGoal` corazones que se llena desde la punta, explorador por bloques derivados de `blockSize`, detalle por `?corazon=` e ilustraciones vectoriales animadas con movimiento reducido. Cuando el mosaico se completa, late en bucle. La ficha no muestra la actividad reciente; el endpoint `recent-donations` queda disponible sin consumidor público. Tipografía del sitio: Bricolage Grotesque y Manrope. |
| D-01 | Aplicada | SDD canónico en `gatarsisBack/specs/solidarity-campaigns/`. Ambos repositorios enlazan desde sus reglas. |
| D-02 | Aplicada | Prototipo aislado al build de desarrollo. |
| D-03 | Técnica de Fase 2 | Nest y PostgreSQL. Un lock por campaña serializa admisión, aplicación y asignación. Diario financiero con observaciones de conciliación verificadas y asignaciones colectivas auditables. |
| D-08 | Implementada con fixtures; validación directa pendiente | Checkout Pro solo en testing, con un POST por intención y recuperación por referencia. Correlación mediante vendedor, referencia, preferencia, orden comercial e ID de pago. Ajustar pérdidas por identidad propia y enviar solapamientos a revisión. Token de estado por bearer en la API nueva, con hasta 60 días de vigencia. |
| D-09 | Pendiente | Revisar visualmente el prototipo, validar dispositivos, copy final, medios y moderación antes de publicar. |
| D-11 | Aplicada en Fase 4 | Separar build y rutas de revisión, visibilidad de la campaña y habilitación financiera. Las rutas Angular de revisión consumen Nest local por proxy. El checkout permanece desactivado durante la revisión; las pruebas simulan el transporte de pagos. El detalle se enlaza por número histórico con `?corazon=` y el retorno consulta estado con bearer de sesión de pestaña. |
| D-12 | Aprobada | Lanzar únicamente «850 corazones, un deseo.» usando un seed idempotente. Fase 5 se limita a la operación diaria de esa campaña. El dominio y los contratos multicampaña se conservan y las interfaces avanzadas quedan pospuestas hasta que se necesiten. |
| D-13 | Aplicada en desarrollo | El panel de campañas reutiliza el shell, la autenticación y el rol administrativo. La configuración explícita `campaign-local` usa proxy local para el login y las operaciones, y reserva la navegación administrativa de campañas a esa build. La consulta por slug y los filtros del backend evitan seleccionar campañas por un ID fijo o filtrar solo una página de resultados. |
| D-15 | Aprobada por Gatarsis (2026-12-18) | Cada deploy productivo corre `npm run release:campaign`: migraciones compiladas y seed `--deploy`, que crea la campaña en borrador si falta y nunca la publica. La publicación y `CAMPAIGN_PUBLIC_ENABLED` siguen siendo pasos explícitos. A diferencia de `--production-draft`, `--deploy` no exige cobros apagados, para no bloquear deploys futuros. |
| D-14 | Preparada para lanzamiento | La build `campaign-release` incluye la ficha y el administrador protegido. El servidor separa visibilidad, receptor de pagos y admisión. Las colas de campañas productivas, de prueba y de comercio tienen namespaces diferentes. La admisión real requiere evidencia de validación directa y activación explícita. |

El [análisis original](business-rules-proposals.md) se conserva como antecedente de D-04 a D-07 y D-10. Las definiciones vigentes son DEC-001, DEC-002 y DEC-004 a DEC-007.

### Aclaración aprobada antes de Fase 3 · DEC-002 y DEC-003

La intención online recibe una cantidad entera positiva de corazones. El backend fija el importe esperado multiplicando por el unitario configurado de la campaña, ARS 1.000 para «850 corazones, un deseo.». Cualquier cobro cuyo importe verificado difiera del esperado se conserva para revisión administrativa, sin acreditación automática. Los aportes externos, los ajustes financieros y las devoluciones parciales conservan los centavos exactos en la recaudación. Desde DEC-006 el resto no forma corazones colectivos.

## DEC-008 · Mercado Pago compartido en producción

Por pedido de Gatarsis, la campaña reutiliza la aplicación actual mediante CAMPAIGN_MP_SHARED=true. Se conservan vendedor verificado, firma, URL de notificación por preferencia, referencia, conciliación y diario propios. No cambiar el webhook global ni los flujos de tienda y rifas. Sandbox sigue aislado. La pausa de cobros conserva la recepción de eventos.

## DEC-009 · Galería del mural

Adaptar a Angular el cilindro de referencia aportado por Gatarsis. Usar los casos publicados y enlazar su historia. Conservar la configuración de campaña y los flujos de pago.

## DEC-010 · Lanzamiento con validación externa diferida

Gatarsis decidió continuar sin probar el checkout directamente en sandbox. El riesgo de la primera compra queda abierto. Solo en modo compartido se admite aceptación explícita y separada de VALIDATED. Mantener las verificaciones de identidad y firma, importe, publicación y apertura. Ante inconsistencias detener nuevas preferencias y conservar el procesamiento de pagos pendientes.

## DEC-011 · Identidad automática del vendedor compartido

Gatarsis autoriza resolver el vendedor mediante GET /users/me del cliente de campaña. Solo live compartido admite omitir el ID. Si se configura sigue siendo obligatorio que coincida. Verificación diferida y cacheada por proceso para no condicionar el arranque de comercio a la red de MP. No deducir identidad a partir del token o de notificaciones.

## DEC-012 · Despliegue del mural

El dominio usa Vercel desde FranciscoLarrosa96/gatarsis main, confirmado por Gatarsis. Render ejecuta las migraciones al final del build. Reutilizar ese paso y crear el borrador con el seed idempotente de campaña. El panel requiere confirmación para publicar con la sesión ADMIN y la auditoría existente.

## DEC-013 - Mural y dedicatorias

Retirar el gato decorativo. Para la meta de 850 usar 36 filas simétricas con una única punta. Mantener el trazado dinámico para otras metas. Se eligió un máximo de 500 caracteres para la dedicatoria, sin cambiar el límite del nombre.

## DEC-014 - Galería en espiral

Reemplaza DEC-009. Adaptar InfiniteSpiral a Angular con las 13 imágenes de Cloudinary provistas para el mural. Sin correspondencia confirmada entre cada foto y una historia, enlazar al listado de casos. Sin cambios en la API.

AC-22 ampliado. Intercalar las portadas del catálogo público con las fotos de campaña. Usar el enlace individual únicamente para las portadas.

## DEC-015 - Navegación compartida

Mantener los enlaces de comercio en Corazones y reutilizar la barra inferior móvil. Adaptar el espacio entre enlaces y los iconos al ancho disponible sin alterar rutas ni operaciones de compra.

## DEC-016 - Latido del mural

Redondear la silueta y aplicar un doble latido suave al conjunto. Reservar el acento pleno para los aportes confirmados. Conservar numeración, llenado desde la punta y celebración al completar la meta.

## DEC-017 - Celebración de la meta

Dibujar sobre el mural en una capa temporal sin interacción. Comparar el progreso conocido del servidor, sin inferir aportes del retorno de pago. Mantener el latido y el texto de meta cumplida.

## DEC-018 - Celebración recurrente

Sustituye el disparo único de DEC-017. Cada visita con la meta cumplida inicia la celebración al mostrar el mural. Al ocultarse, detener el dibujo y el temporizador. Al volver, iniciar un ciclo nuevo sin acumular repeticiones.

## Dedicatorias online con moderación posterior

Mostrar el campo de nombre primero y ofrecer el anonimato con una casilla desmarcada. El texto opcional ingresado se publica al acreditar el aporte, según el aviso del formulario. Conservar los campos de autorización en el contrato y derivarlos de los datos ingresados. Solo las nuevas intenciones online con dedicatoria publicable usan el estado existente `APPROVED`. El panel sigue pudiendo ocultar dedicatorias y retirar nombres. Mantener los aportes manuales y las dedicatorias anteriores bajo sus estados vigentes.

## DEC-019 - Celebración de los hitos

Al recorrer el camino, festejar una vez por visita el último hito alcanzado y volver a festejar si el progreso del servidor cruza otro con la página abierta. Esperar a que el hito esté a la vista. Dejar escrito el último hito alcanzado junto a lo que falta para el próximo, también con movimiento reducido, que omite el salto y las partículas. La meta conserva la celebración del mural de DEC-018.

## DEC-020 - Pueblo de fondo en el hero

Reemplazar el fondo liso del hero de Corazones por las sierras de Tandil con la Piedra Movediza, dos gatos y un pueblo. Cada corazón vigente del mural principal prende una ventana, siempre la misma para cada posición, y el cielo amanece al acercarse a la meta. El dibujo es decorativo y toma el progreso del servidor. Con metas de más de 1.200 corazones, las ventanas representan la proporción alcanzada. El fondo «Pelaje» queda guardado para el futuro en `docs/ideas/fondo-pelaje/` del frontend.

## DEC-021 - Aporte manual sin casillas de autorización

Quien administra carga un aporte externo cuando ya tiene la autorización del donante. El formulario retira las casillas de anonimato, publicación y recepción. El nombre vacío equivale a un aporte anónimo y todo texto ingresado se publica. El paso de revisión muestra importe, medio, nombre y dedicatoria, y confirmar registra que el importe fue recibido. La dedicatoria manual queda `APPROVED` al registrarse, como en los aportes online.

La dedicatoria de un aporte manual se puede agregar o corregir desde su detalle, con auditoría y sin cambios en importe, corazones ni nombre. El texto de un aporte online pertenece al donante: solo se puede ocultar.

Motivo: con la casilla de publicación desmarcada, la dedicatoria se descartaba sin aviso y el panel no permitía recuperarla.
