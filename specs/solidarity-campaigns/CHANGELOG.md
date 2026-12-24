# Historial de versiones de Gatarsis

Cada versión agrupa las revisiones de frontend y backend que funcionan juntas en producción. Las fechas se expresan en UTC.

## Cómo registrar un pase a producción

1. Antes del despliegue, anotá el commit activo de cada componente en Vercel y Render y cómo volver a esas revisiones.
2. Agregá la versión más reciente arriba del historial. Incluí fecha UTC, cambios y enlaces a los commits anteriores y publicados de ambos repositorios. Si solo cambia un componente, identificá la revisión que sigue activa en el otro.
3. En entregas coordinadas, actualizá la misma entrada tras cada despliegue. Anotá el estado real de cada componente, los enlaces a los despliegues, las verificaciones y cualquier migración o cambio de configuración relevante. Omití secretos y datos personales.
4. Documentá el rollback con las revisiones de destino, el orden, el tratamiento de datos o migraciones y las comprobaciones posteriores. Si se ejecuta, registrá la fecha, el motivo y el resultado en la misma entrada.
5. Verificá la entrada en `main` del backend antes de cerrar la entrega. Un commit exclusivamente de registro se incluye en la versión que documenta.

## v1.2.0 · 24 de diciembre de 2026 · El pueblo de Corazones

El hero de Corazones muestra las sierras de Tandil, la Piedra Movediza y un pueblo donde cada corazón prende siempre la misma ventana. El cielo amanece al acercarse a la meta. Con movimiento reducido el paisaje queda quieto. Se retiró la nota que aclaraba que el progreso refleja los aportes confirmados antes de comisiones.

| Componente | Revisión publicada | Revisión anterior | Despliegue |
| --- | --- | --- | --- |
| Frontend | [708e268](https://github.com/FranciscoLarrosa96/gatarsis/commit/708e268f513d7bdff9fb4b3114cfa6c003311562) | [46698f3](https://github.com/FranciscoLarrosa96/gatarsis/commit/46698f30c029792206239a8a5a6ecf9bd8ad654c) | [Vercel](https://vercel.com/francisco-larrosas-projects/gatarsis/C8FwcZ5CbmrVXmpLQfspWcdK8Pp2) |
| Backend | Sin cambios, sigue [e6aef27](https://github.com/FranciscoLarrosa96/gatarsisBack/commit/e6aef27ec22ddda5d90d9e89147cff967dff640f) | Sin cambios | Sin despliegue |

**Verificación.** Pasaron la compilación de campaña y 317 pruebas del frontend. En producción se comprobó el pueblo con 118 corazones a 1600, 1440 y 390 px, claro, oscuro y movimiento reducido, la apertura del formulario de aporte y la carga de inicio, tienda, rifa y adopciones, sin errores JS. No se iniciaron pagos. Pendiente la prueba en celulares reales.

**Despliegue.** Publicado el 24/12/2026 a las 22:22 UTC. Solo frontend, sin cambios de contrato, migraciones ni variables de entorno.

**Reversión.** Ejecutar `git revert 708e268` en el frontend y publicar en `main`, o restaurar en Vercel el [despliegue de 46698f3](https://vercel.com/francisco-larrosas-projects/gatarsis/CF4o2A1FmMKNaCcotmsHhnSKSNJM). Comprobar que /corazones cargue el mural, el camino y el formulario de aporte. No requiere cambios en el backend ni en los datos.

## v1.1.1 · 24 de diciembre de 2026 · Hitos de Corazones

El camino a los 850 festeja el último hito alcanzado: el gatito salta y salen corazones al cruzarlo. El hito queda escrito junto a lo que falta para el próximo. Con movimiento reducido se muestra solo el mensaje.

| Componente | Revisión publicada | Revisión anterior | Despliegue |
| --- | --- | --- | --- |
| Frontend | [46698f3](https://github.com/FranciscoLarrosa96/gatarsis/commit/46698f30c029792206239a8a5a6ecf9bd8ad654c) | [8462c68](https://github.com/FranciscoLarrosa96/gatarsis/commit/8462c686829674338d0562ef0d0469f2f69ea71d) | [Vercel](https://vercel.com/francisco-larrosas-projects/gatarsis/CF4o2A1FmMKNaCcotmsHhnSKSNJM) |
| Backend | Sin cambios, sigue [e6aef27](https://github.com/FranciscoLarrosa96/gatarsisBack/commit/e6aef27ec22ddda5d90d9e89147cff967dff640f) | Sin cambios | Sin despliegue |

**Verificación.** Pasaron la compilación de campaña y 315 pruebas del frontend. En producción se comprobó el festejo con 115 corazones a 1440 y 390 px, el movimiento reducido, el formulario de aporte presente y la carga de inicio, tienda, rifa y adopciones, sin errores JS. No se iniciaron pagos.

**Despliegue.** Publicado el 24/12/2026 a las 21:08 UTC. Solo frontend, sin cambios de contrato, migraciones ni variables de entorno.

**Reversión.** Ejecutar `git revert 46698f3` en el frontend y publicar en `main`, o restaurar en Vercel el despliegue de `8462c68`. Comprobar que /corazones cargue el mural, el camino y el formulario de aporte. No requiere cambios en el backend ni en los datos.

## v1.1.0 · 24 de diciembre de 2026 · Corazones

El formulario ofrece primero el nombre o apodo y deja desmarcada la opción de donar de forma anónima. Ambos campos de texto son opcionales. Quien elige anonimato puede publicar una dedicatoria sin enviar su nombre.

Al acreditarse el aporte, el mural muestra la dedicatoria sin aprobación previa. El equipo puede ocultarla y retirar el nombre desde el panel. Las dedicatorias anteriores y los aportes manuales conservan su estado.

| Componente | Revisión publicada | Revisión anterior | Despliegue |
| --- | --- | --- | --- |
| Backend | [e6aef27](https://github.com/FranciscoLarrosa96/gatarsisBack/commit/e6aef27ec22ddda5d90d9e89147cff967dff640f) | [d751bb9](https://github.com/FranciscoLarrosa96/gatarsisBack/commit/d751bb978a094a55368da4df6bb0ae7c19073b7a) | [Render](https://dashboard.render.com/web/srv-dajh4j95efls738tpc70/deploys/dep-dcm990k9v7es73814q2g) |
| Frontend | [cd30e30](https://github.com/FranciscoLarrosa96/gatarsis/commit/cd30e30d3c058731d456e29fc1a09b2115fc08bb) | [9438cd7](https://github.com/FranciscoLarrosa96/gatarsis/commit/9438cd7469dffde5f8a35ea8749c885fe7feca94) | [Vercel](https://vercel.com/francisco-larrosas-projects/gatarsis/63gcND1uQisFAWxk3hiFLs4daBkA) |

**Verificación.** Pasaron las compilaciones, 309 pruebas del frontend, 59 unitarias del backend y 10 de integración con PostgreSQL aislado. Se repitieron las 28 pruebas del frontend de Corazones antes de publicar. En producción se verificaron la salud de la API, la campaña y el progreso. En Chrome se revisó el formulario hasta el resumen con nombre a 1440 px y con anonimato a 390 px, con las solicitudes de pago bloqueadas.

**Despliegue.** Se publicó primero el backend y después el frontend. Esta versión no requiere migraciones ni variables de entorno nuevas.

**Reversión.** Revertir primero `cd30e30` en el frontend y después `e6aef27` en el backend. Publicar cada reversión en su respectiva rama `main` y comprobar el despliegue. Los mensajes ya publicados se pueden ocultar desde Moderación. [Procedimiento del SDD](release.md#publicación-de-dedicatorias-online).
