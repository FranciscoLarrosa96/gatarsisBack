# Propuestas de reglas de negocio para campañas solidarias

**Estado — pendiente de aprobación explícita de Gatarsis.** Este documento desarrolla D-04, D-05, D-06, D-07 y D-10. Los nombres de campos y estados son candidatos para estimar el impacto. Las reglas vigentes se actualizarán en la especificación, el modelo, los contratos, las tareas y los criterios de aceptación después de la validación.

Todos los ejemplos usan la campaña inicial, una meta de 800 corazones y ARS 800.000, y un valor fijo de ARS 1.000 por corazón. Los cálculos internos se hacen en centavos enteros. La confirmación de principal, la representación visual y la liquidación son hechos distintos.

## Base verificada en Gatarsis

- El [receptor actual](../../src/payments/payments.service.ts) valida la firma, persiste notificaciones en un [inbox](../../src/payments/entities/webhook-event.entity.ts), consulta el pago al proveedor y aplica el resultado en una transacción. Los procesos programados también reconcilian. La referencia externa se interpreta como `orderId`, el código opera sobre tienda y rifa, y utiliza un estado de revisión para el pago aprobado tras liberar una reserva. Un pago ya aplicado se protege de estados posteriores en el aplicador de órdenes. Esa protección conserva el resultado de la orden y, por sí sola, deja sin resolver los reversos del nuevo dominio.
- El [servicio de devoluciones](../../src/admin/admin-refunds.service.ts) registra intención, clave de idempotencia y auditoría. Ejecuta una devolución por el importe íntegro, cierra la orden como reembolsada y, al conciliar, puede tomar el primer ID devuelto por el proveedor. El [gateway](../../src/payments/mercado-pago.gateway.ts) usa la llamada de devolución total y proyecta solo los IDs en el listado de devoluciones. [Payment](../../src/payments/entities/payment.entity.ts) e interfaces del gateway contienen el monto de la transacción, sin desglose de comisiones, liquidación o devolución acumulada en su lectura normal.
- Mercado Pago documenta la devolución parcial con importe explícito y clave de idempotencia, el listado de devoluciones y el estado de pago parcialmente reembolsado. Su documentación también describe las notificaciones de contracargo y los reportes de liquidación. La correspondencia entre esos datos y la cuenta de Gatarsis requiere validación en sandbox antes de activar las operaciones. [Crear devolución](https://www.mercadopago.com.ar/developers/es/reference/online-payments/checkout-pro-preferences/create-refund/post) · [Listar devoluciones](https://www.mercadopago.com.ar/developers/es/reference/online-payments/checkout-pro-preferences/get-refunds/get) · [Consultar pago](https://www.mercadopago.com.ar/developers/es/reference/online-payments/checkout-pro-preferences/get-payment/get) · [Notificaciones de contracargos](https://www.mercadopago.com.ar/developers/es/docs/checkout-pro-preferences/chargebacks/notifications)

## 1. Excedentes de campaña · D-04

| Alternativa | Ventaja | Desventaja |
| --- | --- | --- |
| Cerrar al llegar a 800 | Umbral rígido y mensaje de finalización sencillo. | Interrumpe aportes. Requiere reservar cupo y resolver pagos simultáneos o tardíos que igual entren. |
| Mantener abierta la campaña y continuar la numeración | Conserva aportes válidos, destino, historial y enlaces en una campaña. | Hay que comunicar el destino del excedente y distinguir la barra de meta de la recaudación real. |
| Derivar nuevos aportes a una segunda campaña | Permite otro destino con métricas independientes. | Duplica coordinación y complica los pagos en curso. Una derivación automática podría apartarse del destino que vio el donante. |

**Recomendación.** Mantener activos los aportes después de la meta mientras la campaña esté abierta. Aprobar antes del lanzamiento la leyenda que explica el destino de todo lo recaudado, incluido el excedente. La meta inicial permanece visible. Un único contador de numeración por campaña y una transacción por acreditación alcanzan para asignar los corazones. En este caso el cupo de 800 es una meta visual, así que la apertura de checkout carece de reservas de corazones.

**Ejemplo de concurrencia.** Con 798 corazones y ARS 798.000, se acreditan dos pagos simultáneos de ARS 3.000 y ARS 2.000. Si se aplica primero el de ARS 3.000, recibe #799 a #801 y el segundo recibe #802 y #803. Si el orden de aplicación es inverso, el de ARS 2.000 recibe #799 y #800, y el de ARS 3.000, #801 a #803. La recaudación final es ARS 803.000, con 803 corazones vigentes y tres por encima de la meta.

**Modelo y API.** Tomar el lock de campaña y luego el del intento/aporte en orden fijo. En la misma transacción se registran el movimiento de principal y la emisión, con unicidad de número por campaña. Mantener la política de excedentes y el destino visibles. Proponer en progreso público corazones vigentes, faltantes, unidades sobre la meta, mayor número histórico, principal vigente y excedente económico. Los excedentes se calculan contra sus metas respectivas y la respuesta administrativa añade el desglose por aportes. En cada caso se toma el máximo entre cero y la diferencia con la meta.

**Experiencia.** La vista pública puede mostrar «800 de 800 para la meta · 3 corazones por encima · ARS 803.000 aportados». La barra de corazones para la meta llega a 100%. La recaudación exacta y el excedente siguen creciendo. Los bloques posteriores a #800 continúan el mural y conservan sus números. Si hay reversos, el sufijo #801 en adelante expresa numeración histórica y el indicador de excedentes expresa el saldo vigente. Un reverso puede bajar la barra de meta. La celebración queda asociada al primer logro y el panel conserva su fecha.

**Riesgos y bordes.** Si 802 corazones vigentes bajan a 799, la meta actual vuelve a quedar a un corazón aunque haya números superiores a #800. Un aporte de ARS 800.500 de principal acumulado puede representar 800 corazones y ARS 500 de excedente económico. Si dos transacciones fallan o se reintentan al cruzar la meta, la unicidad de movimiento y la confirmación antes de publicar preservan un solo resultado. Un cambio de destino requiere revisión de negocio antes de anunciarse a donantes.

## 2. Pagos tardíos · D-07

| Alternativa | Ventaja | Desventaja |
| --- | --- | --- |
| Revisión manual para todo pago posterior a meta, pausa, cierre o vencimiento local | Da control operativo sobre cada excepción. | Atrasa aportes válidos y replica una restricción de stock que esta campaña no tiene. |
| Acreditar intentos admitidos mientras la campaña estaba abierta | Conserva el compromiso con el donante y reduce trabajo manual. | Requiere conservar referencias, separar admisión de acreditación y conciliar después del cierre. |
| Reembolso automático después de un corte | Fija un límite estricto de recepción. | Puede devolver aportes deseados, generar costos operativos y fallar si el proveedor rechaza la devolución. |

**Recomendación.** Aplicar una sola vez un pago confirmado y conciliable de un intento admitido con la campaña abierta, aunque llegue después de la meta, pausa, cierre o vencimiento local. Pausar o cerrar bloquea nuevas intenciones y la generación de una nueva preferencia por parte del donante. Una preferencia ya emitida puede seguir produciendo un evento conciliable. El vencimiento local corta la posibilidad de continuar ese checkout y conserva el vínculo para conciliar. Si el proveedor confirma que un pago se canceló y luego aparece otra evidencia, consultar los recursos actuales y revisar contradicciones reales. Para una campaña futura con límite estricto, registrar todo pago excedente en conciliación y definir por separado su acreditación o devolución.

| Situación | Resultado propuesto |
| --- | --- |
| Un intento de 3 corazones se acredita con la meta ya en 800 | Entran ARS 3.000, se asignan tres números y aumenta el excedente vigente. |
| Intención admitida antes de la pausa o el cierre, acreditación de ARS 2.000 después | Se suma a la campaña original, se asignan dos corazones y queda marcada como acreditación tardía para el administrador. |
| Checkout vencido localmente, luego aparece un pago aprobado de ARS 1.000 con referencia, moneda e importe esperados | Se registra y acredita un corazón. El estado privado avanza de vencido a confirmado según evidencia del proveedor. |
| Dos IDs de pago aprobados para una misma intención, monto distinto, referencia ambigua o moneda inesperada | Se registra el movimiento del proveedor y se abre revisión. La intención tiene una sola aplicación automática. Cualquier segundo aporte legítimo necesita resolución explícita y trazable. Los fondos en conciliación se muestran en el panel y se excluyen del progreso público hasta resolver su atribución. |

**Modelo y API.** Guardar admisión, vencimiento, referencia, primera acreditación y fecha efectiva del proveedor con el importe y la moneda esperados. Separar el estado del intento del estado de pago aplicado. La creación pública puede responder `409 CAMPAIGN_NOT_ACCEPTING_DONATIONS` tras pausa o cierre. El estado privado se consulta tras el vencimiento del checkout durante la vigencia del mecanismo de reconsulta. El panel muestra estados de revisión, fecha efectiva y motivo del caso. El cierre conserva el mural y el estado público de los aportes ya aplicados.

**Consistencia.** Reutilizar firma, inbox y reconciliación del sistema actual cuando se diseñe la integración. Distinguir la identidad del evento de la del movimiento financiero. Consultar al proveedor fuera del lock y aplicar bajo transacción con claves únicas por recurso y operación, incluidas las acreditaciones y cada reverso confirmado. Resolver la carrera entre pausa y admisión con el mismo lock de campaña. Una captura previa de un estado pendiente puede llegar después de una aprobación. Usar la versión o fecha del recurso cuando sea comparable y evidencia de operaciones para reembolsos y contracargos. Una marca de tiempo igual, ausente o contradictoria puede requerir nueva consulta o revisión. Solo una restitución verificada revierte el efecto de una pérdida aplicada. Un fallo tras el commit y antes de marcar el inbox procesado debe producir una repetición inocua.

**Experiencia, riesgos y bordes.** El donante que consulta un intento vencido ve que el checkout terminó y que su estado puede actualizarse si ya pagó. Tras acreditarse ve sus corazones, aunque la campaña esté cerrada. El administrador puede revisar expiraciones aparentes, pagos huérfanos y conciliaciones tardías. Un error del proveedor conserva el caso pendiente de evidencia. Conviene probar el cobro llegado días después, un status obsoleto, el cierre durante la creación de preferencia y la caída entre la consulta y la aplicación.

## 3. Remanentes · D-05

| Alternativa | Ventaja | Desventaja |
| --- | --- | --- |
| Guardar el resto por aporte y mostrar solo corazones individuales completos | Implementación y devoluciones más simples. Conserva el dinero exacto. | Muchos aportes chicos podrían cumplir la meta económica con un mural incompleto. |
| Agrupar remanentes con desglose de origen | Cada peso aporta al avance y el mural conserva su vínculo con el total. | Requiere guardar los tramos usados y liberar los de otros aportantes cuando un corazón colectivo pierde respaldo. |
| Mostrar fracciones por aporte | Representa visualmente cualquier importe sin combinar donaciones. | Debilita la lectura de unidades completas y complica el reconocimiento y el significado de «800 corazones». |

**Recomendación.** Representar unidades directas completas por donación y agrupar el resto en corazones colectivos claramente identificados. Si el equipo prioriza el camino más corto, guardar los remanentes por aporte sigue siendo una alternativa viable sin redondear dinero. Con agrupación, usar un registro de asignaciones en centavos por corazón colectivo. Es suficiente para auditar las unidades sin recomputar toda la campaña después de cada aporte.

| Aporte manual | Directos | Remanente aportado al grupo |
| --- | ---: | ---: |
| ARS 1.500 | 1 | ARS 500 |
| ARS 2.800 | 2 | ARS 800 |
| ARS 500 | 0 | ARS 500 |
| Total ARS 4.800 | 3 | ARS 1.800, que financian 1 colectivo y dejan ARS 800 libres |

Por ejemplo, el colectivo usa los ARS 500 del primero y ARS 500 del segundo, en orden de disponibilidad con un desempate estable. Quedan ARS 300 del segundo y ARS 500 del tercero. El progreso económico suma los ARS 4.800 desde la acreditación y el mural agrega cuatro unidades completas. El tercer aportante recibe una confirmación por ARS 500 y un mensaje de contribución al fondo colectivo.

**Modelo y API.** Guardar el movimiento completo por aporte y derivar directos como la parte entera de dividir su saldo de principal vigente por el valor unitario. El resto es elegible para el saldo colectivo. Cada asignación guarda corazón, aporte, monto exacto y relación con los movimientos que la originan o revierten. Un corazón colectivo activo tiene respaldo igual al valor unitario y un centavo tiene como máximo una asignación colectiva activa. Publicar directos, colectivos y progreso económico agregado, con etiqueta `COLLECTIVE` en el detalle del mural. Mostrar en el panel importe original y vigente, parte directa, parte agrupada y parte libre por aporte. La API pública excluye identidades y desglose de participantes del colectivo.

**Experiencia, riesgos y bordes.** Mostrar recaudación y corazones como datos distintos. ARS 0,01 se conserva íntegro. La combinación de ARS 999,99 y ARS 0,01 puede completar una unidad colectiva. Usar saldo y aritmética de centavos, ordenar las asignaciones de forma determinista y publicar solo después del commit. La referencia de un aporte manual ayuda a detectar duplicados. Una coincidencia ambigua de importe o fecha requiere revisión. La devolución puede afectar un colectivo, por lo que debe poder seguirse la deuda de respaldo hasta los aportes originales. El procedimiento se describe en D-06.

## 4. Devoluciones, contracargos y restituciones · D-06

| Alternativa | Ventaja | Desventaja |
| --- | --- | --- |
| Conservar los corazones como récord histórico de emisión | Mantiene intacta toda dedicatoria y simplifica el mural. | El contador vigente puede seguir alto aunque se haya devuelto el principal. |
| Devolver solo múltiplos del valor unitario | Facilita el cálculo de corazones individuales. | Impide reintegros por importe exacto en resoluciones de disputas y ajustes de aportes manuales. |
| Recalcular unidades completas respaldadas por el saldo vigente | Mantiene el dinero exacto y el mural vinculado al respaldo real. | Requiere registrar unidades revertidas y ajustar asignaciones colectivas afectadas. |

**Recomendación.** Aplicar cada reembolso confirmado o pérdida efectiva de contracargo por su principal exacto. Derivar los corazones directos vigentes del saldo de principal de la donación y retirar primero sus números directos más altos, preservando los más antiguos. Cada número revertido conserva su URL y una indicación neutral, sin dedicatoria pública mientras esté revertido. El panel mantiene la relación original y el motivo. Si vuelve el dinero de un contracargo mediante una restitución verificada, se pueden reactivar los mismos números directos del aporte en orden ascendente hasta el respaldo recuperado, con su historial y consentimiento vigente. Un número de otra donación conserva su identidad.

| Situación aislada | Dinero y mural propuestos |
| --- | --- |
| ARS 5.000 y cinco corazones #101 a #105, devolución confirmada de ARS 2.000 | ARS 3.000 vigentes. Siguen activos #101 a #103 y quedan revertidos #104 y #105. |
| Mismo aporte, devolución de ARS 1.250 | ARS 3.750 vigentes, tres corazones directos y ARS 750 que pueden respaldar un colectivo. El cargo devuelto se registra por ARS 1.250 exactos. |
| ARS 5.000 con devolución por todo el saldo disponible del aporte | Saldo vigente cero y retiro de sus unidades directas. Se liberan sus asignaciones colectivas afectadas aplicando la regla de respaldo. |
| Contracargo abierto sobre ARS 5.000, luego pérdida efectiva de ARS 5.000 | El reclamo abierto queda en seguimiento. Una retención temporal afecta la disponibilidad conciliada si está acreditada por el proveedor. La pérdida confirmada retira el principal y los cinco corazones vigentes si seguían respaldados. Si la pérdida se revierte y los ARS 5.000 se restituyen, la restitución es un nuevo movimiento y se recupera el respaldo. |

**Reversión de colectivos.** Recalcular el remanente del aporte después del movimiento. Si disminuye, consumir primero su remanente libre. Cuando falte respaldo, desvincular solo los colectivos afectados por ese aporte, empezando por el número colectivo más alto que usó sus fondos y siguiendo hasta liberar suficiente respaldo. Marcar como revertidos los colectivos desvinculados y devolver las asignaciones al saldo de sus orígenes. El saldo del donante ajustado incorpora la pérdida exacta y los demás aportantes conservan su remanente. Dentro de la misma transacción, agrupar de nuevo el saldo libre que complete otra unidad usando números nuevos para las nuevas agrupaciones.

Si en el ejemplo de D-05 se devuelve íntegramente el aporte de ARS 1.500, se retiran su corazón directo y el colectivo que usó sus ARS 500. Los otros dos aportantes conservan ARS 800 y ARS 500 de remanente. Se forma un nuevo colectivo de ARS 1.000 y quedan ARS 300 libres. La campaña queda con ARS 3.300 vigentes y tres corazones activos. El nuevo colectivo registra su propia composición y el anterior mantiene su URL histórica.

**Modelo y API.** El principal original queda inmutable. Representar devoluciones, pérdidas y restituciones como movimientos separados con ID interno, fuente, ID externo verificable, importe, moneda, referencia al aporte o pago, vínculo al movimiento rectificado, fecha efectiva, estado, actor y motivo según el origen. Mantener un historial de aplicación y reversión por número. El estado privado puede mostrar importe original, importe devuelto, saldo y números vigentes, con estado de devolución parcial o total. El recurso público del corazón revertido conserva número y estado neutral. La vista administrativa puede recibir un importe en centavos con motivo e idempotencia, listar el historial y mostrar ajustes en disputa, pendientes o confirmados. Los IDs del proveedor y las observaciones internas permanecen en vistas administrativas.

**Consistencia y riesgos.** Reservar saldo reembolsable para solicitudes pendientes internas y rechazar dos solicitudes concurrentes que excedan el saldo confirmado, retomando el resultado si coinciden clave, recurso y contenido. Cambiar el progreso al confirmar el movimiento o la pérdida efectiva. La intención, el evento y el reporte pueden referirse a la misma devolución, así que se concilian por identidad y efecto económico en vez de sumar cada observación. Si el proveedor devuelve un saldo acumulado y faltan los movimientos, verificar el desglose o el delta reconciliado antes de aplicar. Un contracargo superpuesto con una devolución previa solo afecta el principal que realmente se pierde y que todavía está vigente. Registrar y revisar cualquier débito extra en liquidación sin deducirlo dos veces del principal.

El listado remoto necesita monto, estado e identidad del reembolso. Un primer ID extranjero o un timeout por sí solos resultan insuficientes para conciliar devoluciones múltiples. Si el proveedor acepta una devolución y la aplicación falla, recuperar la operación existente antes de intentar otro cargo o devolución. Si un pago se conoce por primera vez ya parcialmente revertido, conservar ambos movimientos verificados y publicar el saldo consistente en una sola transacción. Reutilizar los patrones de idempotencia y auditoría de Gatarsis con un aplicador propio para campañas, dado que el actual marca una orden completamente reembolsada. [Crear reembolso](https://www.mercadopago.com.ar/developers/es/reference/online-payments/checkout-pro-preferences/create-refund/post) · [Obtener lista de reembolsos](https://www.mercadopago.com.ar/developers/es/reference/online-payments/checkout-pro-preferences/get-refunds/get) · [Consultar pago](https://www.mercadopago.com.ar/developers/es/reference/online-payments/checkout-pro-preferences/get-payment/get)

**Experiencia y bordes.** El donante ve la devolución exacta y los corazones que permanecen activos. Una URL histórica muestra «Este corazón ya no está activo» sin exponer la causa financiera. El administrador ve toda la secuencia desde la solicitud hasta la conciliación. Probar dos devoluciones pequeñas acumuladas, devolución por un centavo, devolución parcial seguida por devolución del saldo, reclamo que se resuelve sin pérdida, contracargo con devolución previa, restitución y ajuste de un aporte manual sin duplicar dinero.

## 5. Recaudación bruta, neta y comisiones · D-10

| Alternativa | Ventaja | Desventaja |
| --- | --- | --- |
| Meta pública por monto histórico aportado | Se entiende al momento de pagar y conserva todos los aportes iniciales. | Los reembolsos y contracargos quedarían fuera del indicador principal, aun si reducen lo destinado a la causa. |
| Meta por principal confirmado vigente y neto conciliado en administración | Vincula cada corazón a lo aportado y refleja reversos confirmados sin depender del calendario de liquidaciones. | Exige explicar comisiones y diferencias con la disponibilidad real. |
| Meta por neto efectivamente liberado | Mide los fondos disponibles según la liquidación. | El avance demora y el aporte de ARS 1.000 puede sumar menos de un corazón si tiene comisiones. Los momentos de pago y de reconocimiento quedan acoplados. |

**Recomendación.** Para la primera campaña, fijar la meta pública en **ARS 800.000 de principal aportado confirmado y vigente**, sujeto a validación de Gatarsis. Rotular el importe como «Aportes confirmados, descontadas las devoluciones y los contracargos aplicados, antes de comisiones y retenciones». Mostrar el destino de la campaña y el de los excedentes. Si la intención institucional es disponer de ARS 800.000 líquidos para la deuda, comunicar una meta neta separada y usar otra medición con conciliación. El valor de cada corazón debe seguir siendo comprensible desde el inicio.

| Magnitud | Regla propuesta |
| --- | --- |
| Bruto aportado histórico | Suma de principal original confirmado y atribuido a la campaña. |
| Aportes confirmados vigentes | Bruto histórico menos principal devuelto o perdido por contracargo confirmado, más restituciones verificadas de principal. Las correcciones manuales usan movimientos auditables del mismo tipo económico. Esta magnitud alimenta la meta pública. |
| Comisiones y otros descuentos | Componentes registrados en centavos según fuente verificable. Distinguir comisión, devolución de comisión, impuestos/retenciones y otros ajustes. La comisión desconocida se representa como dato ausente. Si se conoce cero, guardar cero. |
| Neto liquidado conocido | Créditos menos débitos liberados y conciliados que corresponden a la campaña, más aportes por otros medios que ya fueron recibidos y comprobados. Mostrar fecha de corte y qué parte está conciliada. Una transferencia de Mercado Pago al banco mueve el mismo dinero y queda fuera del cómputo de aportes y neto de campaña. |

**Ejemplo.** Un pago confirmado de ARS 5.000 suma cinco corazones y ARS 5.000 a la meta pública. Si el reporte verifica una comisión de ARS 250 y acredita ARS 4.750, el panel muestra esos dos importes. Si posteriormente se confirman y liquidan una devolución de ARS 2.000 y un débito de ese mismo importe, el histórico queda en ARS 5.000, el vigente en ARS 3.000 con tres corazones y el neto conocido en ARS 2.750, suponiendo que el reporte no informa otros movimientos ni devolución de comisión. Si hay un segundo aporte de ARS 1.000 confirmado y su liquidación sigue pendiente, el público ve ARS 4.000 vigentes y cuatro corazones, mientras el panel indica ARS 2.750 de neto conocido y una liquidación pendiente.

**Modelo y API.** Separar el movimiento de principal del hecho de conciliación de fondos. Guardar fuente, fecha, identidad externa o referencia verificable de la fila, moneda, importe con signo y vínculo al movimiento de campaña. Conservar el desglose de comisiones y retenciones que confirme la fuente. El progreso público necesita principal vigente, meta, moneda y base de cálculo, con los conteos independientes. El panel puede ofrecer bruto histórico, vigente, devoluciones, contracargos, restituciones, comisiones conocidas, neto liquidado conocido, cantidad de aportes y movimientos pendientes de conciliar y fecha de última conciliación. Un neto sin evidencia se muestra como pendiente. Una cobertura parcial se presenta como parcial, incluso si el total conocido del subconjunto es cero.

**Experiencia, riesgos y bordes.** El donante ve el monto que aporta, el valor de cada corazón, la meta y la definición del avance. El administrador ve los costos reales, retenciones, débitos, ajustes, estado de liquidación y referencias de conciliación. Las comisiones varían según el medio y los ajustes pueden llegar más tarde. Una fila ya conciliada puede reaparecer en otro reporte, así que debe tener una identidad estable de conciliación. Conciliar los movimientos de transacciones y de dinero liberado según lo que representa cada reporte, sin sumar dos perspectivas de la misma operación. Revisar liquidaciones agrupadas, saldo retenido, devoluciones de comisiones, pagos fuera de moneda y diferencia entre saldo del proveedor y depósitos bancarios. Los reportes de Mercado Pago distinguen el efecto de las transacciones sobre el saldo y las entradas o salidas de dinero liberado. [Reporte de transacciones](https://www.mercadopago.com.ar/developers/es/docs/reports/account-money/how-to-use) · [Campos del reporte de liquidaciones](https://www.mercadopago.com.ar/developers/es/docs/reports/released-money/report-fields)

## Validaciones para registrar

| Decisión | Aprobación solicitada |
| --- | --- |
| D-04 · Excedentes | Mantener abierta la campaña al llegar a la meta y confirmar el destino de lo recaudado por encima del objetivo. |
| D-07 · Pagos tardíos | Acreditar intentos válidos previamente admitidos después de meta, pausa, cierre o vencimiento local. Confirmar la política de revisión para atribución ambigua o pagos múltiples. |
| D-05 · Remanentes | Agrupar remanentes con trazabilidad por centavo y reconocimiento colectivo sin atribución individual pública. |
| D-06 · Reversos | Retirar los números directos más altos cuando cae el respaldo, conservar URLs, permitir restituciones verificadas y reagrupar solo los colectivos afectados. |
| D-10 · Medición | Confirmar si ARS 800.000 expresa principal vigente antes de comisiones o dinero liquidado. Acordar los datos públicos y la cobertura de conciliación administrativa. |

Con la aprobación expresa de esas reglas se actualizan en conjunto [especificación](spec.md), [decisiones](decisions.md), [modelo](data-model.md), [contrato](api-contract.md), [flujo de pagos](payment-flow.md), [tareas](tasks.md) y [pruebas](testing.md). La factibilidad de reintegros parciales por método, cobros duplicados por intento, reportes disponibles y contracargos se valida en sandbox en la fase de integración.
