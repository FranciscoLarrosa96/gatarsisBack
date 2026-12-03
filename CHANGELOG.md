# Changelog

## 2026-12-03 · Formulario preadoptivo

Entrega coordinada de Gatarsis con el identificador `adopciones-2026-12-03`. La versión de las condiciones de adopción es `2026-12`.

### Back

- La API valida la mayoría de edad, las preguntas aplicables y la aceptación de las tres cláusulas. Las respuestas ocultas quedan fuera de la solicitud guardada.
- PostgreSQL registra la fecha y versión de aceptación en el campo JSONB existente. La entrega no requiere migración.
- El identificador de envío permite reintentar una solicitud sin crear otra fila. El correo incluye las respuestas nuevas y destaca las que requieren revisión.
- Las solicitudes anteriores conservan su formato y están disponibles para su lectura desde el panel actualizado.

### Verificación

Pasaron 47 pruebas unitarias, 21 E2E de adopciones, el chequeo de tipos y el build. La suite E2E general registró cinco fallos de pagos y rifas reproducidos en la versión anterior y uno de productos que pasó al ejecutarlo de forma aislada. El lint quedó pendiente por la ausencia de configuración de ESLint.

### Publicación y reversión

Esta entrega cambia el contrato de `POST /api/v1/adoptions/applications`. El front de Vercel y el back de Render forman una pareja de versiones. Para revertirla, revertí el commit de esta entrega en cada `main` y publicá ambas ramas. Las solicitudes guardadas durante la entrega quedan en PostgreSQL. El panel anterior carece de una vista compatible con ese formato.

Puntos de referencia previos a la entrega

- Front `3c245e8` en `FranciscoLarrosa96/gatarsis`.
- Back `69df2b8` en `FranciscoLarrosa96/gatarsisBack`.
