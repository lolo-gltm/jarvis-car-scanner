// JARVIS Car Scanner · lector VIN con NHTSA vPIC
import { createClient } from "npm:@supabase/supabase-js@2";

const DEFAULT_ALLOWED_ORIGIN = "https://lolo-gltm.github.io";
const ALLOWED_ORIGIN = (Deno.env.get("APP_ALLOWED_ORIGIN") ?? DEFAULT_ALLOWED_ORIGIN).trim() || DEFAULT_ALLOWED_ORIGIN;
const CORS = {
  "Access-Control-Allow-Origin": ALLOWED_ORIGIN,
  "Vary": "Origin",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};
const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...CORS, "Content-Type": "application/json" } });

const admin = createClient(
  Deno.env.get("SUPABASE_URL")!,
  Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!,
  { auth: { persistSession: false } },
);

const text = (v: unknown, max = 180) => String(v ?? "").replace(/[\u0000-\u001f]/g, " ").trim().slice(0, max);
const VIN_RE = /^[A-HJ-NPR-Z0-9]{17}$/;
const SOURCE_URL = "https://vpic.nhtsa.dot.gov/api/";

function valueOf(row: Record<string, unknown>, name: string, max = 180) {
  const raw = text(row[name], max);
  if (!raw || /^not applicable$/i.test(raw) || /^not available$/i.test(raw) || raw === "0") return "";
  return raw;
}
function mapDecoded(row: Record<string, unknown>) {
  const fields: Record<string, string> = {
    manufacturer: valueOf(row, "Manufacturer"),
    make: valueOf(row, "Make"),
    model: valueOf(row, "Model"),
    model_year: valueOf(row, "ModelYear", 8),
    series: valueOf(row, "Series"),
    trim: valueOf(row, "Trim"),
    vehicle_type: valueOf(row, "VehicleType"),
    body_class: valueOf(row, "BodyClass"),
    doors: valueOf(row, "Doors", 12),
    drive_type: valueOf(row, "DriveType"),
    fuel: valueOf(row, "FuelTypePrimary"),
    engine_configuration: valueOf(row, "EngineConfiguration"),
    displacement_l: valueOf(row, "DisplacementL", 20),
    displacement_cc: valueOf(row, "DisplacementCC", 20),
    cylinders: valueOf(row, "EngineCylinders", 12),
    engine_model: valueOf(row, "EngineModel"),
    transmission: valueOf(row, "TransmissionStyle"),
    plant: valueOf(row, "PlantCity"),
    plant_country: valueOf(row, "PlantCountry"),
    plant_company: valueOf(row, "PlantCompanyName"),
    plant_state: valueOf(row, "PlantState"),
  };
  return Object.fromEntries(Object.entries(fields).filter(([, v]) => Boolean(v)));
}
async function throttle(userId: string) {
  const since = new Date(Date.now() - 60 * 60 * 1000).toISOString();
  const { count, error } = await admin.from("rate_events").select("id", { count: "exact", head: true })
    .eq("user_id", userId).eq("action", "decode_vin").gte("created_at", since);
  if (error) throw new Error("rate_limit_check_failed");
  if ((count ?? 0) >= 20) return false;
  const { error: insertError } = await admin.from("rate_events").insert({ user_id: userId, action: "decode_vin" });
  if (insertError) throw new Error("rate_limit_check_failed");
  return true;
}

Deno.serve(async (req: Request) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: CORS });
  if (req.method !== "POST") return json({ error: "metodo_no_permitido" }, 405);

  const origin = req.headers.get("Origin");
  if (origin && origin !== ALLOWED_ORIGIN) return json({ error: "origen_no_permitido" }, 403);

  const token = (req.headers.get("Authorization") ?? "").replace(/^Bearer\s+/i, "");
  if (!token) return json({ error: "no_autenticado" }, 401);
  const { data: userData, error: userError } = await admin.auth.getUser(token);
  if (userError || !userData?.user) return json({ error: "no_autenticado" }, 401);
  const userId = userData.user.id;

  let body: Record<string, unknown>;
  try { body = await req.json(); }
  catch { return json({ error: "json_invalido" }, 400); }

  const vin = text(body.vin, 17).toUpperCase();
  const yearValue = body.model_year === null || body.model_year === undefined || body.model_year === ""
    ? null : Number(body.model_year);
  if (!VIN_RE.test(vin)) return json({ error: "vin_invalido" }, 400);
  if (yearValue !== null && (!Number.isInteger(yearValue) || yearValue < 1981 || yearValue > new Date().getUTCFullYear() + 1)) {
    return json({ error: "anio_invalido" }, 400);
  }

  try {
    if (!(await throttle(userId))) return json({ error: "demasiadas_consultas_vin" }, 429);
    const query = new URLSearchParams({ format: "json" });
    if (yearValue !== null) query.set("modelyear", String(yearValue));
    const endpoint = "https://vpic.nhtsa.dot.gov/api/vehicles/DecodeVinValuesExtended/" +
      encodeURIComponent(vin) + "?" + query.toString();
    const response = await fetch(endpoint, {
      method: "GET",
      headers: { "Accept": "application/json" },
      signal: AbortSignal.timeout(15000),
    });
    if (!response.ok) return json({ error: "nhtsa_no_disponible", status: response.status }, 502);
    const payload = await response.json();
    const row = Array.isArray(payload?.Results) && payload.Results[0] && typeof payload.Results[0] === "object"
      ? payload.Results[0] as Record<string, unknown>
      : {};
    const decoded = mapDecoded(row);
    const rawErrorCode = valueOf(row, "ErrorCode", 200);
    const rawErrorText = valueOf(row, "ErrorText", 500);
    const dataCount = Object.keys(decoded).length;
    const status = dataCount >= 5 ? "decoded" : dataCount > 0 ? "partial" : "not_found";
    const note = status === "decoded"
      ? "NHTSA vPIC devolvió varios campos. Confirmá siempre el resultado con documentación del fabricante."
      : status === "partial"
      ? "NHTSA vPIC devolvió información parcial. La cobertura puede ser limitada según el país y el mercado del vehículo."
      : "NHTSA vPIC no encontró campos suficientes para este VIN. Puede no estar cubierto por la base de datos.";
    const result = {
      schema_version: "jcs_vin_v1",
      provider: "NHTSA vPIC",
      source_url: endpoint,
      status,
      vin,
      decoded,
      api_error_code: rawErrorCode || null,
      api_error_text: rawErrorText || null,
      note,
      fetched_at: new Date().toISOString(),
    };

    const title = text(["VIN", decoded.make, decoded.model, decoded.model_year].filter(Boolean).join(" · "), 180) || "Consulta VIN";
    const { data: scan, error: saveError } = await admin.from("scans").insert({
      user_id: userId,
      kind: "vin",
      vin,
      title,
      confidence: null,
      result,
      photo_paths: [],
    }).select("id").single();

    return json({
      ok: true,
      saved: !saveError && Boolean(scan?.id),
      scan_id: !saveError ? scan?.id ?? null : null,
      status,
      vin,
      decoded,
      note,
      source_url: SOURCE_URL,
      source_endpoint: endpoint,
      api_error_code: rawErrorCode || null,
    });
  } catch (error) {
    const message = error instanceof Error ? error.message : "error_interno";
    if (message === "rate_limit_check_failed") return json({ error: "error_interno" }, 500);
    if (message === "AbortError" || message === "TimeoutError") return json({ error: "nhtsa_timeout" }, 504);
    console.error("decode-vin error:", message);
    return json({ error: "error_interno" }, 500);
  }
});
