# Matriz de auditoría de protocolos de calibración Sony

Estado: investigación técnica; no autoriza comandos USB ni pruebas de escritura.

## Identificación de dispositivos objetivo

| Familia | USB VID | USB PID | Alcance inicial |
|---|---:|---:|---|
| DualShock 4 V1 | 0x054c | 0x05c4 | Pendiente de validación |
| DualShock 4 V2 | 0x054c | 0x09cc | Pendiente de validación |
| DualSense estándar | 0x054c | 0x0ce6 | Pendiente de validación física |
| DualSense Edge | 0x054c | 0x0df2 | Fuera del alcance inicial |

La identificación de estos VID/PID sirve para seleccionar el tipo de dispositivo, pero no demuestra que una secuencia de calibración sea válida para todas las revisiones de firmware o hardware.

## Referencias de reportes encontradas en los proyectos estudiados

| Familia | Reportes citados en el código de referencia | Interpretación prudente |
|---|---|---|
| DualShock 4 | 0x90, 0x91, 0x92 | Asociados al flujo de calibración en dualshock-tools |
| DualSense | 0x82, 0x83 | Asociados a lectura/operación de calibración en Sense Calibrator |
| DualSense NVS | 0x80, 0x81 | Consulta/operaciones de estado NVS en la referencia; no habilitar escritura |

Estos identificadores son pistas para continuar la auditoría, no una especificación suficiente. Antes de implementar un adaptador deben cotejarse los bytes completos de solicitud y respuesta, longitud exacta, report ID, campos de estado, checksum si corresponde, secuencia, tiempo máximo y comportamiento ante respuestas inesperadas.

## Criterios para aceptar un adaptador por modelo

- Identificación inequívoca del mando y rechazo de dispositivos no admitidos.
- Secuencia de reportes cotejada con una implementación de referencia y documentación disponible.
- Validación de longitud, report ID, campos reservados y estado de éxito/error de cada respuesta.
- Correlación de cada respuesta con la operación activa; ignorar reportes de entrada normales y respuestas atrasadas.
- Una sola transacción activa por dispositivo.
- Tiempo máximo total para envío y respuesta.
- Bloqueo de sesión ante timeout, desconexión, respuesta inválida o error de transporte.
- Sin reintentos automáticos después de una operación cuyo resultado sea incierto.
- Sin finalización automática de una sesión parcial.
- Separación estricta entre calibración temporal y escritura persistente en NVS.
- Plan de recuperación documentado y probado antes de habilitar escritura.

## Estado por familia

### DualSense estándar
Sense Calibrator aporta una referencia de flujo de centrado y recorrido y separa calibración de guardado persistente. Aun así, no se debe asumir que una rutina de referencia es segura en cualquier unidad: falta validar respuestas reales, límites, interrupciones y recuperación en hardware de prueba.

### DualShock 4 V1 y V2
El proyecto dualshock-tools identifica reportes relacionados con calibración. No se debe compartir automáticamente el mismo adaptador entre V1 y V2. Cada variante requiere cotejo de payloads, longitudes, respuestas y pruebas separadas.

### DualSense Edge
No se incluye en la primera etapa. No mostrarlo como compatible ni enviarle comandos.

## Decisión actual

No se implementan todavía adaptadores específicos ni se habilita `sendFeatureReport`. El guard de transacciones recién probado es una pieza genérica aislada. La siguiente etapa debe ser documentar y verificar las tramas exactas de cada familia, sin mandar órdenes al mando.
