# JARVIS Car Scanner

Escáner de automóviles para Android/Chrome, con detector de vehículos en cámara, reconocimiento visual con OpenRouter y backend Supabase.

## Estado del proyecto

- El detector local usa TensorFlow.js + COCO-SSD para localizar autos, camiones y buses.
- Se pueden capturar hasta cuatro fotos del mismo vehículo y enviarlas juntas al modelo con visión.
- El reconocimiento devuelve candidatos probables, observaciones visuales, confianza, versiones y motores posibles; no confirma motorización ni versión exacta solo por imagen.
- Las claves de Groq y OpenRouter se guardan por separado, cifradas en Supabase y nunca se exponen en el navegador. Se puede elegir cuál proveedor usa la identificación.
- Cada identificación correcta guarda las fotos originales enviadas al modelo, el prompt de sistema/usuario, la respuesta, el modelo y el uso informado por OpenRouter en el historial privado de la cuenta.
- Las Edge Functions `settings`, `identify`, `chat`, `catalog` y `vin` viven en Supabase.

## Archivos de la aplicación

- `index.html`: interfaz y cámara.
- `settings.js`: autenticación, dos claves independientes (Groq y OpenRouter), selección de proveedor y modelos.
- `identify.js`: envío de capturas y presentación del resultado.
- `history.js`: historial privado, fotos temporales firmadas y detalle de la solicitud/respuesta de OpenRouter.
- `supabase/functions/identify/`: código versionado de la función de reconocimiento y pruebas unitarias.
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
5. Iniciar sesión, cargar una o ambas claves (Groq y/o OpenRouter) y elegir el proveedor activo.
6. Cargar la lista de modelos con visión gratuitos y seleccionar uno para ese proveedor.
7. Ejecutar identificación y comprobar que el resultado muestre el proveedor utilizado, la cantidad de fotos, confianza y dudas del modelo.
8. Abrir HIST., comprobar que el escaneo y las fotos sigan después de recargar y revisar el detalle guardado del proveedor utilizado.
9. Verificar que una cuenta distinta no pueda consultar la tabla `scans` ni abrir las fotos de otra cuenta.

## Privacidad

Las fotos se mantienen en memoria hasta que el usuario pulsa **IDENTIFICAR CON JARVIS**. Tras una identificación correcta se guardan en el bucket privado `scan-photos`, bajo una carpeta por usuario y escaneo. La tabla `scans` conserva el resultado normalizado, el prompt enviado, la respuesta del proveedor seleccionado, el modelo, el uso de tokens/costo informado y las huellas SHA-256 de las fotos. El historial aplica RLS por usuario y las imágenes se muestran mediante URLs firmadas de duración limitada. No se guardan la clave API, el encabezado Authorization ni tokens de sesión. El service worker no cachea fotos privadas ni respuestas.
