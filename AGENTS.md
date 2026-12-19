# Instrucciones para agentes

## Spec-Driven Development

- Antes de implementar una funcionalidad, consultá su especificación y documentación técnica, verificá `implementation-status.md` y revisá las tareas pendientes en `tasks.md`. Si falta una especificación, documentá el alcance y los criterios de aceptación con el nivel de detalle que requiera el cambio.
- Registrá las decisiones arquitectónicas y de negocio relevantes en `decisions.md`. Cuando cambien los requisitos, actualizá la especificación, los criterios afectados y el contrato aplicable junto con el cambio.
- Mantené sincronizados el contrato de API, los DTO del backend, los tipos y adaptadores del frontend y sus pruebas. Para cambios coordinados, enlazá la revisión del otro repositorio y anotá el orden de entrega si importa. Conservá compatibilidad durante el despliegue o acordá una transición antes de cambiar el contrato.
- Marcá una tarea como completada solo tras implementarla y verificarla. Una funcionalidad se considera terminada al cumplir sus criterios de aceptación y registrar la evidencia.
- Al cerrar cada fase, actualizá los documentos afectados, `tasks.md` e `implementation-status.md`. Dejá implementaciones, verificaciones, pendientes, decisiones abiertas y el próximo paso en el repositorio para que otro agente pueda continuar desde ahí.

### Documentación compartida

Las especificaciones que cruzan frontend y backend se mantienen en `specs/<funcionalidad>/` en este repositorio. El frontend enlaza a esa carpeta desde su índice de documentación. Mantené una sola copia de la especificación, el estado, las tareas y el contrato. Si solo tenés este checkout, registrá la parte pendiente del otro repositorio en el estado canónico.

- [Campañas solidarias](specs/solidarity-campaigns/README.md)
