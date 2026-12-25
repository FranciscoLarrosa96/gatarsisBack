# Tareas

Marcá una tarea únicamente después de verificar su entrega. Registrá resultados en [estado](implementation-status.md).

## Fases 0 y 1

- [x] F0 Discovery, SDD e índice entre repositorios.
- [x] F1 Hero, mural y flujo simulado de desarrollo. Pruebas de aislamiento, interacciones y siete anchos en Chromium.
- [ ] Revisión visual de Gatarsis y QA en dispositivos móviles reales.

## Fase 2

- [x] Registrar DEC-001 a DEC-005 y sincronizar especificación, modelo, API, flujo y matriz de aceptación.
- [x] Entidades, relaciones y migración probada en PostgreSQL aislado.
- [x] Admisión, estados, diario, acreditación, reversión, conciliación y asignación transaccional.
- [x] Endpoints públicos y administrativos, permisos, DTOs y proyecciones seguras.
- [x] Pruebas unitarias, integración en PostgreSQL, concurrencia, idempotencia y regresión DEC-004.

## Fase 3

- [x] F3 Investigar las cinco pruebas de webhook existentes y documentar la causa, riesgos y propuesta de resolución en el plan de testing.
- [x] F3 Implementar y verificar con fixtures el checkout, la correlación por vendedor/pago/preferencia, el inbox, el polling y la aplicación transaccional de los movimientos. Comparar la regresión E2E con la línea base.
- [ ] F3 Validación directa diferida por Gatarsis. Confirmar vendedor, preferencia, notificaciones, recuperación, devoluciones, contracargos y conciliación contra Mercado Pago de pruebas según las capacidades disponibles.
- [ ] F3 Confirmar en sandbox AC-02 y AC-16, incluyendo checkout de varias unidades por precio persistido y trazabilidad de un cobro discrepante cuando el escenario sea reproducible. Pendiente hasta retomar pruebas con el proveedor.

## Fase 4 · Integración frontend

- [x] Preparar [alcance, dependencias y criterios de verificación](plan.md#preparación-de-fase-4) a partir de las rutas y contratos actuales.
- [x] Conectar Angular a la API de campañas en desarrollo aislado. Renderizar configuración, progreso, mural, historial y actividad con estados de carga, vacío, error y reintento.
- [x] Conectar compartir, entrada desde home y metadatos SEO al estado de publicación. Verificar que el prototipo de desarrollo y los estados privados queden fuera de la indexación.
- [x] Integrar selección por cantidad y preparar checkout y retorno mediante el contrato de pruebas, con control separado de disponibilidad. Verificar reintentos, bearer privado y estados del backend en pruebas automatizadas.
- [x] Verificar integración navegador → Nest → PostgreSQL aislado y regresión de Angular. Comprobar que con checkout deshabilitado la interfaz no envíe solicitudes de intención o checkout y que la build productiva excluya fixtures.
- [x] Inicializar la campaña de lanzamiento por seed idempotente, verificar que preserve una base con aportes existentes y restaurar el proxy del servidor Angular local.
- [x] Aplicar la meta pública definitiva de 850 corazones a la campaña local y al seed, sincronizar el título y los criterios de aceptación, y conservar el historial existente.

## Fase 4b · Muro vivo (DEC-006 y DEC-007)

- [x] Eliminar corazones colectivos y parcial del backend, del contrato público, del historial administrativo y del frontend. Reescribir AC-14 en E2E.
- [x] Integrar en Angular el muro vivo: mosaico de `heartGoal` unidades, latido al completar, explorador por bloques de `blockSize`, búsqueda por número, panel de aporte lateral y retorno con corazón que late. Quitar la actividad reciente de la ficha.
- [x] Ilustraciones vectoriales animadas con alternativa de movimiento reducido. Corregir el rango `opsz` de Bricolage Grotesque en `src/index.html`, que impedía cargarla.
- [x] Crear la campaña automáticamente en cada deploy (D-15): `npm run release:campaign` verificado dos veces con `NODE_ENV=production` sobre una base nueva, la segunda con cobros habilitados, sin duplicar ni publicar.
- [ ] Comprobar que el hook de migraciones de Render inicializa el borrador de corazones.
- [ ] Revisión visual de Gatarsis y QA en dispositivos físicos del muro vivo.
- [x] Investigar las fallas históricas de campaign-sandbox-payments. Se reprodujeron colisiones al repetir sobre una base usada. Ver evidencia DEC-008.

## Fases 5 a 7

- [x] F5 Preparar una sola vista operativa para `corazones`: progreso, aportes manuales, donaciones, moderación, conciliación y pausa, reanudación y cierre, con permisos y auditoría existentes.
- [x] F5 Verificar el panel en Chromium con API real y base aislada. Registrar aportes, comprobar la dedicatoria en el mural, conciliar evidencia externa y confirmar el bloqueo del checkout local.
- [ ] Pospuesto. Evaluar creación, personalización y administración de múltiples campañas, gráficos avanzados y exportación cuando haya una necesidad operativa.
- [x] F6 Verificar controles de pagos, aislamiento de webhooks, contratos, regresión automatizada y navegación por teclado contra la build de release en entorno aislado.
- [x] F7 Preparar y ensayar localmente la build, el arranque compilado, el seed, las migraciones y la reversión protegida. Documentar los pasos de activación.
- [ ] Validar dispositivos físicos, revisar accesibilidad con lector de pantalla y aprobar la presentación pública.
- [ ] DEC-010 difiere sandbox. Controlar y registrar la primera conciliación online.
- [ ] Desplegar y activar en producción con autorización.

## DEC-008 · Salida con MP compartido

- [x] Implementar AC-21, verificar aislamiento, preparar el despliegue y documentar la reversión.

## DEC-009 · Galería

- [x] Implementar y comprobar AC-22 en escritorio y móvil.

## DEC-011

- [x] Verificar AC-24 y AC-25 con frontend 14cbe67.
- [x] Obtener respaldo recuperable antes del push a main. Restauración local verificada el 19/12/2026.

## DEC-013 - Mural y dedicatorias

- [x] Retirar el gato, verificar simetría y 850 posiciones únicas.
- [x] Ampliar dedicatorias en formulario, API y persistencia. Probar los límites 500 y 501.
- [ ] Aplicar la migración en producción tras verificar el respaldo y reanudar el despliegue.

## DEC-014 - Espiral

- [x] AC-22. Reemplazar el cilindro y verificar las 13 fotos, pausa y navegación circular.
- [x] AC-22. Mostrar las fotos en sus colores originales.
- [x] AC-22. Intercalar todas las portadas públicas y verificar sus enlaces.

## DEC-015 - Navegación

- [x] AC-12. Verificar destinos compartidos y ajuste de la navegación móvil y de escritorio al abrir Corazones.

## DEC-016 - Latido del mural

- [x] Redondear el mosaico y verificar simetría, latido y movimiento reducido.

- [x] Suavizar la apertura y el cierre del formulario de aporte y probar Escape, fondo y movimiento reducido.

- [x] Revisar el mural ocupado, dedicatorias y anonimato en simulación local y corregir el ancla del bloque.

- [x] DEC-017. Verificar la explosión al llegar a la meta y la alternativa con movimiento reducido.

- [x] DEC-018. Repetir la celebración cada 10 segundos con la meta cumplida y pausar fuera de pantalla.

- [x] Destacar el agradecimiento de meta cumplida y conservar el aviso de excedentes.

## Reconocimiento del aporte online

- [x] Revisar el formulario y la simulación con nombre, anonimato y dedicatoria sin casillas de publicación.
- [x] Verificar visibilidad al acreditar el pago, moderación posterior y compatibilidad con los aportes existentes.
- [x] Publicar los dos componentes, verificar el formulario en producción y registrar [v1.1.0](CHANGELOG.md).

## DEC-019 - Celebración de los hitos

- [x] Festejar el último hito alcanzado en `campaign-road.component.ts` y dejarlo escrito en el camino.
- [x] Revisión visual de Gatarsis y publicación del frontend, [v1.1.1](CHANGELOG.md).

## DEC-020 - Pueblo de fondo en el hero

- [x] AC-26 · Implementar `campaign-town.component.ts` y verificar ventanas, contraste, celular y movimiento reducido.
- [x] Revisión visual de Gatarsis.
- [ ] Probar en celulares reales.
- [x] Publicar el frontend y registrar [v1.2.0](CHANGELOG.md).

## DEC-021 - Aporte manual sin casillas de autorización

- [x] AC-27 · Agregar o corregir la dedicatoria de un aporte manual desde el panel.
- [x] AC-28 · Registrar un aporte manual sin casillas y publicar el nombre y la dedicatoria ingresados.
- [ ] Publicar primero el backend y después el frontend, y registrar la versión en el [CHANGELOG](CHANGELOG.md).
