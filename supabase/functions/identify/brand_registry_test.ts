import {
  extractBrandWebsiteFromEntity,
  extractOfficialDomain,
  extractParentOfficialWebsite,
  parentOrganizationIds,
} from "./brand_registry.ts";

const claim = (value: unknown, rank = "normal") => ({
  rank,
  mainsnak: { snaktype: "value", datavalue: { value } },
});

Deno.test("accepts an exact car-brand entity and its official P856 website", () => {
  const entity = {
    labels: { en: { value: "Aion" } },
    claims: {
      P31: [claim({ id: "Q17412622" })],
      P856: [claim("https://www.aion.com/")],
    },
  };
  const result = extractBrandWebsiteFromEntity(entity, "Aion", "Q123");
  if (!result || result.domain !== "aion.com") throw new Error("official brand website was not resolved");
  if (result.resolution !== "brand_official_website") throw new Error("wrong resolution type");
});

Deno.test("accepts an automotive manufacturer entity", () => {
  const entity = {
    labels: { en: { value: "Chery" } },
    claims: {
      P31: [claim({ id: "Q786820" })],
      P856: [claim("https://www.cheryinternational.com/")],
    },
  };
  const result = extractBrandWebsiteFromEntity(entity, "Chery", "Q456");
  if (!result || result.domain !== "cheryinternational.com") throw new Error("manufacturer website not resolved");
});

Deno.test("rejects a generic manufacturer with no automotive classification", () => {
  const entity = {
    labels: { en: { value: "Chery" } },
    claims: {
      P31: [claim({ id: "Q13235160" })],
      P856: [claim("https://www.cheryinternational.com/")],
    },
  };
  if (extractBrandWebsiteFromEntity(entity, "Chery", "Q457")) {
    throw new Error("accepted a generic manufacturer as an automotive brand");
  }
});

Deno.test("does not accept unrelated entities or imprecise name matches", () => {
  const unrelated = {
    labels: { en: { value: "Aion token" } },
    claims: { P31: [claim({ id: "Q17412622" })], P856: [claim("https://aion.example.com")] },
  };
  if (extractBrandWebsiteFromEntity(unrelated, "Aion", "Q1")) throw new Error("accepted a non-exact name");
  const wrongType = {
    labels: { en: { value: "Aion" } },
    claims: { P31: [claim({ id: "Q5" })], P856: [claim("https://aion.example.com")] },
  };
  if (extractBrandWebsiteFromEntity(wrongType, "Aion", "Q2")) throw new Error("accepted a non-automotive entity");
});

Deno.test("rejects insecure and social-media URLs as official domains", () => {
  for (const url of [
    "http://manufacturer.example",
    "https://facebook.com/brand",
    "https://brand.instagram.com",
    "https://brand.example.evil.test",
    "https://user:pass@brand.example",
    "https://brand.example:8443",
  ]) {
    if (extractOfficialDomain(url)) throw new Error("accepted unsafe URL: " + url);
  }
});

Deno.test("keeps direct subdomains but normalizes www to the official host", () => {
  const result = extractOfficialDomain("https://www.mercedes-benz.com/en/");
  if (!result || result.domain !== "mercedes-benz.com") throw new Error("domain normalization failed");
  if (result.website_url !== "https://www.mercedes-benz.com/en") throw new Error("URL normalization failed");
});

Deno.test("finds official parent-company websites only through linked parent relations", () => {
  const brand = {
    labels: { en: { value: "Cupra" } },
    claims: {
      P31: [claim({ id: "Q17412622" })],
      P749: [claim({ id: "Q156578" })],
      P127: [claim({ id: "Q156578" })],
    },
  };
  const parents = parentOrganizationIds(brand, "Cupra");
  if (parents.length !== 1 || parents[0] !== "Q156578") throw new Error("parent relation was not deduplicated");
  const parent = {
    labels: { en: { value: "Volkswagen Group" } },
    claims: { P856: [claim("https://www.volkswagen-group.com/")] },
  };
  const result = extractParentOfficialWebsite(parent, "Q156578", "Cupra");
  if (!result || result.domain !== "volkswagen-group.com") throw new Error("parent official website not resolved");
  if (result.resolution !== "parent_company_official_website") throw new Error("wrong parent resolution type");
});
