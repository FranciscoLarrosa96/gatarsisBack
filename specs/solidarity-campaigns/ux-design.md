# Diseño de experiencia

La vista integrada de Fase 4 mantiene el diseño de la campaña y muestra datos del backend aislado. La página local indica que los pagos online están deshabilitados. El mural permite explorar posiciones, leer dedicatorias aprobadas y consultar números históricos retirados. El flujo de aporte y retorno se prueba por separado con respuestas controladas.

## Página pública

- El acceso «Corazones» aparece en el menú principal en escritorio y junto al selector de tema en el encabezado móvil. En la build de lanzamiento se muestra cuando la API devuelve la campaña publicada.

- Hero de lectura rápida con composición editorial en marfil y lila, el titular «850 corazones, un deseo.» y un retrato real configurable. Acción principal cerca del propósito y el avance, con CTA fijo en móvil si queda fuera de vista. Respetar safe areas. Usar Bricolage Grotesque y Manrope del sitio.
- Mural. Combinar silueta de avance y cuadrícula por bloques, con una sección principal hasta la meta de corazones vigentes y otra para adicionales. El bloque activo se deriva de la posición vigente. Los números históricos aparecen en los detalles y enlaces, y las URLs de los corazones retirados conservan un estado neutro. Implementado como «muro vivo» (DEC-007): mosaico canvas de exactamente `heartGoal` corazones, llenado desde la punta, que lleva al bloque tocado; bloques con mini mapa y conteo; búsqueda por número; detalle en panel lateral o tarjeta inferior en mobile. Sin colectivos ni parcial (DEC-006). Con la meta cumplida el mosaico late.
- Al elegir un corazón, presentar detalle con número, estado, dedicatoria aprobada y anonimato. La selección de uno disponible invita a donar con asignación automática. La historia explica la deuda veterinaria sin introducir cifras ni testimonios nuevos.
- Hitos con las cinco metas iniciales, estado textual y celebración al llegar a la meta una vez por transición. Sin actividad reciente en la ficha (DEC-007).
- Flujo de aporte en diálogo adaptable, que ocupa el ancho inferior en mobile, con foco inicial y retorno accesible. Selector de cantidad entera positiva, reconocimiento voluntario y resumen antes de pagar. Mostrar precio por corazón (ARS 1.000 en esta campaña) y total calculado, sin campo monetario editable. Verificación, pendiente, rechazo, cancelado, vencido y error tienen acciones recuperables. La animación de agradecimiento se reserva para confirmación. Desde la confirmación, visitar números asignados en el mural.
- Acciones externas. Compartir el enlace público por Web Share, WhatsApp y copia. Preparar placa sin nombre ni importe por defecto. Vínculo visible desde la home cuando la campaña esté publicada y metadatos públicos compatibles con rastreadores.

## Lenguaje y accesibilidad

Usar «sumar», «aportar», «donar» y «corazón». Informar destino, moneda, condiciones de excedente y significado del bruto en la página. Evitar culpa, urgencias artificiales y lenguaje comercial. El contorno, relleno, número y texto brindan señales redundantes. Validar foco, contraste, lectura con lector de pantalla, aviso de resultado, reducción de movimiento, reflow a 320 px y teclado virtual.

## Administración

Agregar un acceso operativo a «850 corazones, un deseo.» en el shell. Mostrar progreso e importes y facilitar la consulta de donaciones, el registro de aportes externos, la moderación y la conciliación. Incluir pausa, reanudación y cierre con confirmación según el efecto de cada operación. Reusar componentes, permisos y auditoría por actor. Posponer el listado multicampaña, la edición, la vista previa administrativa y la exportación hasta que sean necesarios.

## Prototipo

Solo desarrollo. Se usa la foto local de Tiky ya incluida en el proyecto como referencia y se identifican como simulados avance, dedicatorias y pagos. El flujo reproduce cantidad, reconocimiento, resumen, estados alternativos y agradecimiento con selección de corazones. La placa exportable, media final, analítica, SEO dinámico y entrada desde la home se evalúan al integrar la versión pública.
