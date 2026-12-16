import {
  extractOfficialCitations,
  isAllowedOfficialUrl,
  normalizeCatalogName,
  safeCatalogYear,
  safePositiveNumber,
  safePositiveInteger,
} from "./catalog_research.ts";

Deno.test("official domain accepts the exact hostname and its subdomains", () => {
  const domains = ["bmw.com", "press.bmwgroup.com"];
  if (!isAllowedOfficialUrl("https://www.bmw.com/models", domains)) throw new Error("exact official domain was rejected");
  if (!isAllowedOfficialUrl("https://press.bmwgroup.com/global/article", domains)) throw new Error("official press subdomain was rejected");
});

Deno.test("official domain rejects deceptive, insecure and credentialed URLs", () => {
  const domains = ["bmw.com"];
  for (const url of [
    "https://bmw.com.evil.example/fake",
    "https://notbmw.com/",
    "http://bmw.com/",
    "https://user:pass@bmw.com/",
  ]) {
    if (isAllowedOfficialUrl(url, domains)) throw new Error("untrusted URL accepted: " + url);
  }
});

Deno.test("only official URL citation annotations are retained", () => {
  const message = {
    annotations: [
      { type: "url_citation", url_citation: { title: "BMW Press", url: "https://press.bmwgroup.com/a" } },
      { type: "url_citation", url_citation: { title: "Forum", url: "https://forum.example/a" } },
      { type: "other", url: "https://bmw.com/not-a-citation" },
    ],
  };
  const citations = extractOfficialCitations(message, ["bmw.com", "bmwgroup.com"]);
  if (citations.length !== 1 || citations[0].title !== "BMW Press") throw new Error("citation filtering failed");
});

Deno.test("normalization and numeric validation are conservative", () => {
  if (normalizeCatalogName("Mercedes-Benz") !== "mercedesbenz") throw new Error("normalization failed");
  if (safeCatalogYear("2020", 2026) !== 2020) throw new Error("valid year rejected");
  if (safeCatalogYear("1200", 2026) !== null) throw new Error("invalid year accepted");
  if (safePositiveNumber("250", 1000) !== 250) throw new Error("valid number rejected");
  if (safePositiveNumber("9999", 1000) !== null) throw new Error("out-of-range number accepted");
  if (safePositiveInteger("6", 24) !== 6) throw new Error("valid integer rejected");
  if (safePositiveInteger("6.5", 24) !== null) throw new Error("fractional cylinder count accepted");
});
