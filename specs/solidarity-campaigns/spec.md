# Especificación de producto

La campaña inicial «850 corazones, un deseo.» busca reducir la deuda veterinaria de Gatarsis. Su meta pública definitiva es ARS 850.000 de aportes confirmados vigentes antes de comisiones, equivalentes a 850 corazones de ARS 1.000. La meta interna independiente es ARS 800.000 netos efectivamente liquidados. La URL pública es `/corazones`.

El alcance inicial del producto es el lanzamiento de esta campaña. Su configuración aprobada se inicializa por seed. El backend conserva el soporte para múltiples campañas y las operaciones de administración existentes. Las interfaces de creación, personalización y gestión de varias campañas quedan pospuestas hasta que exista una necesidad concreta.

## Experiencia pública

- Hero con causa, objetivo, recaudación bruta confirmada ajustada por reversos, corazones completados y restantes, porcentaje y «Quiero sumar mi corazón». Home enlaza a la campaña activa publicada.
- Historia editable con destino de los fondos e impacto documentado. Lenguaje solidario y fotografías reales autorizadas. La ficha no publica actividad reciente (DEC-007). Los importes de ejemplo pertenecen al prototipo de desarrollo.
- Vista global del mural y exploración por bloques derivados de la configuración. Los estados disponible, donado, con dedicatoria y revertido cuentan con señales de texto o forma. Los corazones se asignan automáticamente al acreditar. Animación reciente breve con alternativa de movimiento reducido. El mosaico de 850 conserva una punta única y lóbulos simétricos. El latido decorativo respeta movimiento reducido y no enciende lugares disponibles.
- Donación online sin cuenta por cantidades enteras positivas de corazones, con 1 unidad inicial, accesos de 1/3/5/10 y selector de cantidad. Mostrar el total como importe calculado, sin campo monetario editable. Nombre o apodo visible por defecto como campo opcional, con casilla de anonimato desmarcada. La dedicatoria es opcional, en texto plano y de hasta 500 caracteres. El formulario informa que el contenido ingresado se publica en el mural al acreditarse el aporte online. El panel permite ocultar dedicatorias y retirar nombres.
- Resumen con cantidad, unitario, total, perfil público y medio de pago. Contacto privado solo si el proveedor lo requiere. Retorno con verificación, pendiente, rechazo, cancelación, vencimiento, error recuperable o resultado confirmado por el backend.
- Agradecimiento confirmado con cantidad, importe, números, vínculo al mural y compartir. Web Share, WhatsApp y copia como opciones. Placas opcionales de 1080×1920 y 1080×1350 y Open Graph configurable. Por defecto se comparte el enlace público sin datos individuales.
- Hitos derivados de 1/8, 1/4, 1/2, 3/4 y el total de la meta, redondeados al corazón entero superior. Para esta campaña corresponden a 107, 213, 425, 638 y 850. Avance verificable. Con la meta alcanzada o superada, lanzar corazones y confeti violeta al ver el mosaico y cada 10 segundos mientras siga visible. Pausar si se oculta la pestaña o el mural. Respetar movimiento reducido.
- Compatible con teclado, tecnología de asistencia, móvil y escritorio. Conexiones lentas y errores tienen feedback, reintentos y estados vacíos. SEO prepara canonical y Open Graph de campañas públicas y excluye borradores, privadas y comprobantes de indexación.

## Operación y reglas

- En Fase 5, el panel opera «850 corazones, un deseo.» y ofrece progreso, registro de aportes manuales, consulta de donaciones, moderación, conciliación y controles de pausa, reanudación y cierre. Alcanzar las metas y seguir recibiendo aportes son estados independientes. Todo excedente de esta campaña reduce la deuda veterinaria. El soporte backend de configuración y publicación se conserva.
- El mural principal muestra los primeros 850 corazones vigentes en orden de numeración y la sección adicional los siguientes. La posición se deriva del conjunto vigente. Los números históricos conservan su URL y estado.
- Los intentos admitidos durante la campaña abierta se concilian después de pausa, cierre o vencimiento local. Los cobros reales ambiguos quedan registrados en revisión.
- Para «850 corazones, un deseo.», cada corazón online vale ARS 1.000 (100.000 centavos). El backend calcula y conserva el importe esperado de la intención a partir de la cantidad y el precio unitario de la campaña. Si el importe verificado del cobro difiere del esperado, registrar el cobro para revisión administrativa, sin acreditación automática ni cambios en el mural o el progreso económico.
- El panel inicial muestra el objetivo, el progreso, las donaciones y la información de conciliación que requiere la operación. Gráficos avanzados, segmentación y exportación quedan fuera del alcance inicial.
- Los aportes externos aceptan importes exactos positivos con medio, fecha y referencia opcional. Los aportes externos, los ajustes financieros y las devoluciones parciales pueden dejar un resto menor al valor de un corazón. Ese resto suma a la recaudación pero no forma corazones (DEC-006).
- El backend determina importes exactos en centavos y confirma con el proveedor o un administrador autorizado. La moderación cambia visibilidad, independiente de acreditación. Los fondos y corazones se ajustan al revertir pagos con trazabilidad y numeración estable.
- Analítica condicionada a infraestructura autorizada. Eventos propuestos para visita, inicio, selección, checkout, confirmación, compartir e hitos. Excluir datos personales. Sin comprobantes fiscales hasta que exista base institucional y legal validada.

## Criterios de aceptación

| ID | Evidencia esperada |
| --- | --- |
| AC-01 | En móvil se entiende la causa, monto y progreso, y se encuentra la acción principal. |
| AC-02 | El donante online elige una cantidad entera positiva, sin registro ni campo de importe libre. El backend rechaza cantidades fraccionarias o no positivas y campos monetarios enviados por el cliente. Calcula el total a partir del precio unitario guardado. En esta campaña, 3 corazones equivalen a ARS 3.000 (300.000 centavos). |
| AC-03 | Nombre y mensaje opcionales, con anonimato a elección. No hay casillas de publicación. Los datos ingresados se muestran al acreditarse el aporte online; el anonimato excluye el nombre pero permite una dedicatoria. El panel puede ocultar la dedicatoria y retirar el nombre. |
| AC-04 | Pago pendiente, inválido, rechazado o retorno sin confirmar dejan mural y bruto acreditado sin cambios. |
| AC-05 | Tras acreditar, mural y bruto se actualizan una vez incluso ante concurrencia, reintentos y webhooks fuera de orden. |
| AC-06 | Agradecimiento confirmado muestra importe, cantidad y enlaces a corazones, y permite compartir sin datos privados. |
| AC-07 | Admin registra y confirma aportes externos reconciliables, con remanentes y correcciones auditables. |
| AC-08 | Un operador autorizado puede consultar el progreso y las donaciones de la campaña inicial, registrar aportes manuales, moderar, conciliar y pausar, reanudar o cerrar la campaña. Las operaciones sensibles se registran en auditoría. |
| AC-09 | Reversiones ajustan el avance y preservan numeración; excedentes y pagos válidos tardíos quedan contabilizados. |
| AC-10 | El backend conserva la capacidad de operar campañas con distintas metas y contenido. El seed inicializa `corazones` con 850 corazones. Si existe con la configuración original de 800 y ARS 1.000 por corazón, el seed ajusta la meta pública y el título original de forma idempotente, preservando el historial financiero y el resto de su configuración. |
| AC-11 | Privacidad, accesibilidad, responsive, rendimiento y SEO se verifican según [pruebas](testing.md). |
| AC-12 | Tienda, adopciones y rifa conservan su comportamiento; otro agente puede continuar desde esta carpeta. La navegación conserva los mismos destinos en Corazones, sin cortes de texto en escritorio ni superposición con la barra móvil. |
| AC-13 | Con 850 alcanzados, una devolución de ARS 3.000 deja 847 activos. Una acreditación de ARS 3.000 emite 851 a 853, vuelve a 850 activos y mantiene cero adicionales. Los números 848 a 850 continúan consultables como retirados. |
| AC-14 | Tres aportes externos de ARS 1.500, ARS 2.800 y ARS 500 suman ARS 4.800 de recaudación y generan tres corazones directos, sin colectivos ni parcial. Los ajustes financieros y las devoluciones parciales conservan los centavos exactos y retiran o restituyen solo directos del aporte afectado. |
| AC-15 | La meta pública usa principal vigente y la interna usa liquidaciones verificadas. El panel distingue bruto, pérdidas, comisiones, neto y pendientes con valores desconocidos explícitos. |
| AC-16 | Si un cobro online verificado tiene un importe inferior o superior al esperado, incluso si equivale a otro número entero de corazones, queda registrado para revisión administrativa. El saldo de la donación, el progreso económico público y la asignación de corazones permanecen intactos. |
| AC-17 | En revisión local, la página muestra configuración, recaudación vigente, mural e historial de la API de campañas. Una falla HTTP se informa con un reintento y no se reemplaza por datos ficticios. Al estar deshabilitado el checkout, la interacción pública no inicia intenciones ni preferencias. La ruta de revisión y sus enlaces quedan fuera de la build productiva. |
| AC-18 | Las pruebas del frontend verifican selección de cantidades enteras, reintentos idempotentes y retorno con bearer privado. Los parámetros de retorno no acreditan. El agradecimiento depende del estado confirmado en la respuesta autorizada y sus enlaces exponen únicamente números históricos públicos. |
| AC-19 | El operador autenticado registra un aporte externo por centavos, revisa la recepción antes de confirmar y comprueba el resultado en el detalle, el progreso y el mural. Un reintento del mismo envío conserva la clave. |
| AC-20 | El operador consulta donaciones filtradas en servidor y sus movimientos e historial. Puede moderar contenido autorizado, retirar el nombre, registrar evidencia de conciliación o ajustes externos y controlar el estado operativo. Estas acciones usan el rol administrativo existente y conservan la trazabilidad del backend. |
| AC-21 | Con MP compartido activo, cada preferencia de corazones usa las credenciales existentes y su URL de campaña. Solo una referencia de campaña verificada puede producir un registro financiero de campaña. Una notificación de pedido ajeno no genera observación ni crédito. La pausa permite conciliar pagos previos. |
| AC-22 | La causa muestra las 13 fotos de Gatarsis y las portadas de todos los casos publicados en una espiral ascendente continua a color, con pausa al pasar el mouse, controles táctiles, teclado y movimiento reducido. Cada portada enlaza a su historia y las demás fotos al listado de casos. |
| AC-23 | Sin validación directa solo se permite preparar live en modo compartido con aceptación expresa del riesgo. La apertura sigue separada y exige publicación. El modo dedicado mantiene su regla de validación. |
| AC-24 | Con credenciales compartidas y sin ID, verificar el vendedor real antes de crear preferencias o procesar eventos. Rechazar respuestas inválidas, vendedor de prueba o cambios de identidad. Reintentar una consulta fallida. Mantener ID obligatorio en sandbox y dedicado. |
| AC-25 | Un administrador puede publicar el borrador desde el panel tras confirmar la acción. La publicación no cambia la configuración de cobros. |

## Ajuste visual del mural de 850

El mosaico no muestra el gato decorativo. Cada fila es simétrica y la punta tiene una sola posición. La dedicatoria admite 500 caracteres en aportes públicos y manuales.

### AC-26 · Pueblo del hero

El fondo muestra tantas ventanas encendidas como corazones vigentes hasta la meta. Abrir un corazón del mural principal destaca su ventana. Los textos del hero conservan contraste suficiente en claro, oscuro y con la meta cumplida. La animación se detiene fuera de pantalla y con movimiento reducido el paisaje aparece completo y quieto. El fondo no recibe foco ni se anuncia a lectores de pantalla.

### AC-27 · Dedicatoria de un aporte manual

Desde el detalle de un aporte manual se puede agregar o corregir la dedicatoria. Al guardar queda aprobada y visible en los corazones vigentes. El importe, los corazones y el nombre no cambian, y la acción queda auditada sin el texto. Los aportes online no ofrecen esta opción.

### AC-28 · Registro manual sin casillas

El formulario de aporte externo no tiene casillas de autorización. Sin nombre, el aporte es anónimo. El nombre y la dedicatoria ingresados se publican al confirmar. Antes de confirmar se muestran importe, medio, nombre y dedicatoria.
