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



## Segunda revisión comparativa (2 dic 2026)

Se revisó también el flujo de la aplicación Sense Calibrator y los métodos concretos de DualShock Tools. Esto confirma que el prototipo actual no debe habilitarse todavía:

### Diferencias importantes encontradas
- El prototipo actual solicita cuatro muestras fijas en las esquinas. Sense Calibrator no considera suficiente contar cuatro clics: su asistente guiado observa los reportes de entrada en vivo, comprueba estabilidad, desplazamiento y tolerancias antes de aceptar las posiciones.
- El prototipo actual termina el recorrido después de 15 segundos. Sense Calibrator mide cobertura angular por sectores, continuidad de muestras y estabilidad; un temporizador por sí solo no demuestra que se hayan recorrido todos los extremos.
- Sense Calibrator protege la operación con una cola exclusiva, timeout por respuesta, rechazo de respuestas incoherentes y bloqueo de la conexión tras un timeout. El prototipo actual no tiene todavía estas protecciones completas.
- El código de Sense Calibrator contiene módulos de telemetría y diagnóstico. No se debe copiar su aplicación completa ni importar esos módulos. La adaptación debe limitarse al protocolo HID necesario y mantener todo el procesamiento local, sin subir datos del mando.
- La licencia de Sense Calibrator también es MIT (Copyright 2026 Martino Vigiani). Si se reutiliza una porción sustancial, conservar su aviso y licencia, además de los avisos de DualShock Tools.
- DualShock Tools confirma para DS4 dos respuestas separadas en calibración (0x91 y 0x92), además de las secuencias de desbloqueo/bloqueo NVS específicas de DS4. No compartir el protocolo NVS de PS5 con PS4.
- El código upstream de DS4 y DS5 incluye llamadas de analítica. No trasladar esas llamadas ni sus datos a Buceonet Tester.

### Decisión técnica
1. Rehacer el asistente de centro del DualSense usando medición en vivo y criterios verificables; no usar cuatro muestras por clic como sustituto.
2. Rehacer el asistente de recorrido con medición de cobertura real, no con un mínimo de tiempo.
3. Mantener DS4 como implementación separada, con validación de ambas respuestas 0x91/0x92 y su protocolo NVS independiente.
4. Mantener deshabilitada toda escritura HID mientras no existan pruebas automatizadas de protocolo y validación física controlada.
5. No incorporar código de telemetría, analítica, juego, diagnóstico remoto ni transmisión de identificadores.
6. El prototipo actual es únicamente una maqueta de interfaz y flujo; no es apto para conectar mandos ni para uso en taller.


## Prueba de regresión del bloqueo (2 dic 2026)
- Se agregó `tests/sony-calibration-safety.test.mjs`, con tres escenarios simulados: DualShock 4 V1, DualShock 4 V2 y DualSense.
- Cada escenario conecta un dispositivo HID simulado e intenta iniciar el centrado; la prueba exige que `sendFeatureReport` no sea llamado y que la interfaz muestre el mensaje de bloqueo.
- La prueba está agregada al repositorio, pero todavía no fue ejecutada en un entorno Node del proyecto. No se debe presentar como prueba aprobada hasta ejecutarla.
- Esta prueba comprueba únicamente el bloqueo preventivo; no valida los protocolos de calibración ni sustituye pruebas físicas.
