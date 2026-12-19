# Flujo de pagos

## Fase 2 · Dominio y persistencia

1. Crear intención online por cantidad entera positiva de corazones mientras la campaña acepte aportes. Calcular el importe esperado en centavos con el unitario configurado, ARS 1.000 para esta campaña. Conservar precio, importe, moneda, admisión, vencimiento y referencia. Repetir la misma clave y cuerpo devuelve la misma intención.
2. Un servicio interno acepta evidencia de cobro verificada por un adaptador confiable. La admisión válida permanece conciliable tras meta, pausa, cierre y vencimiento local. Comparar referencia, moneda e importe con la intención persistida. Registrar cobros por importes distintos, evidencia ambigua y segundos cobros para revisión, conservando importe y origen. Esos registros no generan crédito, corazones ni remanentes.
3. Aplicar la acreditación por operación económica bajo lock de campaña. La asignación, el saldo, el movimiento y el contador de números se confirman juntos. Una pérdida que llega antes de la acreditación se indica como prerrequisito pendiente y se puede reprocesar con la misma identidad después de registrar el principal. En Fase 3 el inbox debe conservar ese evento hasta poder aplicarlo. Cambios no definitivos dejan vigente el principal.
4. Los aportes externos se registran por cualquier importe positivo válido mediante administración autenticada. Las devoluciones, pérdidas y restituciones externas confirmadas se registran con motivo, referencia y clave de idempotencia. Un reverso referencia un crédito y la restitución referencia una pérdida. Una identidad económica ya aplicada puede observarse nuevamente sin duplicar el efecto.
5. Registrar comisiones, neto y liquidaciones solo con evidencia y referencia verificable. Las observaciones sucesivas del mismo movimiento mejoran la conciliación conservando su historial; la vista vigente usa la revisión más reciente.
6. Pausa y cierre bloquean nuevas intenciones y preservan los cobros ya admitidos. Los casos de revisión son consultables en administración. La consulta de estado privada evita caché e indexación.

## Fase 3 · Checkout Pro de campañas en testing

El modo productivo preparado en Fases 6–7 reutiliza este flujo con la aplicación existente de comercio (DEC-008, CAMPAIGN_MP_SHARED=true), identificación estricta de `live_mode` y un namespace de inbox exclusivo. Para esta entrega rige la excepción explícita DEC-010 en modo compartido. El parámetro notification_url de cada preferencia apunta al receptor de campañas. El worker consulta el pago firmado por ID y descarta referencias ajenas antes de la persistencia financiera, también para contracargos. Ver [activación](release.md#3-validar-mercado-pago-y-habilitar-cobros-posteriormente).

```mermaid
flowchart TD
  A[Donante elige cantidad entera] --> B[Intención con moneda, importe y unitario persistidos]
  B --> C[Intento de crear preferencia con referencia exclusiva]
  C --> D[Checkout Pro del vendedor de prueba]
  D --> E[Webhook firmado]
  E --> F[(Inbox separado por vendedor de prueba)]
  F --> G[Worker consulta pago y orden comercial]
  H[Conciliador busca pagos por referencia] --> G
  G --> I{Moneda, importe y vínculos verificados}
  I -->|Coinciden y hay acreditación| J[(Diario, saldo y corazones en una transacción)]
  I -->|Discrepancia o segundo cobro| K[(Revisión administrativa)]
  D --> L[Retorno de navegación]
  L --> M[Consultar estado con token privado]
  J --> M
  K --> M
```

- El backend recibe una cantidad entera positiva y calcula el total sobre el unitario configurado. Para esta campaña, tres corazones se cotizan en 300.000 centavos de ARS. El checkout toma ambos valores de la intención persistida. Un cobro de 299.999, 300.001 o 400.000 centavos para esa intención queda en revisión, sin crédito ni asignación automática.
- El identificador de intención se vincula a una referencia `gatarsis-campaign-v1:<uuid>` exclusiva de campañas. Una fila duradera registra inicio, preferencia y URL. Se ejecuta un solo POST por intención. Si la respuesta es ambigua, los reintentos y el worker buscan el recurso remoto por referencia. Una coincidencia verificable permite recuperar el checkout. Con cero o varias coincidencias queda en revisión.
- Cada aplicación de checkout usa una cuenta de prueba dedicada y separada de tienda y rifas. Se consulta la identidad del vendedor y se exige su marca de prueba antes de crear preferencias. El webhook valida la firma con el SDK, usa el ID firmado y conserva un registro mínimo en el inbox. El worker consulta el recurso con el cliente de prueba y verifica `live_mode`, vendedor, referencia y la orden comercial que enlaza pago y preferencia. Las URLs de retorno son de navegación y nunca contienen el token privado.
- Cada ID de pago se conserva por vendedor aunque la atribución sea ambigua. Un segundo pago confirmado de una misma intención se conserva como revisión. El ID de webhooks deduplica entregas, mientras que los IDs de pago, devolución y contracargo identifican movimientos económicos. Llegadas tardías se aplican aunque la intención haya vencido localmente o la campaña esté pausada, cerrada o haya superado la meta.
- Inbox y polling recuperan trabajos con `SKIP LOCKED`, leases persistentes, lotes acotados y backoff. El conciliador busca por referencia durante 60 días desde la creación del checkout, incluso si la preferencia está en revisión. Mantiene el offset por intención y vuelve al inicio cuando recorre todas las páginas. Las notificaciones firmadas pueden llegar después de la ventana de búsqueda. Administración puede ver revisiones y reencolar eventos agotados.
- La fecha de actualización del pago y un lock por vendedor/pago descartan snapshots más antiguos. El estado operativo del checkout, el estado externo y el saldo económico se consultan por separado. `pending/authorized/in_process` esperan verificación; `rejected/cancelled` quedan visibles sin alterar principal. Una devolución o contracargo se proyectan solo con evidencia de pérdida.
- Las devoluciones confirmadas se verifican por ID, pago, fecha, importe exacto y suma acumulada. El crédito original y las pérdidas observadas juntas se aplican atómicamente. El contracargo requiere caso verificado, un único pago asociado y evidencia concordante de pérdida o restitución. Si se observa un posible solapamiento con una devolución, se retiene para revisión antes de hacer otra deducción.
- Las comisiones y el neto informado se guardan como observaciones del pago. La liquidación requiere evidencia de saldo liberado, que administración puede vincular al movimiento con la consulta de reportes. Se deduplica la identidad de esa evidencia. No se deducen liquidaciones a partir de la fecha prevista, el pago aprobado o una comisión estimada.

### Referencias oficiales

- [Cuentas de prueba de Checkout Pro](https://www.mercadopago.com.ar/developers/es/docs/checkout-pro-preferences/test-accounts) y [consulta de identidad y etiquetas del usuario](https://developers.mercadolibre.com.pe/consulta-usuarios). El prefijo del Access Token por sí solo no permite distinguir el vendedor de prueba.
- [Preferencias](https://www.mercadopago.com.ar/developers/es/reference/online-payments/checkout-pro-preferences/get-preference/get), [búsqueda de preferencias](https://www.mercadopago.com.ar/developers/es/reference/online-payments/checkout-pro-preferences/search-preferences/get), [pago](https://www.mercadopago.com.ar/developers/es/reference/online-payments/checkout-pro-preferences/get-payment/get) y [orden comercial](https://www.mercadopago.com.ar/developers/es/reference/online-payments/checkout-pro-preferences/merchant-orders/get-merchant-order/get). La URL de pruebas proviene de `init_point` del vendedor de prueba.
- [Notificaciones y firmas](https://www.mercadopago.com.ar/developers/en/docs/checkout-pro-preferences/additional-settings/optional-notifications), [devoluciones](https://www.mercadopago.com.ar/developers/es/reference/online-payments/checkout-pro-preferences/get-refunds/get), [contracargos](https://www.mercadopago.com.ar/developers/es/reference/online-payments/checkout-api/chargebacks/get-chargeback/get) y [reportes de liquidación](https://www.mercadopago.com.ar/developers/es/docs/reports/released-money/introduction). El reporte para cuentas de prueba puede no contener datos; validar liquidación con fixtures y evidencia administrativa controlada.

DEC-011. El primer ciclo del worker, checkout, notificación firmada o revisión administrativa resuelve el ID desde /users/me antes de usarlo. Las consultas concurrentes comparten promesa. La caché dura cinco minutos y exige la misma identidad al renovar. Un fallo devuelve 503 para esa operación y permite reintentar.
