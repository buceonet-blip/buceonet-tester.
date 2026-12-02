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


## Tramas cotejadas en código fuente (solo documentación; no ejecutables)

### DualShock 4 V1/V2 — secuencia común encontrada

Fuente primaria de referencia: `dualshock-tools/dualshock-tools.github.io/js/controllers/ds4-controller.js`; contraste adicional: `dualshock-tools/ds4-tools/ds4-calibration-tool.py`.

| Operación | Feature report de salida | Datos después del ID | Respuestas esperadas |
|---|---:|---|---|
| Iniciar centrado | 0x90 | [1, 1, 1] | 0x91 = 0x91010101 y 0x92 = 0x920101FF |
| Tomar muestra de centro | 0x90 | [3, 1, 1] | 0x91 = 0x91010101 y 0x92 = 0x920101FF |
| Finalizar centrado | 0x90 | [2, 1, 1] | 0x91 = 0x91010102 y 0x92 = 0x92010101 |
| Iniciar recorrido | 0x90 | [1, 1, 2] | 0x91 = 0x91010201 y 0x92 = 0x920102FF |
| Finalizar recorrido | 0x90 | [2, 1, 2] | 0x91 = 0x91010202 y 0x92 = 0x92010201 |

La implementación consultada espera aproximadamente 200 ms antes de leer las dos respuestas. El script Python independiente usa el mismo ID 0x90 y los mismos bytes de operación para centro, pero consulta estados 0x91/0x92 antes y después de muestrear. No basta con verificar que llegó cualquier respuesta: ambas palabras deben coincidir exactamente y tener longitud válida.

**Limitación importante:** las fuentes consultadas agrupan DS4 V1 y V2 bajo VID/PID distintos, pero no demuestran experimentalmente que todas las revisiones de placa y firmware respondan igual. Mantener dos perfiles identificados y exigir pruebas independientes antes de habilitar el protocolo en cualquiera.

### DualSense estándar — secuencia cotejada

Fuente primaria de referencia: `dualshock-tools/dualshock-tools.github.io/js/controllers/ds5-controller.js`; contraste con `martino-vigiani/sense-calibrator/js/ds5.js` y `dualshock-tools/ds4-tools/ds5-calibration-tool.py`.

| Operación | Feature report de salida | Datos después del ID | Respuesta esperada |
|---|---:|---|---|
| Iniciar centrado | 0x82 | [1, 1, 1] | 0x83 = 0x83010101 |
| Tomar muestra de centro | 0x82 | [3, 1, 1] | 0x83 = 0x83010101 |
| Finalizar centrado | 0x82 | [2, 1, 1] | 0x83 = 0x83010102 |
| Iniciar recorrido | 0x82 | [1, 1, 2] | 0x83 = 0x83010201 |
| Finalizar recorrido | 0x82 | [2, 1, 2] | 0x83 = 0x83010202 |

Las respuestas de calibración se interpretan como palabra de 32 bits en orden big-endian en el código de referencia. El adaptador debe exigir al menos cuatro bytes y validar la palabra completa, no solo el byte final.

### Requisito de longitud del Feature Report

Sense Calibrator obtiene el tamaño declarado por el descriptor HID para el Feature Report y rellena el buffer enviado hasta esa longitud. Su documentación indica que el firmware puede descartar silenciosamente una petición si el buffer es más corto. Por lo tanto, no es correcto implementar los payloads de las tablas como buffers de tres bytes sin consultar primero el descriptor de cada mando.

La longitud real debe derivarse del descriptor WebHID de la unidad conectada; no se debe fijar a mano un tamaño supuesto ni reutilizar el tamaño de otra familia.

## Riesgos y diferencias que impiden habilitar escritura ahora

1. **Sesiones parciales:** los comandos de inicio pueden dejar una sesión de calibración abierta. No se ha confirmado un comando de cancelación seguro. Nunca ejecutar automáticamente un comando de fin como “limpieza”: podría aplicar una calibración parcial.
2. **Respuesta atrasada:** las parejas 0x90/0x91/0x92 y 0x82/0x83 requieren exclusión mutua. Tras un timeout, la conexión debe quedar inutilizable hasta desconectar/reconectar y volver a crear el controlador.
3. **DS4 y DS5 no comparten el mismo contrato:** DS4 usa dos respuestas de estado 0x91 y 0x92; DS5 usa la palabra 0x83. No crear un parser genérico que acepte ambos formatos.
4. **Persistencia separada:** calibrar en RAM y guardar en NVS son operaciones distintas. No consultar ni modificar NVS en la primera implementación de calibración temporal.
5. **Evidencia de hardware insuficiente:** el repositorio ds4-tools advierte que sus scripts de calibración se probaron en solo dos mandos DS4 y que una diferencia de hardware podría inutilizar un mando. Su script DS5 se describe como experimental y probado con firmware antiguo. Esto no permite declarar compatibilidad general.
6. **DualSense Edge:** excluirlo; sus módulos y almacenamiento tienen particularidades propias.

## Puerta de seguridad antes de cualquier implementación WebHID de escritura

- Mantener `CALIBRATION_PROTOCOL_VERIFIED = false`.
- No llamar `sendFeatureReport` desde la interfaz ni desde el analizador.
- Completar un parser puro de tramas simuladas para cada protocolo, con pruebas de respuestas válidas, truncadas, IDs equivocados, estados de rechazo y bytes extra.
- Diseñar una cola por dispositivo, un único plazo total por pareja solicitud/respuesta y bloqueo permanente de esa instancia tras timeout o desconexión.
- Probar físicamente en un mando de laboratorio de cada revisión objetivo, con firmware y placa registrados, antes de ofrecer calibración en el taller.
- No implementar guardado NVS hasta que exista un procedimiento de recuperación independiente y probado.



## Parsers simulados implementados en Buceonet Tester

Archivo: `sony-calibration-parsers.js`.

- `parseDs4CalibrationReply()`: valida report ID 0x91/0x92, longitud exacta de cuatro bytes y palabra de estado esperada para la operación seleccionada.
- `parseDs4CalibrationPair()`: exige que las dos respuestas DS4 coincidan con la operación; una sola respuesta correcta no basta.
- `parseDs5CalibrationReply()`: valida report ID 0x83, longitud mínima de cuatro bytes y palabra completa big-endian; identifica explícitamente el rechazo 0x83000000 al iniciar centrado.
- Los parsers respetan byteOffset al recibir vistas binarias.
- No importan ni llaman a WebHID, no envían Feature Reports, no abren dispositivos y no modifican calibración ni NVS.

Pruebas: `tests/sony-calibration-parsers.test.mjs`. Incluyen respuestas válidas de todas las operaciones, valores incorrectos, IDs equivocados, tramas truncadas/sobredimensionadas, vistas con offset, rechazo de sesión abierta y operaciones desconocidas.

**Límite:** son pruebas de software con tramas simuladas. No verifican que un mando físico responda de esa forma ni autorizan habilitar comandos de escritura.


## Analizador de recorrido de sticks (solo lectura)

Archivo: `sony-range-analysis.js`.

- Lee únicamente reportes de entrada con ID `0x01` y extrae LX, LY, RX y RY.
- Convierte los cuatro bytes a coordenadas normalizadas.
- Divide el recorrido en sectores angulares configurables (36 por defecto).
- Completa sectores intermedios solo cuando dos muestras consecutivas forman un arco corto; usa una estimación conservadora del radio de la cuerda, no rellena huecos grandes.
- Mide por separado la cobertura angular, el alcance de los cuatro extremos, los giros acumulados y el giro en sentido contrario para cada stick.
- Exige al menos 120 muestras válidas por stick antes de declarar completo un recorrido; completar los movimientos con muy pocas muestras no alcanza.
- No declara completo un stick inmóvil, una prueba de cuatro puntos cardinales, un recorrido en un solo sentido o un recorrido que no alcance algún extremo.
- Los umbrales son criterios de evaluación de software y todavía no se consideran umbrales de calibración validados en hardware.

Pruebas simuladas: `tests/sony-range-analysis.test.mjs`. Incluyen reportes inválidos, stick inmóvil, cuatro puntos aislados, recorrido en un sentido, ambos sentidos, falta de un extremo, interpolación entre muestras, saturación radial, cantidad mínima de muestras y evaluación independiente de cada stick.

Este módulo no inicia sesiones de calibración, no escribe Feature Reports, no guarda valores y no modifica el hardware. La finalización que informa es únicamente el resultado del analizador; no envía ningún comando de fin al mando.

**Pendiente:** ejecutar la suite en CI y comparar las mediciones con capturas USB reales de mandos de laboratorio antes de fijar criterios definitivos.


## Analizador de centro en reposo (solo lectura)

Archivo: `sony-center-analysis.js`.

- Recibe muestras ya decodificadas de los cuatro ejes; no abre dispositivos ni accede a WebHID.
- Calcula la mediana X/Y de cada stick por separado.
- Estima el ruido de cada eje mediante el intervalo percentil P95-P05, reduciendo la influencia de picos aislados.
- Calcula el desplazamiento radial del centro medido respecto del punto neutral (0, 0).
- Clasifica cada stick como `insufficient` (muestras insuficientes), `noisy` (ruido superior al umbral), `displaced` (centro estable pero desplazado) o `centered`.
- Usa una ventana limitada de muestras y permite reiniciar la captura.
- Los valores predeterminados (120 muestras, tolerancia de centro 0.08 y ruido máximo por eje 0.035) son umbrales provisionales del analizador, no especificaciones oficiales de Sony ni límites validados en hardware.

Pruebas simuladas: `tests/sony-center-analysis.test.mjs`. Cubren centro normal, desplazamiento X/Y, ruido, datos insuficientes, evaluación independiente, outlier aislado, validación de rango, reinicio y límite de ventana.

Este módulo no centra automáticamente el stick, no inicia una sesión de calibración, no envía Feature Reports, no guarda valores y no modifica el mando. La etiqueta `centered` describe únicamente la medición matemática dentro de los umbrales configurados.


## Evidencia de lectura USB en mandos físicos (pruebas del taller)

El usuario confirmó que la conexión y lectura USB de solo lectura funcionaron correctamente en estas unidades:

| Mando probado | Revisión/placa identificada | Evidencia |
|---|---|---|
| DualShock 4 V1 | JDM-011 | Lectura USB confirmada en prueba física |
| DualShock 4 V2 | JDM-040 | Lectura USB confirmada en prueba física |
| DualSense estándar | Revisión no indicada | Lectura USB confirmada en prueba física |

Esta evidencia confirma la comunicación USB de lectura en las unidades probadas. No confirma por sí sola que todos los offsets, escalas y reportes de entrada sean idénticos entre revisiones, ni valida las respuestas a Feature Reports de calibración. Tampoco autoriza iniciar/finalizar sesiones, guardar NVS ni enviar comandos de escritura. La calibración permanece bloqueada y requiere pruebas independientes por modelo.

## Estructura de lectura USB del DualShock 4: cotejo adicional

La documentación del descriptor HID del DS4 asigna el reporte de entrada 0x01 a cuatro valores de eje consecutivos (X/Y del stick izquierdo y X/Y del derecho), cada uno de 8 bits y rango lógico 0–255. El código del kernel Linux identifica el reporte USB 0x01 como el reporte completo de entrada del DS4 y define un tamaño de reporte USB de 64 bytes. Chromium también reconoce los cuatro ejes en ese orden.

Referencias consultadas:
- PS4 Developer Wiki, descriptor USB del DS4: https://www.psdevwiki.com/ps4/DS4-USB
- Linux hid-playstation.c, constantes y parser del DS4 USB: https://cos.googlesource.com/third_party/kernel/+/de95a8ba0dc74331e635bd52c9612110a85a0496/drivers/hid/hid-playstation.c
- Chromium dualshock4_controller.cc, estructura y mapeo de ejes: https://chromium.googlesource.com/chromium/src/+/HEAD/device/gamepad/dualshock4_controller.cc

Interpretación para WebHID: el evento proporciona el identificador del reporte por separado (event.reportId) y los bytes de datos en event.data; por ello, el adaptador debe confirmar en una captura real el tamaño del DataView y tratar sus primeros cuatro bytes como candidatos a LX, LY, RX y RY solo después de comprobar reportId === 0x01. No se debe confundir el tamaño de reporte HID del descriptor con la longitud del DataView entregado por el navegador.

### Alcance de la evidencia DS4

- **Confirmado por fuente técnica:** reporte USB DS4 ID 0x01; cuatro ejes de 8 bits en orden LX, LY, RX, RY; rango lógico 0–255.
- **Confirmado en taller por el usuario:** lectura USB correcta en un DS4 V1 JDM-011 y un DS4 V2 JDM-040.
- **Pendiente de captura registrada:** longitud exacta del DataView de WebHID en cada una de esas dos unidades, además de una comparación de los valores crudos de cada eje en reposo y extremos.
- **No confirmado:** que todos los firmwares/revisiones DS4 tengan comportamiento idéntico; tampoco quedan validadas las respuestas a comandos Feature Report de calibración.

El analizador común actual acepta reportes 0x01 con cuatro bytes o más. Antes de convertirlo en un adaptador de producción debe añadirse validación específica por familia/reporte, evitando aceptar tramas truncadas que casualmente contengan cuatro bytes.
## Estructura de lectura USB del DualSense: cotejo adicional

El kernel Linux define para DualSense el reporte de entrada USB ID 0x01 y tamaño de reporte 64 bytes, y su estructura común comienza con cuatro bytes de ejes en orden X, Y, RX, RY. La estructura común se declara explícitamente como el tamaño USB menos el byte de Report ID. Esto respalda el orden de los cuatro primeros valores, pero la longitud que recibe WebHID debe medirse como DataView y no deducirse a ciegas del tamaño total HID.

Fuente técnica: Linux kernel, drivers/hid/hid-playstation.c: https://github.com/torvalds/linux/blob/master/drivers/hid/hid-playstation.c

### Alcance de la evidencia DualSense

- **Confirmado por fuente técnica:** reporte USB ID 0x01; cuatro ejes iniciales X, Y, RX, RY; tamaño total del reporte USB 64 bytes en la estructura del kernel.
- **Confirmado en taller por el usuario:** lectura USB correcta en un DualSense estándar.
- **Pendiente de captura registrada:** longitud exacta del DataView WebHID y valores crudos en reposo/extremos de la unidad probada.
- **No confirmado:** compatibilidad de DualSense Edge, que permanece excluido; ni respuestas físicas a los Feature Reports de calibración.

Nota: el kernel Linux también define una trama Bluetooth distinta (ID 0x31 y 78 bytes). La primera etapa de BUCEONET TESTER se limita a USB y no debe aceptar por accidente reportes Bluetooth como si fueran USB.