import { normalizeCatalogName } from "./catalog_research.ts";

export type WikidataOfficialWebsite = {
  brand_name: string;
  domain: string;
  website_url: string;
  wikidata_qid: string;
  source_url: string;
  resolution: "brand_official_website" | "parent_company_official_website";
};

const AUTOMOTIVE_ENTITY_TYPES = new Set(["Q17412622", "Q786820"]);
const GENERIC_MANUFACTURER_TYPES = new Set(["Q13235160"]);
const BLOCKED_HOSTS = [
  "wikidata.org", "wikipedia.org", "wikimedia.org", "facebook.com",
  "instagram.com", "x.com", "twitter.com", "tiktok.com", "youtube.com",
  "linkedin.com", "linktr.ee", "weibo.com", "vk.com",
];

function claimIds(entity: any, property: string): string[] {
  const claims = Array.isArray(entity?.claims?.[property]) ? entity.claims[property] : [];
  return claims
    .filter((claim: any) => claim?.rank !== "deprecated" && claim?.mainsnak?.snaktype === "value")
    .map((claim: any) => String(claim?.mainsnak?.datavalue?.value?.id ?? ""))
    .filter((value: string) => /^Q\d+$/.test(value));
}

function entityNames(entity: any): string[] {
  const names = Object.values(entity?.labels ?? {})
    .map((value: any) => String(value?.value ?? ""));
  for (const aliases of Object.values(entity?.aliases ?? {})) {
    if (Array.isArray(aliases)) {
      names.push(...aliases.map((value: any) => String(value?.value ?? "")));
    }
  }
  return names.filter(Boolean);
}

function matchesExpectedBrand(entity: any, expectedMake: string): boolean {
  const expected = normalizeCatalogName(expectedMake);
  return Boolean(expected) && entityNames(entity).some((name) => normalizeCatalogName(name) === expected);
}

function officialWebsiteValues(entity: any): string[] {
  const claims = Array.isArray(entity?.claims?.P856) ? entity.claims.P856 : [];
  return claims
    .filter((claim: any) => claim?.rank !== "deprecated" && claim?.mainsnak?.snaktype === "value")
    .sort((a: any, b: any) => Number(b?.rank === "preferred") - Number(a?.rank === "preferred"))
    .map((claim: any) => String(claim?.mainsnak?.datavalue?.value ?? ""))
    .filter(Boolean);
}

export function extractOfficialDomain(rawUrl: unknown): { domain: string; website_url: string } | null {
  if (typeof rawUrl !== "string" || rawUrl.length > 2048) return null;
  try {
    const url = new URL(rawUrl.trim());
    if (url.protocol !== "https:" || url.username || url.password || (url.port && url.port !== "443")) return null;
    const host = url.hostname.toLowerCase().replace(/\.$/, "");
    if (!host || host.length > 253 || host.includes("..")) return null;
    // Never treat reserved documentation/testing namespaces as genuine manufacturer sites.
    const labels = host.split(".");
    if (labels.some((label) => ["example", "test", "invalid", "localhost"].includes(label))) return null;
    if (BLOCKED_HOSTS.some((blocked) => host === blocked || host.endsWith("." + blocked))) return null;
    if (/^\d+(\.\d+){3}$/.test(host) || host.startsWith("[") || !host.includes(".")) return null;
    url.hash = "";
    return {
      domain: host.replace(/^www\./, ""),
      website_url: url.toString().replace(/\/$/, ""),
    };
  } catch {
    return null;
  }
}

export function extractBrandWebsiteFromEntity(
  entity: any,
  expectedMake: string,
  qid: string,
  allowGenericManufacturer = false,
): WikidataOfficialWebsite | null {
  if (!entity || !/^Q\d+$/.test(qid) || !matchesExpectedBrand(entity, expectedMake)) return null;
  const types = new Set(claimIds(entity, "P31"));
  const isAutomotive = [...AUTOMOTIVE_ENTITY_TYPES].some((type) => types.has(type)) ||
    (allowGenericManufacturer && [...GENERIC_MANUFACTURER_TYPES].some((type) => types.has(type)));
  if (!isAutomotive) return null;

  for (const rawUrl of officialWebsiteValues(entity)) {
    const website = extractOfficialDomain(rawUrl);
    if (!website) continue;
    return {
      brand_name: expectedMake,
      ...website,
      wikidata_qid: qid,
      source_url: `https://www.wikidata.org/wiki/${qid}`,
      resolution: "brand_official_website",
    };
  }
  return null;
}

export function parentOrganizationIds(entity: any, expectedMake: string): string[] {
  if (!entity || !matchesExpectedBrand(entity, expectedMake)) return [];
  const parents = [...claimIds(entity, "P749"), ...claimIds(entity, "P127"), ...claimIds(entity, "P361")];
  return [...new Set(parents)].slice(0, 3);
}

export function extractParentOfficialWebsite(
  entity: any,
  parentQid: string,
  expectedMake: string,
): WikidataOfficialWebsite | null {
  if (!entity || !/^Q\d+$/.test(parentQid)) return null;
  for (const rawUrl of officialWebsiteValues(entity)) {
    const website = extractOfficialDomain(rawUrl);
    if (!website) continue;
    return {
      brand_name: expectedMake,
      ...website,
      wikidata_qid: parentQid,
      source_url: `https://www.wikidata.org/wiki/${parentQid}`,
      resolution: "parent_company_official_website",
    };
  }
  return null;
}

async function fetchWikidataEntity(qid: string): Promise<any | null> {
  if (!/^Q\d+$/.test(qid)) return null;
  const response = await fetch(`https://www.wikidata.org/wiki/Special:EntityData/${qid}.json`, {
    headers: { "Accept": "application/json", "User-Agent": "JARVIS-Car-Scanner/1.0" },
    signal: AbortSignal.timeout(6500),
  });
  if (!response.ok) return null;
  const payload = await response.json();
  return payload?.entities?.[qid] ?? null;
}

/**
 * Resolves an unknown make through Wikidata's P856 ("official website") property.
 * For a sub-brand without its own P856, it may use the linked parent company's P856.
 * The returned host is only a search allowlist; technical facts still need citations
 * from that official host before JARVIS persists them.
 */
export async function resolveWikidataOfficialWebsite(
  make: string,
  allowGenericManufacturer = false,
): Promise<WikidataOfficialWebsite | null> {
  const name = String(make ?? "").trim().slice(0, 100);
  if (!name) return null;
  try {
    const searchUrl = new URL("https://www.wikidata.org/w/api.php");
    searchUrl.search = new URLSearchParams({
      action: "wbsearchentities",
      search: name,
      language: "en",
      uselang: "en",
      type: "item",
      limit: "8",
      format: "json",
    }).toString();
    const response = await fetch(searchUrl, {
      headers: { "Accept": "application/json", "User-Agent": "JARVIS-Car-Scanner/1.0" },
      signal: AbortSignal.timeout(6500),
    });
    if (!response.ok) return null;
    const payload = await response.json();
    const results = Array.isArray(payload?.search) ? payload.search.slice(0, 8) : [];
    const entities = await Promise.all(results.map(async (result: any) => ({
      qid: String(result?.id ?? ""),
      entity: await fetchWikidataEntity(String(result?.id ?? "")),
    })));

    for (const item of entities) {
      const website = extractBrandWebsiteFromEntity(item.entity, name, item.qid, allowGenericManufacturer);
      if (website) return website;
    }

    for (const item of entities) {
      if (!item.entity || !matchesExpectedBrand(item.entity, name)) continue;
      const parentIds = parentOrganizationIds(item.entity, name);
      const parents = await Promise.all(parentIds.map(async (qid) => ({
        qid,
        entity: await fetchWikidataEntity(qid),
      })));
      for (const parent of parents) {
        const website = extractParentOfficialWebsite(parent.entity, parent.qid, name);
        if (website) return website;
      }
    }
  } catch {
    return null;
  }
  return null;
}
