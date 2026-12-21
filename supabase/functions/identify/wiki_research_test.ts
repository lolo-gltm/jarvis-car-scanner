import { assertEquals } from "https://deno.land/std@0.224.0/assert/mod.ts";
import { cleanWikiMarkup, mapWikiFacts, parseWikiInfobox, scoreWikiCandidate, wikipediaPageConfirmsGeneration } from "./wiki_research.ts";

Deno.test("parsea campos de infobox y limpia enlaces/referencias", () => {
  const wikitext = [
    "{{Infobox automobile",
    "| manufacturer = [[Porsche AG]]<ref>source</ref>",
    "| production = 1974–1989",
    "| body_style = {{plainlist|* Coupe|* Targa}}",
    "| wheelbase = {{convert|89.4|in|mm|abbr=on}}",
    "}}",
  ].join("\n");
  const fields = parseWikiInfobox(wikitext);
  assertEquals(fields.find(x => x.key === "manufacturer")?.value, "Porsche AG");
  const facts = mapWikiFacts(fields);
  assertEquals(facts.find(x => x.field === "Fabricante")?.value, "Porsche AG");
  assertEquals(facts.find(x => x.field === "Producción")?.value, "1974–1989");
  assertEquals(facts.find(x => x.field === "Carrocería")?.value, "Coupe; Targa");
  assertEquals(facts.find(x => x.field === "Distancia entre ejes")?.value, "89.4 in");
});

Deno.test("no acepta texto plano como infobox y quita marcado wiki", () => {
  assertEquals(parseWikiInfobox("No hay infobox aquí."), []);
  assertEquals(cleanWikiMarkup("[[Motor bóxer|motor bóxer]] '''6 cilindros'''"), "motor bóxer 6 cilindros");
});

Deno.test("prioriza la generación exacta sobre la ficha general del modelo", () => {
  const candidate = { make: "BMW", model: "1 Series", generation: "E87", years: "2004–2013" };
  const general = scoreWikiCandidate("BMW 1 Series", "The BMW 1 Series has four generations.", candidate);
  const exact = scoreWikiCandidate("BMW 1 Series (E87)", "First generation BMW five-door hatchback.", candidate);
  assertEquals(general, 0);
  if (exact <= 100) throw new Error("La coincidencia exacta de E87 debería puntuar más que una ficha general.");
});

Deno.test("mantiene coincidencias generales cuando no se solicita una generación", () => {
  const score = scoreWikiCandidate("BMW 1 Series", "BMW compact passenger car.", { make: "BMW", model: "1 Series" });
  if (score <= 0) throw new Error("La ficha general debería ser válida para un candidato sin generación.");
});

Deno.test("una ficha general no confirma por sí sola una generación", () => {
  if (wikipediaPageConfirmsGeneration("BMW 1 Series", "E87")) {
    throw new Error("La ficha general no debe asociarse automáticamente a E87.");
  }
  if (!wikipediaPageConfirmsGeneration("BMW 1 Series (E87)", "E87")) {
    throw new Error("El código E87 en el título sí debe confirmar la generación.");
  }
  if (!wikipediaPageConfirmsGeneration("BMW 1 Series 2004-2013", "E87", 2004, 2013)) {
    throw new Error("Los años completos de una generación existente deben confirmarla.");
  }
});
