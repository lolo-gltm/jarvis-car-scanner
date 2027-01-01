import { readFile } from "node:fs/promises";
import vm from "node:vm";

const files = ["config.js", "settings.js", "identify.js", "history.js", "scanner-core.js", "sw.js", "fullsheet.js"];
const errors = [];

for (const file of files) {
  try {
    const source = await readFile(file, "utf8");
    new vm.Script(source, { filename: file });
    console.log("OK JS:", file);
  } catch (error) {
    errors.push(file + ": " + error.message);
  }
}

try {
  const html = await readFile("index.html", "utf8");
  const inlineScripts = [...html.matchAll(/<script\b([^>]*)>([\s\S]*?)<\/script>/gi)]
    .filter((match) => !/\bsrc\s*=/.test(match[1]) && match[2].trim());

  if (!inlineScripts.length) errors.push("index.html: no se encontró el script principal");
  inlineScripts.forEach((match, index) => {
    try {
      new vm.Script(match[2], { filename: "index.html:inline-script-" + (index + 1) });
      console.log("OK inline JS:", index + 1);
    } catch (error) {
      errors.push("index.html inline JS " + (index + 1) + ": " + error.message);
    }
  });

  for (const required of ["config.js", "settings.js", "identify.js", "history.js", "sw.js"]) {
    if (!html.includes(required)) errors.push("index.html: falta referencia a " + required);
  }
  const ids = [...html.matchAll(/\bid=["']([^"']+)["']/g)].map((match) => match[1]);
  const duplicates = [...new Set(ids.filter((id,index) => ids.indexOf(id)!==index))];
  if (duplicates.length) errors.push("index.html: IDs duplicados: " + duplicates.join(", "));
  if (!html.includes("scannerCore.canCapture") || !html.includes("drawImage(v,0,0,v.videoWidth")) {
    errors.push("index.html: la captura debe conservar la foto completa y no depender del detector");
  }
  for (const elementId of ["bHistory", "history", "historyList", "historyClose", "historyDelete"]) {
    if (!html.includes('id="' + elementId + '"')) errors.push("index.html: falta elemento " + elementId);
  }
  const historySource = await readFile("history.js", "utf8");
  if (!historySource.includes('"delete_history"') || !historySource.includes('confirm: "BORRAR"')) {
    errors.push("history.js: el borrado del historial debe usar delete_history y pedir confirmación BORRAR");
  }
} catch (error) {
  errors.push("index.html: " + error.message);
}

try {
  const manifest = JSON.parse(await readFile("manifest.json", "utf8"));
  if (!manifest.name || !manifest.start_url || manifest.display !== "standalone") {
    errors.push("manifest.json: faltan campos mínimos de PWA");
  } else {
    console.log("OK manifest.json");
  }
} catch (error) {
  errors.push("manifest.json: " + error.message);
}

try {
  const identifyBackend = await readFile("supabase/functions/identify/index.ts", "utf8");
  if (!identifyBackend.includes("https://api.groq.com/openai/v1/chat/completions")) errors.push("identify backend: falta Groq para la identificación visual");
  if (!identifyBackend.includes("https://openrouter.ai/api/v1/chat/completions")) errors.push("identify backend: falta OpenRouter como proveedor alternativo");
  const identifyOpenRouterEndpoints = [...identifyBackend.matchAll(/https:\/\/openrouter\.ai\/[^\\s"'\x60]+/g)].map((match) => match[0].replace(/[),;]+$/, ""));
  if (identifyOpenRouterEndpoints.some((url) => url !== "https://openrouter.ai/api/v1/chat/completions")) {
    errors.push("identify backend: hay un endpoint de OpenRouter no autorizado");
  }
  if (identifyBackend.includes("browser_search") || identifyBackend.includes("openai/gpt-oss-20b")) errors.push("identify backend: la búsqueda gratuita no debe usar herramientas o modelos facturables de Groq");
  if (!identifyBackend.includes("wikipedia.org/w/api.php")) errors.push("identify backend: falta la consulta pública gratuita de Wikipedia");
  if (!identifyBackend.includes("runFreePublicResearch")) errors.push("identify backend: falta guardar los datos recuperados desde fuentes públicas");
  if (!identifyBackend.includes("catalog_public_research")) errors.push("identify backend: falta el límite de consultas públicas");

  const wikiHelpers = await readFile("supabase/functions/identify/wiki_research.ts", "utf8");
  if (!wikiHelpers.includes("parseWikiInfobox") || !wikiHelpers.includes("mapWikiFacts")) errors.push("wiki research: falta el parser de fichas técnicas Wikipedia");

  const settingsBackend = await readFile("supabase/functions/settings/index.ts", "utf8");
  if (!settingsBackend.includes("https://openrouter.ai/api/v1/key")) errors.push("settings backend: falta validar la clave OpenRouter");
  if (!settingsBackend.includes("https://openrouter.ai/api/v1/models")) errors.push("settings backend: falta listar modelos gratuitos con visión de OpenRouter");
  const settingsOpenRouterEndpoints = [...settingsBackend.matchAll(/https:\/\/openrouter\.ai\/[^\\s"'\x60]+/g)].map((match) => match[0].replace(/[),;]+$/, ""));
  if (settingsOpenRouterEndpoints.some((url) =>
    url !== "https://openrouter.ai/api/v1/key" && url !== "https://openrouter.ai/api/v1/models"
  )) errors.push("settings backend: hay un endpoint de OpenRouter no autorizado");
  if (settingsBackend.includes("set_catalog_search") || settingsBackend.includes("catalog_web_search_enabled")) errors.push("settings backend: quedó el interruptor obsoleto de búsqueda de pago");
  if (!settingsBackend.includes("https://api.groq.com/openai/v1/models")) errors.push("settings backend: falta validar la clave Groq");
  if (!settingsBackend.includes("groq_key_enc") || !settingsBackend.includes("openrouter_key_enc")) {
    errors.push("settings backend: las claves de ambos proveedores deben guardarse cifradas y separadas");
  }
  if (!settingsBackend.includes('modalities.includes("image")') || !settingsBackend.includes("promptPrice === 0") || !settingsBackend.includes("completionPrice === 0")) {
    errors.push("settings backend: OpenRouter debe filtrar modelos con visión y gratuitos");
  }

  if (!settingsBackend.includes('case "set_provider"')) errors.push("settings backend: falta el selector de proveedor");
  if (!identifyBackend.includes('st?.ai_provider === "openrouter"') || !identifyBackend.includes("st?.openrouter_key_enc")) {
    errors.push("identify backend: no selecciona la clave correspondiente al proveedor activo");
  }

  const publicFiles = ["config.js", "settings.js", "identify.js", "history.js", "scanner-core.js", "index.html"];
  for (const file of publicFiles) {
    const source = await readFile(file, "utf8");
    if (/sk-or-[A-Za-z0-9_-]{20,}/i.test(source)) errors.push(file + ": posible clave OpenRouter en el frontend");
    if (/SUPABASE_SERVICE_ROLE_KEY\s*=|KEY_ENC_SECRET\s*=|sb_secret_[A-Za-z0-9_-]{16,}/i.test(source)) {
      errors.push(file + ": posible secreto de servidor en el frontend");
    }
    // El frontend nunca borra el historial del usuario: el borrado total existe solo en la función settings (y pide confirmación ahí).
    if (/delete_data|from\(\s*["']scans["']\s*\)\s*\.delete\(/.test(source)) {
      errors.push(file + ": el frontend no puede borrar escaneos guardados");
    }
  }
} catch (error) {
  errors.push("privacy check: " + error.message);
}

if (errors.length) {
  console.error("\nVALIDATION FAILED");
  errors.forEach((error) => console.error("- " + error));
  process.exitCode = 1;
} else {
  console.log("\nVALIDATION PASSED");
}
