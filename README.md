# JARVIS Car Scanner

Escáner de automóviles para Android/Chrome, con detector de vehículos en cámara, reconocimiento visual con OpenRouter y backend Supabase.

## Estado del proyecto

- El detector local usa TensorFlow.js + COCO-SSD para localizar autos, camiones y buses.
- Se pueden capturar hasta cuatro fotos del mismo vehículo y enviarlas juntas al modelo con visión.
- El reconocimiento devuelve candidatos probables, observaciones visuales, confianza, versiones y motores posibles; no confirma motorización ni versión exacta solo por imagen.
- Las claves de OpenRouter se guardan cifradas en Supabase y no se exponen en el navegador.
- Cada identificación correcta guarda las fotos originales enviadas al modelo, el prompt de sistema/usuario, la respuesta, el modelo y el uso informado por OpenRouter en el historial privado de la cuenta.
- Las Edge Functions `settings` e `identify` gestionan la cuenta/OpenRouter y el escáner visual; `decode-vin` consulta el decodificador NHTSA con sesión autenticada.

## Archivos de la aplicación

- `index.html`: interfaz y cámara.
- `settings.js`: autenticación, clave OpenRouter y selector de modelos.
- `identify.js`: envío de capturas y navegación automática a la ficha del vehículo.
- `vehicle.html`, `vehicle.css`, `vehicle.js`: ficha detallada con galería ampliable, datos identificados, motores posibles, observaciones y candidatos alternativos.
- `history.js`: historial privado, fotos temporales firmadas y detalle de la solicitud/respuesta de OpenRouter.
- `library.html`, `library.css`, `library.js`: catálogo, lector VIN, comparador, modo de inspección y garaje personal.
- `supabase/functions/decode-vin/index.ts`: lector VIN autenticado con NHTSA vPIC; los resultados quedan en `scans` como registros privados.
- `supabase/functions/identify/`: código versionado de la función de reconocimiento y pruebas unitarias.
- `config.js`: URL Supabase y clave pública/anon exclusivamente.
- `sw.js`: caché del shell para abrir la interfaz sin conexión.
- `manifest.json` e `icon.svg`: instalación como PWA.


## Catálogo técnico, VIN y herramientas

El catálogo relaciona marcas, modelos, generaciones, versiones y motores. Las tablas técnicas guardan mercado, fuente y fecha de verificación para no mezclar una estimación visual de OpenRouter con una especificación confirmada. El índice inicial de marcas/modelos es orientativo: sus filas se marcan como `index_only` y no afirman que exista una ficha técnica verificada.

Módulos disponibles en `library.html`:
- Catálogo de marcas/modelos y, cuando estén documentados, generaciones, versiones, motores y especificaciones.
- Lector VIN con la función autenticada `decode-vin`, que consulta NHTSA vPIC y guarda cada consulta en el historial privado `scans`.
- Comparador de versiones que solo muestra valores técnicos presentes en el catálogo.
- Garaje personal por usuario, enlazable a un escaneo previo.
- Inspección con checklist visual/mecánico orientativo e historial privado.

NHTSA vPIC tiene una cobertura centrada en vehículos destinados al mercado de Estados Unidos. Para VIN de otros mercados puede entregar información incompleta o no encontrar datos. Los resultados se deben contrastar con documentación del fabricante.

### Cobertura mundial de marcas

El registro de marcas de automóviles se amplió con el conjunto `catalog/car/makes.json` de VehiclesDB, versión `2026.12.2`: 320 marcas de automóviles (incluye fabricantes activos y marcas históricas) recopiladas a partir de registros de vehículos oficiales de 18 países. Se mantiene su atribución: **Vehicle data by VehiclesDB**, bajo licencia CC BY 4.0. Este conjunto amplía el índice de marcas; no certifica modelos, generaciones ni especificaciones técnicas. Los registros importados quedan como `index_only` hasta que la información técnica se compruebe por separado.

Cuando una marca detectada no tiene un dominio oficial guardado, el backend resuelve la propiedad de sitio oficial `P856` de Wikidata para la entidad automotriz exacta. Si la marca es una submarca sin web propia, puede seguir una relación explícita con su grupo empresarial y obtener la web oficial del grupo. Se guarda la procedencia de esa resolución. La búsqueda técnica posterior queda limitada al dominio obtenido; no se admite un dominio descubierto de un foro, concesionario o sitio genérico. Si no se logra verificar una web oficial, JARVIS marca la búsqueda como pendiente y no inventa fuentes.

El índice abarca los 320 nombres incluidos en ese conjunto y no debe describirse como una lista literalmente exhaustiva de todas las marcas del mundo. OICA sirve como referencia complementaria de fabricantes y producción, mientras que NHTSA vPIC se usa principalmente como apoyo de VIN y fabricantes vinculados al mercado estadounidense.

La función `identify` consulta primero la enciclopedia Supabase para el candidato que detectó OpenRouter. Cuando faltan generaciones, versiones, motores o especificaciones, realiza una segunda petición a OpenRouter con su herramienta `openrouter:web_search`, limitada a dominios oficiales de la marca guardados en `brands.official_domains`. Las búsquedas solo se ejecutan ante faltantes para evitar consultas y costes innecesarios.

Solo se incorporan datos cuya URL aparece como cita de la respuesta de búsqueda y cuyo dominio coincide con la lista oficial permitida. Las versiones, motores y especificaciones requieren su propia cita oficial; no se hereda la fuente de la generación para respaldar cifras técnicas. Si no existe una cita suficiente, el resultado se mantiene como pendiente y no se inventa. Las búsquedas, dominios, citas y cantidad de filas incorporadas quedan guardadas con el escaneo. El modelo seleccionado en OpenRouter debe admitir llamadas a herramientas para ejecutar `openrouter:web_search`; si no las admite o el servicio falla, JARVIS informa que no pudo buscar y conserva los datos pendientes. La búsqueda consume uso/crédito de OpenRouter y solo se ejecuta cuando el catálogo tiene faltantes.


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
7. Tras identificar, comprobar que se abra automáticamente `vehicle.html` y que muestre las fotos, los datos del modelo y las estimaciones.
8. Desde HIST., abrir una ficha anterior y comprobar que cargue sus fotos privadas con enlaces temporales.
9. Revisar el detalle guardado de OpenRouter.
10. Verificar que una cuenta distinta no pueda consultar la tabla `scans` ni abrir las fotos de otra cuenta.

## Privacidad

Las fotos se mantienen en memoria hasta que el usuario pulsa **IDENTIFICAR CON JARVIS**. Tras una identificación correcta se guardan en el bucket privado `scan-photos`, bajo una carpeta por usuario y escaneo. La tabla `scans` conserva el resultado normalizado, el prompt enviado, la respuesta de OpenRouter, el modelo, el uso de tokens/costo informado y las huellas SHA-256 de las fotos. El historial aplica RLS por usuario y las imágenes se muestran mediante URLs firmadas de duración limitada. No se guardan la clave API, el encabezado Authorization ni tokens de sesión. El service worker no cachea fotos privadas ni respuestas.
