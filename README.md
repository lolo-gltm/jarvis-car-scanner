# JARVIS Car Scanner

Escáner de automóviles para Android/Chrome, con detector de vehículos en cámara, reconocimiento visual con OpenRouter y backend Supabase.

## Estado del proyecto

- El detector local usa TensorFlow.js + COCO-SSD para localizar autos, camiones y buses.
- Se pueden capturar hasta cuatro fotos del mismo vehículo y enviarlas juntas al modelo con visión.
- El reconocimiento devuelve candidatos probables, observaciones visuales, confianza, versiones y motores posibles; no confirma motorización ni versión exacta solo por imagen.
- Las claves de OpenRouter se guardan cifradas en Supabase y no se exponen en el navegador.
- Las Edge Functions `settings`, `identify`, `chat`, `catalog` y `vin` viven en Supabase.

## Archivos de la aplicación

- `index.html`: interfaz y cámara.
- `settings.js`: autenticación, clave OpenRouter y selector de modelos.
- `identify.js`: envío de capturas y presentación del resultado.
- `config.js`: URL Supabase y clave pública/anon exclusivamente.
- `sw.js`: caché del shell para abrir la interfaz sin conexión.
- `manifest.json` e `icon.svg`: instalación como PWA.

## Configuración de Supabase

En `config.js` solo deben existir `SUPABASE_URL` y la clave pública/anon del proyecto. **Nunca** colocar `service_role`, `sb_secret`, `KEY_ENC_SECRET` ni la clave de OpenRouter en archivos del frontend.

Las Edge Functions necesitan sus secretos de servidor configurados en Supabase:
- `SUPABASE_URL`
- `SUPABASE_SERVICE_ROLE_KEY` (solo servidor)
- `KEY_ENC_SECRET` (secreto aleatorio largo, solo servidor)

Las funciones validan el JWT del usuario y realizan las operaciones privadas en servidor. No se deben exponer las tablas sensibles a acceso anónimo.

## Ejecutar y probar

Servir los archivos desde HTTPS (por ejemplo, GitHub Pages o un hosting estático). La cámara del navegador requiere un contexto seguro y permiso del usuario.

Pruebas manuales recomendadas:
1. Abrir desde Chrome Android y conceder permiso de cámara.
2. Confirmar que detecte un vehículo y permita cambiar cámara.
3. Capturar una a cuatro vistas del mismo vehículo.
4. Verificar que el contador sea correcto y que se puedan borrar las fotos.
5. Identificarse, cargar la clave OpenRouter y seleccionar un modelo con visión.
6. Ejecutar identificación y comprobar que el resultado muestre la cantidad de fotos, confianza y dudas del modelo.
7. Recargar la app y comprobar que el shell esté cacheado; el detector/IA requieren conexión para descargar modelos o consultar servicios externos.

## Privacidad

Las fotos capturadas se mantienen en memoria del navegador. Solo se envían al backend cuando el usuario pulsa **IDENTIFICAR CON JARVIS**. El service worker guarda archivos estáticos de la interfaz, no fotos ni credenciales.
