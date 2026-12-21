export type WikiInfoboxField = { key: string; value: string };
export type WikiFact = { field: string; value: string; unit: string | null };

function keyOf(value: string) {
  return value.normalize("NFD").replace(/[\u0300-\u036f]/g, "")
    .toLowerCase().replace(/[^a-z0-9]+/g, "_").replace(/^_+|_+$/g, "");
}

export function wikipediaPageConfirmsGeneration(
  titleValue: string,
  generationValue: string,
  startYear?: number | null,
  endYear?: number | null,
): boolean {
  const title = keyOf(titleValue).replace(/_/g, "");
  const generation = keyOf(generationValue).replace(/_/g, "");
  if (!title || !generation) return false;
  if (generation.length >= 2 && title.includes(generation)) return true;
  return Boolean(startYear && endYear && title.includes(String(startYear)) && title.includes(String(endYear)));
}

export function scoreWikiCandidate(
  titleValue: string,
  snippetValue: string,
  candidate: { make?: string; model?: string; generation?: string; years?: string; year_estimate?: string },
): number {
  const title = keyOf(titleValue).replace(/_/g, "");
  const snippet = keyOf(snippetValue).replace(/_/g, "");
  const make = keyOf(candidate.make ?? "").replace(/_/g, "");
  const model = keyOf(candidate.model ?? "").replace(/_/g, "");
  if (!title || !model || !title.includes(model)) return 0;
  if (make && !title.includes(make) && !snippet.includes(make)) return 0;

  const generation = keyOf(candidate.generation ?? "").replace(/_/g, "");
  const yearText = String(candidate.years ?? candidate.year_estimate ?? "");
  const years = yearText.match(/(?:19|20)\d{2}/g) ?? [];
  let generationScore = 0;
  if (generation) {
    if (title.includes(generation)) generationScore += 90;
    else if (snippet.includes(generation)) generationScore += 45;
    else if (years.length && years.some(year => title.includes(year) || snippet.includes(year))) generationScore += 25;
    else return 0;
  } else if (years.length && years.some(year => title.includes(year) || snippet.includes(year))) {
    generationScore += 15;
  }
  return 100 + (make && title.includes(make) ? 30 : make && snippet.includes(make) ? 15 : 0) + generationScore;
}

export function cleanWikiMarkup(raw: string): string {
  let value = String(raw ?? "")
    .replace(/<!--([\s\S]*?)-->/g, " ")
    .replace(/<ref\b[^>]*\/>/gi, " ")
    .replace(/<ref\b[^>]*>[\s\S]*?<\/ref>/gi, " ")
    .replace(/\[\[([^\]|]+)\|([^\]]+)\]\]/g, "$2")
    .replace(/\[\[([^\]]+)\]\]/g, "$1")
    .replace(/\[(?:https?:\/\/\S+)\s+([^\]]+)\]/g, "$1")
    .replace(/\{\{\s*(?:convert|cvt)\s*\|([^|{}]+)\|([^|{}]+)(?:\|[^{}]*)?\}\}/gi, "$1 $2")
    .replace(/\{\{\s*(?:nowrap|small|plainlist|unbulleted_list|hlist|ubl|flatlist|sortname)\s*\|([^{}]*)\}\}/gi, "$1")
    .replace(/<br\s*\/?\s*>/gi, "; ")
    .replace(/<[^>]+>/g, " ")
    .replace(/&nbsp;|&#160;/gi, " ")
    .replace(/&amp;/gi, "&")
    .replace(/&quot;/gi, '"')
    .replace(/&#39;|&apos;/gi, "'")
    .replace(/'''?/g, "")
    .replace(/\{\{[^{}]*\}\}/g, " ");
  for (let i = 0; i < 3; i++) value = value.replace(/\{\{[^{}]*\}\}/g, " ");
  return value.replace(/[\[\]{}]/g, " ").replace(/\s*\|\s*/g, "; ")
    .replace(/(^|\s)\*\s*/g, "$1").replace(/\s+/g, " ").replace(/\s*;\s*/g, "; ").trim();
}

export function parseWikiInfobox(wikitext: string): WikiInfoboxField[] {
  const source = String(wikitext ?? "");
  const startMatch = /\{\{\s*Infobox\b/i.exec(source);
  if (!startMatch) return [];
  const start = startMatch.index;
  let depth = 0;
  let end = -1;
  for (let i = start; i < source.length - 1; i++) {
    const pair = source.slice(i, i + 2);
    if (pair === "{{") { depth++; i++; continue; }
    if (pair === "}}") {
      depth--; i++;
      if (depth === 0) { end = i + 1; break; }
    }
  }
  if (end < 0) return [];
  const lines = source.slice(start, end).split(/\r?\n/);
  const fields: WikiInfoboxField[] = [];
  let currentKey = "";
  let currentValue: string[] = [];
  const flush = () => {
    if (!currentKey) return;
    const value = cleanWikiMarkup(currentValue.join(" "));
    if (value) fields.push({ key: currentKey.trim(), value: value.slice(0, 500) });
    currentKey = "";
    currentValue = [];
  };
  for (const line of lines.slice(1)) {
    if (/^\s*\}\}\s*$/.test(line)) break;
    const match = /^\s*\|\s*([^=]+?)\s*=\s*(.*)$/.exec(line);
    if (match) {
      flush();
      currentKey = match[1];
      currentValue = [match[2]];
    } else if (currentKey && line.trim()) {
      currentValue.push(line.trim());
    }
  }
  flush();
  return fields;
}

const LABELS: Record<string, string> = {
  manufacturer: "Fabricante", fabricante: "Fabricante", marque: "Fabricante",
  production: "Producción", production_date: "Producción", production_years: "Producción", produccion: "Producción",
  assembly: "Ensamblado en", assembly_plant: "Ensamblado en", ensamblado_en: "Ensamblado en", montaje: "Ensamblado en",
  designer: "Diseñador", designed_by: "Diseñador", diseno: "Diseñador", diseñador: "Diseñador",
  class: "Segmento / clase", vehicle_class: "Segmento / clase", segmento: "Segmento / clase",
  body_style: "Carrocería", body_type: "Carrocería", body: "Carrocería", carroceria: "Carrocería", carroceria_tipo: "Carrocería",
  layout: "Disposición y tracción", drivetrain: "Disposición y tracción", configuration: "Disposición y tracción", disposicion: "Disposición y tracción",
  platform: "Plataforma", plataforma: "Plataforma",
  wheelbase: "Distancia entre ejes", batalla: "Distancia entre ejes", distancia_entre_ejes: "Distancia entre ejes",
  length: "Largo", longitud: "Largo", largo: "Largo",
  width: "Ancho", anchura: "Ancho", ancho: "Ancho",
  height: "Alto", altura: "Alto", alto: "Alto",
  weight: "Peso", curb_weight: "Peso", peso: "Peso",
  engine: "Motor", engines: "Motor", motor: "Motor", motorizacion: "Motor", motor_1: "Motor", motor_2: "Motor",
  transmission: "Transmisión", transmissions: "Transmisión", transmision: "Transmisión", gearbox: "Transmisión",
  power: "Potencia", power_output: "Potencia", horsepower: "Potencia", bhp: "Potencia", potencia: "Potencia",
  torque: "Par motor", max_torque: "Par motor", par_motor: "Par motor",
  top_speed: "Velocidad máxima", maximum_speed: "Velocidad máxima", velocidad_maxima: "Velocidad máxima",
  acceleration: "Aceleración", zero_to_sixty: "Aceleración", aceleracion: "Aceleración",
  fuel_economy: "Consumo", fuel_consumption: "Consumo", consumo: "Consumo",
  fuel_type: "Combustible", fuel: "Combustible", combustible: "Combustible",
  range: "Autonomía", electric_range: "Autonomía", autonomia: "Autonomía",
  related: "Relacionados", related_models: "Relacionados", relacionados: "Relacionados",
  predecessor: "Antecesor", predecessors: "Antecesor", antecesor: "Antecesor",
  successor: "Sucesor", successors: "Sucesor", sucesor: "Sucesor",
};

export function mapWikiFacts(fields: WikiInfoboxField[], limit = 28): WikiFact[] {
  const byField = new Map<string, string[]>();
  for (const item of fields) {
    const key = keyOf(item.key);
    const label = LABELS[key];
    const value = cleanWikiMarkup(item.value);
    if (!label || !value || value.length > 500) continue;
    const values = byField.get(label) ?? [];
    if (!values.includes(value)) values.push(value);
    byField.set(label, values);
  }
  return [...byField.entries()].slice(0, limit).map(([field, values]) => ({
    field, value: values.join("; ").slice(0, 500), unit: null,
  }));
}
