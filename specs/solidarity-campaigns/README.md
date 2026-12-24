# Campañas solidarias

Especificación compartida por el backend `gatarsisBack` y el frontend `rescatadosTandil`. Antes de retomar el trabajo, leé el [estado](implementation-status.md), las [tareas](tasks.md) y la [especificación](spec.md).

| Documento | Qué resuelve |
| --- | --- |
| [Historial de versiones](CHANGELOG.md) | Cambios, commits de ambos repositorios, pruebas y reversión |
| [Discovery](discovery.md) | Arquitectura verificada, reutilización y brechas |
| [Plan](plan.md) | Fases, dependencias, entrega y reversión |
| [Modelo de datos](data-model.md) | Persistencia, dinero y asignación de corazones |
| [Contrato API](api-contract.md) | Frontera pública, administración y compatibilidad |
| [Diseño UX](ux-design.md) | Página pública, mural, donación y administración |
| [Pagos](payment-flow.md) | Checkout, acreditación, conciliación y reversión |
| [Decisiones](decisions.md) | Acuerdos, propuestas y validaciones pendientes |
| [Propuestas de reglas de negocio](business-rules-proposals.md) | Antecedente histórico de las cinco decisiones aprobadas |
| [Pruebas](testing.md) | Cobertura, comandos y condiciones de lanzamiento |
| [Despliegue y activación](release.md) | Build optativa, Render, Pages, controles de pagos y reversión |

Actualizá esta carpeta para cambios que afecten a ambos repositorios. El contrato y el flujo describen el dominio y el checkout de pruebas conforme a DEC-001 a DEC-005. Las propuestas anteriores se conservan como antecedente. La página integrada de Fase 4 vive en `src/app/solidarity-campaigns/` y se abre con las [instrucciones de revisión local](plan.md#levantar-la-revisión-local).
