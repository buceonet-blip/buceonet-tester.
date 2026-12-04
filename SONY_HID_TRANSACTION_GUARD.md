# Coordinador de transacciones HID Sony (experimental)

Estado: componente aislado de seguridad; no integrado al Tester ni conectado a mandos.

## Propósito
Proporcionar una capa genérica para serializar operaciones de solicitud/respuesta HID y bloquear la sesión cuando una respuesta no llega, no coincide o se produce un error después de intentar enviar una orden.

## Garantías implementadas
- Solo ejecuta una transacción a la vez mediante una cola.
- Exige funciones explícitas de envío, recepción y validación de respuesta.
- Aplica un tiempo máximo total compartido entre envío y recepción; el envío no puede quedar esperando indefinidamente.
- Si el envío pudo haber comenzado, cualquier error posterior marca la sesión como incierta.
- Una sesión incierta rechaza todas las operaciones siguientes.
- La recuperación requiere una llamada explícita que representa un reinicio físico previo del mando; no envía comandos de recuperación.
- No contiene VID/PID, permisos WebHID, Feature Reports, protocolos DS4/DS5 ni llamadas de conexión física.
- No se integra con `sony-calibration.js` ni modifica la pantalla de lectura USB.

## Límites
- Es una capa de coordinación, no una implementación de calibración.
- La función de recuperación no detecta por sí misma que el usuario reinició el mando; la aplicación deberá exigir y guiar ese paso antes de llamarla.
- El timeout no cancela una operación HID subyacente que ya esté pendiente; por eso la sesión se bloquea y no se permite otra operación. La promesa tardía puede resolverse internamente, pero su resultado se ignora.
- No respalda ni restaura valores de calibración.
- Las pruebas son simuladas y no demuestran el comportamiento del firmware Sony.

## Pruebas
El workflow `.github/workflows/sony-hid-transaction-guard.yml` ejecuta las pruebas aisladas con Node 22. Se prueban serialización, respuestas incorrectas, timeout durante envío y recepción, presupuesto de tiempo total, respuestas tardías, errores de envío, excepciones del validador y recuperación explícita.

**Prohibición vigente:** no integrar este módulo con el transporte WebHID ni habilitar escrituras mientras no se complete la auditoría separada de DualShock 4 V1/V2 y DualSense y exista un plan de recuperación probado.


## Evaluador conjunto de estado de sticks (solo análisis)
- `sony-stick-health.js` combina centro y recorrido sin abrir dispositivos ni transmitir datos. La captura del centro (`pushCenter`) y la del recorrido (`pushRange`) son fases separadas: no se mezclan muestras de movimiento con la medición de reposo.
- Clasifica cada stick por separado: `insufficient`, `noisy`, `displaced`, `range_incomplete` o `ready`.
- `ready` significa únicamente que las métricas configuradas de centro y recorrido superaron sus umbrales orientativos; no significa que el mando esté calibrado ni que cumpla especificaciones oficiales.
- Los umbrales son configurables y no se presentan como valores oficiales de Sony.
- `reset()` limpia ambas mediciones.
- Pruebas sintéticas en `tests/sony-stick-health.test.mjs`; el workflow Node 22 ejecuta también esta suite.
- Sigue sin integración en la interfaz ni conexión con escrituras WebHID.
