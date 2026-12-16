export type OfficialCitation = { title: string; url: string };

export function normalizeCatalogName(value: unknown): string {
  return String(value ?? "").normalize("NFD").replace(/[\u0300-\u036f]/g, "")
    .toLowerCase().replace(/[^a-z0-9]/g, "");
}

export function isAllowedOfficialUrl(rawUrl: unknown, allowedDomains: string[]): boolean {
  if (typeof rawUrl !== "string" || rawUrl.length > 2048) return false;
  try {
    const url = new URL(rawUrl);
    if (url.protocol !== "https:" || url.username || url.password || (url.port && url.port !== "443")) return false;
    const host = url.hostname.toLowerCase().replace(/\.$/, "");
    return allowedDomains.some((domain) => {
      const normalized = String(domain || "").toLowerCase().replace(/^\*\./, "").replace(/\.$/, "");
      return normalized.length > 2 && (host === normalized || host.endsWith("." + normalized));
    });
  } catch {
    return false;
  }
}

export function extractOfficialCitations(message: any, allowedDomains: string[]): OfficialCitation[] {
  const annotations: any[] = [];
  if (Array.isArray(message?.annotations)) annotations.push(...message.annotations);
  for (const part of Array.isArray(message?.content) ? message.content : []) {
    if (Array.isArray(part?.annotations)) annotations.push(...part.annotations);
  }

  const seen = new Set<string>();
  const citations: OfficialCitation[] = [];
  for (const annotation of annotations) {
    if (annotation?.type !== "url_citation") continue;
    const citation = annotation.url_citation ?? annotation;
    const url = String(citation?.url ?? "").trim();
    if (!isAllowedOfficialUrl(url, allowedDomains)) continue;
    const key = url.toLowerCase().replace(/\/$/, "");
    if (seen.has(key)) continue;
    seen.add(key);
    citations.push({
      title: String(citation?.title ?? "").replace(/[\u0000-\u001f]/g, " ").trim().slice(0, 180) || new URL(url).hostname,
      url,
    });
    if (citations.length >= 12) break;
  }
  return citations;
}

export function safeCatalogYear(value: unknown, currentYear = new Date().getUTCFullYear()): number | null {
  const number = Number(value);
  return Number.isInteger(number) && number >= 1886 && number <= currentYear + 2 ? number : null;
}

export function safePositiveNumber(value: unknown, max: number): number | null {
  if (value === null || value === undefined || value === "") return null;
  const number = Number(value);
  return Number.isFinite(number) && number > 0 && number <= max ? number : null;
}

export function safePositiveInteger(value: unknown, max: number): number | null {
  const number = safePositiveNumber(value, max);
  return number !== null && Number.isInteger(number) ? number : null;
}

export function safeText(value: unknown, max = 160): string {
  return String(value ?? "").replace(/[\u0000-\u001f]/g, " ").trim().slice(0, max);
}
