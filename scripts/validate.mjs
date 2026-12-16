import { readFile } from "node:fs/promises";
import vm from "node:vm";

const files = ["config.js", "settings.js", "identify.js", "sw.js"];
const errors = [];

for (const file of files) {
  try {
    const source = await readFile(file, "utf8");
    new vm.Script(source, { filename: file });
    console.log("OK JS:", file);
  } catch (error) {
    errors.push(`${file}: ${error.message}`);
  }
}

let html = "";
try {
  html = await readFile("index.html", "utf8");
  const inlineScripts = [...html.matchAll(/<script\\b([^>]*)>([\\s\\S]*?)<\\/script>/gi)]
    .filter((match) => !/\\bsrc\\s*=/.test(match[1]) && match[2].trim());

  if (!inlineScripts.length) errors.push("index.html: no se encontró el script principal");
  inlineScripts.forEach((match, index) => {
    try {
      new vm.Script(match[2], { filename: `index.html:inline-script-${index + 1}` });
      console.log(`OK inline JS: ${index + 1}`);
    } catch (error) {
      errors.push(`index.html inline JS ${index + 1}: ${error.message}`);
    }
  });

  for (const required of ["config.js", "settings.js", "identify.js", "sw.js"]) {
    if (!html.includes(required)) errors.push(`index.html: falta referencia a ${required}`);
  }
} catch (error) {
  errors.push(`index.html: ${error.message}`);
}

try {
  const manifest = JSON.parse(await readFile("manifest.json", "utf8"));
  if (!manifest.name || !manifest.start_url || manifest.display !== "standalone") {
    errors.push("manifest.json: faltan campos mínimos de PWA");
  } else {
    console.log("OK manifest.json");
  }
} catch (error) {
  errors.push(`manifest.json: ${error.message}`);
}

if (errors.length) {
  console.error("\\nVALIDATION FAILED");
  errors.forEach((error) => console.error("- " + error));
  process.exitCode = 1;
} else {
  console.log("\\nVALIDATION PASSED");
}
