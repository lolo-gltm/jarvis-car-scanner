import { assertEquals } from "https://deno.land/std@0.224.0/assert/mod.ts";
import { cleanWikiMarkup, mapWikiFacts, parseWikiInfobox } from "./wiki_research.ts";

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
  assertEquals(facts.find(x => x.field === "Carrocería")?.value, "* Coupe; * Targa");
  assertEquals(facts.find(x => x.field === "Distancia entre ejes")?.value, "89.4 in");
});

Deno.test("no acepta texto plano como infobox y quita marcado wiki", () => {
  assertEquals(parseWikiInfobox("No hay infobox aquí."), []);
  assertEquals(cleanWikiMarkup("[[Motor bóxer|motor bóxer]] '''6 cilindros'''"), "motor bóxer 6 cilindros");
});
