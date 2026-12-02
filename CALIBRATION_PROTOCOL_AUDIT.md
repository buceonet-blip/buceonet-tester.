# Auditoría técnica de calibración USB (WIP)

Estado: revisión; no apto para uso con mandos reales ni para publicación.

## Alcance acordado
- Solo recalibración real por USB para DualShock 4 V1/V2 y DualSense estándar.
- No duplicar la identificación de mandos que ya existe en BUCEONET – GARANTÍAS.
- Xbox y Nintendo conservan únicamente las pruebas visuales del Tester.
- No modificar BUCEONET – GARANTÍAS ni la Agenda APK.

## DualSense (PS5)
Repositorio de referencia: https://github.com/martino-vigiani/sense-calibrator

Hallazgos de lectura del código:
- El proyecto limita la calibración a DualSense estándar USB (VID 0x054c, PID 0x0ce6); Bluetooth no es una vía fiable para estos Feature Reports.
- Usa transacciones HID request/reply con comprobación estricta de report ID y contenido, timeout, exclusión mutua y bloqueo de la sesión después de un timeout.
- La calibración central usa reportes 0x82/0x83; el recorrido usa la misma familia con parámetro distinto.
- La consulta del estado NVS se realiza con 0x80/0x81 y es de solo lectura.
- El código documenta expresamente verificaciones físicas pendientes sobre comportamiento de sesiones y desconexiones. Por eso no se debe asumir que una simulación equivale a validar un mando real.

## DualShock 4 (PS4)
Repositorio de referencia: https://github.com/dualshock-tools/dualshock-tools.github.io

Hallazgos de lectura del código:
- Los modelos V1/V2 se distinguen por PID 0x05c4 y 0x09cc (VID Sony 0x054c).
- Las operaciones de calibración usan reportes 0x90/0x91/0x92 y verifican las respuestas.
- El estado NVS y el desbloqueo/bloqueo tienen comandos diferentes de los de DualSense; no compartir secuencias entre familias.
- La rutina automatizada upstream hace cinco muestras para la calibración central. Esto no valida por sí solo nuestro flujo de interfaz ni su recuperación ante fallos.

## Cambios de seguridad aplicados en esta rama
- Se agregó un bloqueo global en `sony-calibration.js`: no se envía ningún Feature Report mientras `CALIBRATION_PROTOCOL_VERIFIED` permanezca en `false`.
- La interfaz y el prototipo siguen siendo WIP. El bloqueo evita que sus botones ejecuten comandos HID de calibración o memoria mientras se audita.
- No fusionar ni desplegar.

## Pendiente antes de habilitar comandos
1. Adaptar el flujo DualSense al código auditado de Sense Calibrator sin incorporar telemetría, analítica ni recopilación de datos.
2. Adaptar DualShock 4 por separado desde DualShock Tools y conservar su aviso/licencia MIT.
3. Verificar dimensiones de Feature Reports según el descriptor HID y comprobar cada respuesta completa.
4. Implementar cola exclusiva, timeouts, tratamiento de respuestas tardías y bloqueo tras fallos.
5. Separar claramente calibración temporal, finalización de sesión y guardado permanente.
6. Confirmar en hardware propio, no en mandos de clientes, los caminos normales y de error, incluyendo desconexión inesperada y reinicio.
7. Solo habilitar guardado permanente cuando las secuencias NVS y el estado final estén confirmados físicamente.

## Licencias y privacidad
- DualShock Tools declara licencia MIT; conservar el aviso de copyright y el texto completo de la licencia cuando se reutilice código.
- Revisar por separado la licencia y condiciones de Sense Calibrator antes de reutilizar código; usarlo como referencia de comportamiento no implica copiarlo.
- No integrar analítica ni envío de datos del mando.

