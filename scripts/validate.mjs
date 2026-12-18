import { readFile } from "node:fs/promises";
import vm from "node:vm";

const jsFiles = ["config.js", "settings.js", "identify.js", "history.js", "vehicle.js", "library.js", "scanner-core.js", "sw.js"];
const errors = [];

for (const file of jsFiles) {
  try {
    const source = await readFile(file, "utf8");
    new vm.Script(source, { filename: file });
    console.log("OK JS:", file);
  } catch (error) {
    errors.push(file + ": " + error.message);
  }
}

async function validateHtml(file, requiredIds = []) {
  const html = await readFile(file, "utf8");
  const inlineScripts = [...html.matchAll(/<script\b([^>]*)>([\s\S]*?)<\/script>/gi)]
    .filter(match => !/\bsrc\s*=/.test(match[1]) && match[2].trim());
  inlineScripts.forEach((match, index) => {
    try {
      new vm.Script(match[2], { filename: file + ":inline-script-" + (index + 1) });
    } catch (error) {
      errors.push(file + " inline JS " + (index + 1) + ": " + error.message);
    }
  });
  for (const id of requiredIds) {
    if (!html.includes('id="' + id + '"')) errors.push(file + ": falta elemento " + id);
  }
  const ids = [...html.matchAll(/\\bid=["']([^"']+)["']/g)].map(match => match[1]);
  const duplicates = [...new Set(ids.filter((id, index) => ids.indexOf(id) !== index))];
  if (duplicates.length) errors.push(file + ": IDs HTML duplicados: " + duplicates.join(", "));
  return html;
}

try {
  const html = await validateHtml("index.html", ["bHistory", "history", "historyList", "historyClose", "bCap", "bId"]);
  for (const required of ["config.js", "scanner-core.js", "settings.js", "identify.js", "history.js", "sw.js"]) {
    if (!html.includes(required)) errors.push("index.html: falta referencia a " + required);
  }
  if (!html.includes("scannerCore.canCapture") || !html.includes("drawImage(v,0,0,v.videoWidth")) {
    errors.push("index.html: la captura manual debe conservar el encuadre completo y no depender de la detección automática");
  }
  console.log("OK HTML: index.html");
} catch (error) {
  errors.push("index.html: " + error.message);
}

try {
  const html = await validateHtml("vehicle.html", ["vehicleContent", "vehicleTitle", "gallerySection", "photoStage", "photoViewer"]);
  for (const required of ["vehicle.css", "vehicle.js", "config.js"]) {
    if (!html.includes(required)) errors.push("vehicle.html: falta referencia a " + required);
  }
  console.log("OK HTML: vehicle.html");
} catch (error) {
  errors.push("vehicle.html: " + error.message);
}

try {
  const html = await validateHtml("library.html", ["catalogResults", "catBrand", "catModel", "catGeneration", "catVersion", "vinInput", "decodeVin", "inspectionVehicle", "checklist", "compareA", "compareB", "garageList"]);
  for (const required of ["library.css", "library.js", "config.js"]) {
    if (!html.includes(required)) errors.push("library.html: falta referencia a " + required);
  }
  console.log("OK HTML: library.html");
} catch (error) {
  errors.push("library.html: " + error.message);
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
  const publicFiles = ["config.js", "settings.js", "identify.js", "history.js", "vehicle.js", "library.js", "scanner-core.js", "index.html", "vehicle.html", "library.html"];
  for (const file of publicFiles) {
    const source = await readFile(file, "utf8");
    if (/sk-or-[A-Za-z0-9_-]{20,}/i.test(source)) errors.push(file + ": posible clave OpenRouter en el frontend");
    if (/SUPABASE_SERVICE_ROLE_KEY\s*=|KEY_ENC_SECRET\s*=|sb_secret_[A-Za-z0-9_-]{16,}/i.test(source)) {
      errors.push(file + ": posible secreto de servidor en el frontend");
    }
  }
} catch (error) {
  errors.push("privacy check: " + error.message);
}

if (errors.length) {
  console.error("\nVALIDATION FAILED");
  errors.forEach(error => console.error("- " + error));
  process.exitCode = 1;
} else {
  console.log("\nVALIDATION PASSED");
}
