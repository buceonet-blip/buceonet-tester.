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


## Tercera revisión: sesiones y recuperación del DualSense
La lectura directa de `js/ds5.js` de Sense Calibrator revela un riesgo adicional que debe resolverse antes de diseñar la interfaz final:

- `calibEnd()` no es un simple botón de cancelar: confirma/escribe la calibración central en la memoria de trabajo del mando. No debe ejecutarse automáticamente al desconectar ni ante un error.
- El firmware puede conservar una sesión de calibración abierta si se interrumpe el proceso. El proyecto de referencia trata por separado los casos en que el comando pudo haber llegado al mando y los casos en que falló antes del envío.
- Un timeout después de enviar un comando no permite asumir que el mando no lo recibió. La conexión debe quedar bloqueada hasta una recuperación segura; no se debe enviar el siguiente comando como si nada hubiera pasado.
- Cada solicitud y su respuesta deben permanecer dentro de una misma operación exclusiva. Validar solo que llegó un reporte no alcanza: también hay que verificar su identificador, longitud y contenido.
- La consulta NVS de PS5 usa una transacción 0x80/0x81 y valida la respuesta 0x81 antes de interpretar el estado. El prototipo actual no reproduce todavía todas esas comprobaciones.

### Consecuencia para Buceonet
El flujo actual de cuatro muestras y botón Finalizar no se puede adaptar con simples retoques. Hay que sustituirlo por una máquina de estados que distinga: desconectado, conectado, calibración iniciada, muestras en curso, resultado pendiente de confirmación, sesión incierta/bloqueada y guardado confirmado. Si la sesión queda incierta, la aplicación debe detenerse y explicar que hace falta reiniciar el mando; nunca intentar cerrar una sesión parcial automáticamente.

## Cuarta revisión: máquina de estados y pruebas automatizadas (2 dic 2026)

- Se creó `sony-calibration-state.js` como motor aislado de transiciones. Todavía no está conectado a la interfaz ni al módulo WebHID.
- El motor diferencia conexión, inicio, muestreo, revisión, guardado, sesión incierta y desconexión.
- Una desconexión, pérdida de dispositivo, timeout o fallo después de que un comando pudo llegar durante una transacción activa conduce a `sessionUncertain`.
- Desde `sessionUncertain` no se permite iniciar otra operación ni guardar. Solo un reinicio físico del mando devuelve el flujo a desconectado; luego se debe reconectar desde cero.
- No se ejecuta ningún cierre automático de sesión ni se confirma una calibración parcial.
- La desconexión durante la revisión posterior a una sesión ya finalizada se trata como desconexión normal; no es una transacción HID activa.
- `canSendHidCommand()` devuelve siempre `false`. Este motor no habilita ni envía comandos físicos.
- Se agregaron 10 pruebas específicas de transiciones y se corrigieron las pruebas existentes para usar módulos ES de Node.
- GitHub Actions ejecutó las 13 pruebas combinadas: 13 aprobadas, 0 fallidas (ejecución 46930355727).
- Estas pruebas verifican lógica de estados y bloqueo preventivo; no validan los protocolos HID ni sustituyen ensayos físicos controlados.

La PR sigue en borrador. No fusionar ni desplegar. Agenda APK y BUCEONET – GARANTÍAS permanecen fuera del alcance.

## Quinta revisión: análisis observacional de señales USB (2 dic 2026)

Referencia técnica consultada: `martino-vigiani/sense-calibrator`, en particular `js/calib/sampling.js`, `js/calib/measure.js` y `js/calib/range-coverage.js`. Se estudió su enfoque de muestras provenientes de input reports, estabilidad temporal y cobertura angular. El módulo de Buceonet es una implementación independiente y no incorpora telemetría ni el código de la interfaz de Sense Calibrator.

- Se creó `sony-calibration-analysis.js`, módulo puro y local para analizar reportes de entrada USB con ID `0x01`.
- Decodifica los cuatro ejes de los sticks, calcula mediana y ruido de reposo, y estima cobertura angular, extremos y vueltas de cada stick.
- No abre dispositivos, no solicita permisos, no envía Feature Reports, no modifica calibración y no accede a NVS.
- Se añadieron pruebas con reportes simulados: formato de entrada, muestras insuficientes, datos inválidos, recorrido circular y sticks inmóviles.
- GitHub Actions ejecutó las 18 pruebas combinadas: 18 aprobadas, 0 fallidas (ejecución 46930922647).
- La simulación demuestra el comportamiento del analizador ante datos conocidos; no prueba todavía la interpretación de todos los reportes de mandos físicos ni valida la calibración.
- El módulo aún no está conectado a la interfaz ni al flujo de WebHID. No habilitar calibración ni guardado permanente.

Próxima comprobación técnica: capturar reportes de entrada reales con el mando conectado en modo de lectura, confirmar el formato y comparar las medidas con Gamepad API antes de diseñar la secuencia de calibración. La conexión y captura real debe incorporarse solo con controles de sesión, bloqueo y consentimiento ya revisados.

## Sexta revisión: observador USB de solo lectura (2 dic 2026)

- Se creó `sony-usb-observer.js`, que escucha el evento `inputreport` del dispositivo ya abierto y solo entrega al analizador los reportes Sony válidos.
- Filtra eventos de otros dispositivos y reportes que no sean `0x01`; permite detener la observación y retirar el listener.
- No solicita permisos, no abre ni cierra el dispositivo, y no envía ningún comando HID.
- Se añadieron cuatro pruebas con un dispositivo simulado: recepción válida, filtrado, rechazo de dispositivo cerrado y detención segura.
- GitHub Actions ejecutó las 22 pruebas combinadas: 22 aprobadas, 0 fallidas (ejecución 46931061069).
- El observador todavía no está conectado a la pantalla de Tester ni probado con un mando físico. No significa que la calibración real esté lista.

## Séptima revisión: integración visual de lectura USB (2 dic 2026)

- La sección experimental de recalibración fue reemplazada en esta rama por una pantalla de diagnóstico USB de solo lectura.
- La interfaz permite conectar por WebHID, visualizar los cuatro ejes, contar reportes, medir cinco segundos de reposo y analizar cobertura del recorrido de ambos sticks.
- Se dejó de cargar `sony-calibration.js` desde la página. El módulo experimental antiguo permanece en la rama como material de auditoría, pero no está conectado a la interfaz.
- La pantalla utiliza `sony-calibration-analysis.js` y `sony-usb-observer.js`; no contiene operaciones de escritura HID, comandos NVS ni guardado permanente.
- Se añadieron cuatro pruebas de integración estática para verificar que la interfaz no carga el calibrador antiguo, no contiene comandos de escritura, tiene sintaxis válida y declara explícitamente que es solo lectura.
- GitHub Actions ejecutó las 26 pruebas combinadas: 26 aprobadas, 0 fallidas (ejecución 46931360157).
- La ejecución simulada no demuestra compatibilidad con reportes de mandos físicos. La página todavía no se ha probado con un DualShock 4 o DualSense real.
- La sección está en la rama de trabajo y no está publicada. Antes de usarla en taller debe probarse la lectura en computadora con un mando real y confirmar que los ejes interpretados coinciden con las lecturas conocidas.

## Octava revisión: pruebas de integración WebHID simulada (2 dic 2026)

- Se añadieron pruebas de ejecución de la pantalla con navegador y dispositivo HID simulados.
- Se comprobó el flujo de solicitud de permiso/conexión, recepción de reportes de entrada, actualización de los cuatro ejes y contador.
- Se comprobó la desconexión manual y la desconexión física: se detiene el observador, se retiran los listeners y se cierra el dispositivo en el caso manual.
- Se verificó que el dispositivo simulado no necesita ni utiliza métodos de escritura o lectura de Feature Reports; la pantalla solo consume eventos de entrada.
- La primera ejecución de esta nueva batería falló por una diferencia entre el objeto `window` y `globalThis` en el simulador de pruebas, no por una orden enviada al mando. Se corrigió el entorno simulado y se repitió el workflow.
- GitHub Actions ejecutó las 29 pruebas combinadas: 29 aprobadas, 0 fallidas (ejecución 46931924820).
- Estas pruebas ejercitan la lógica de la interfaz y eventos simulados; no sustituyen una prueba física ni confirman el formato de los reportes de cada revisión de mando.

## Novena revisión: formato de los reportes de entrada (2 dic 2026)

- Se contrastó el decodificador de cuatro ejes con `parseSticks()` de `martino-vigiani/sense-calibrator/js/calib/measure.js`.
- Para DualSense USB, Sense Calibrator acepta report ID `0x01`, exige al menos cuatro bytes y lee LX, LY, RX y RY de los bytes 0 a 3 del `DataView`, normalizando cada valor con `(valor - 127.5) / 127.5`.
- El módulo local de Buceonet aplica el mismo formato de entrada y la misma normalización; no incorpora el resto de la aplicación ni su telemetría.
- El probe de hardware de Sense Calibrator también utiliza esa función de parseo para los reportes de entrada.
- La coincidencia de código de referencia valida que el formato esperado para DualSense USB está alineado con esa implementación; no confirma por sí sola que todas las revisiones DS4 tengan idéntico comportamiento ni sustituye una captura real.
- Referencia: https://github.com/martino-vigiani/sense-calibrator/blob/main/js/calib/measure.js


## Décima revisión: auditoría del prototipo ejecutable y separación de ramas (2 dic 2026)

Se inspeccionó el código actual de `sony-calibration.js`, `sony-calibration-state.js`, `sony-readonly.js`, la interfaz y las pruebas. Esta revisión confirma que el bloqueo de escritura debe mantenerse.

### Riesgos concretos del prototipo antiguo

- La máquina de estados `sony-calibration-state.js` no está conectada al flujo de `sony-calibration.js`. Por lo tanto, sus protecciones de sesión incierta no protegen todavía las rutinas antiguas.
- El flujo de centrado sigue usando cuatro muestras manuales en esquinas fijas; no verifica con señales en vivo que cada posición sea estable ni que se haya alcanzado el rango requerido.
- El recorrido termina por tiempo mínimo de 15 segundos. No exige cobertura angular completa, extremos suficientes ni continuidad de sectores.
- Si una operación falla después de que el mando pudo recibir un comando, el flujo antiguo no bloquea la sesión como incierta. En algunas rutas permite volver a intentar o continuar; esto no es aceptable para una calibración real.
- Las consultas de estado NVS no comprueban de forma completa la longitud y estructura de las respuestas antes de leer campos, y no implementan timeouts ni una cola exclusiva de transacciones.
- La rutina de guardado marca el intento de desbloqueo antes de confirmar que el mando lo aceptó y luego intenta bloquear en `finally`. Si el protocolo estuviera habilitado sin rediseñar este flujo, un error intermedio podría dejar un estado ambiguo.
- No existe un mecanismo verificado para respaldar y restaurar automáticamente los valores originales de calibración. El aviso al usuario no sustituye esa capacidad.
- El prototipo antiguo conserva mensajes de interfaz que sugieren que la calibración está disponible, aunque el envío permanece bloqueado. No debe cargarse ni mostrarse como una función operativa.

### Estado de la integración segura

- La página de esta rama carga el módulo de lectura `sony-readonly.js`, el analizador y el observador; no carga `sony-calibration.js`.
- La pantalla de lectura solo escucha reportes de entrada. No usa `sendFeatureReport`, no consulta NVS y no guarda datos en el mando.
- El motor de estados es una pieza aislada de lógica y pruebas; aún requiere integración formal y pruebas de cada transición antes de cualquier uso.
- El bloqueo `CALIBRATION_PROTOCOL_VERIFIED = false` debe permanecer sin cambios. No quitarlo para probar en mandos reales.

### Separación de ramas

La comparación de GitHub después de publicar la corrección del gráfico circular muestra que `feature/calibracion-sony-webhid` está 43 commits adelantada y 1 commit atrasada respecto de `main`. La rama comparte una base anterior a la corrección publicada del gráfico. No fusionar directamente ni desplegar esta rama; cualquier integración futura debe partir de la versión actualizada de `main` y seleccionar únicamente los cambios auditados.

### Próximas tareas obligatorias

1. Mantener publicada únicamente la versión estable del Tester.
2. Rehacer el motor de calibración alrededor de una cola HID exclusiva, respuestas verificadas, timeout y bloqueo irrecuperable de sesión incierta hasta reinicio físico.
3. Diseñar y validar por separado los protocolos DS4 V1/V2 y DualSense.
4. Implementar un asistente guiado basado en mediciones reales de estabilidad, centro, cobertura angular y extremos; no aceptar muestras por simple clic ni por temporizador.
5. Definir una estrategia verificable de respaldo/restauración antes de habilitar cualquier guardado permanente.
6. Añadir pruebas simuladas de cada respuesta correcta, respuesta incompleta, respuesta equivocada, respuesta tardía, desconexión en cada etapa y error durante guardado.
7. Solo después de superar esas pruebas, planificar una prueba física controlada con hardware propio. Hasta entonces, no solicitar al usuario que ejecute la calibración ni que conecte un mando al prototipo antiguo.

**Conclusión:** la lectura USB de solo lectura es el único componente de esta rama que puede seguir evolucionando. La recalibración real y el guardado permanente continúan bloqueados. Agenda APK y BUCEONET – GARANTÍAS quedan fuera de este trabajo.
