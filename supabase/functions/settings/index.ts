// JARVIS Car Scanner · Edge Function "settings" v2
// Clave Groq cifrada, modelo de visión, consentimiento de búsqueda, borrado de datos y cuenta.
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

async function cryptoKey() {
  const secret = Deno.env.get("KEY_ENC_SECRET");
  if (!secret || secret.length < 24) throw new Error("server_misconfigured");
  const hash = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(secret));
  return crypto.subtle.importKey("raw", hash, "AES-GCM", false, ["encrypt", "decrypt"]);
}
function toB64(u8: Uint8Array) {
  let s = "";
  u8.forEach((b) => (s += String.fromCharCode(b)));
  return btoa(s);
}
function fromB64(s: string) {
  const bin = atob(s);
  const u = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) u[i] = bin.charCodeAt(i);
  return u;
}
async function encrypt(plain: string) {
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const ct = new Uint8Array(
    await crypto.subtle.encrypt({ name: "AES-GCM", iv }, await cryptoKey(), new TextEncoder().encode(plain)),
  );
  const out = new Uint8Array(iv.length + ct.length);
  out.set(iv);
  out.set(ct, iv.length);
  return toB64(out);
}
async function decrypt(b64: string) {
  const raw = fromB64(b64);
  const pt = await crypto.subtle.decrypt({ name: "AES-GCM", iv: raw.slice(0, 12) }, await cryptoKey(), raw.slice(12));
  return new TextDecoder().decode(pt);
}

const GROQ_VISION_MODELS = [
  { id: "qwen/qwen3.8-27b", name: "Groq · Qwen 3.8 27B (visión)", max_images: 3 },
];
const isGroqVisionModel = (id: string) => GROQ_VISION_MODELS.some((m) => m.id === id);

async function throttle(uid: string, action: string, max: number) {
  const since = new Date(Date.now() - 60 * 60 * 1000).toISOString();
  const { count } = await admin
    .from("rate_events")
    .select("id", { count: "exact", head: true })
    .eq("user_id", uid)
    .eq("action", action)
    .gte("created_at", since);
  if ((count ?? 0) >= max) return false;
  await admin.from("rate_events").insert({ user_id: uid, action });
  return true;
}


async function openRouterVisionModels(apiKey: string) {
  let response: Response;
  try {
    response = await fetch("https://openrouter.ai/api/v1/models", {
      headers: { Authorization: `Bearer ${apiKey}` },
      signal: AbortSignal.timeout(15_000),
    });
  } catch {
    throw new Error("openrouter_no_disponible");
  }
  if (!response.ok) {
    if (response.status === 401) throw new Error("clave_rechazada_por_openrouter");
    throw new Error("openrouter_no_disponible");
  }
  const payload = await response.json();
  const rows = Array.isArray(payload?.data) ? payload.data : [];
  return rows
    .filter((model: any) => {
      const modalities = model?.architecture?.input_modalities ?? model?.input_modalities ?? [];
      const promptPrice = Number(model?.pricing?.prompt);
      const completionPrice = Number(model?.pricing?.completion);
      return modalities.includes("image") &&
        Number.isFinite(promptPrice) && Number.isFinite(completionPrice) &&
        promptPrice === 0 && completionPrice === 0;
    })
    .map((model: any) => ({
      id: String(model.id ?? ""),
      name: String(model.name ?? model.id ?? "Modelo OpenRouter"),
      in_per_m: 0,
      out_per_m: 0,
      max_images: 4,
    }))
    .filter((model: any) => model.id)
    .sort((a: any, b: any) => a.name.localeCompare(b.name));
}

const PHOTO_BUCKET = "scan-photos";

// Lista todas las fotos del usuario en Storage (uid/escaneo/n.jpg), aunque no figuren en la base.
async function listUserPhotoPaths(uid: string): Promise<string[]> {
  const found: string[] = [];
  const folders = [uid];
  while (folders.length) {
    const folder = folders.pop()!;
    for (let offset = 0; ; offset += 1000) {
      const { data, error } = await admin.storage.from(PHOTO_BUCKET).list(folder, { limit: 1000, offset });
      if (error) throw new Error("storage_list_failed");
      const items = data ?? [];
      for (const item of items) {
        const path = folder + "/" + item.name;
        if (item.id) found.push(path);
        else folders.push(path);
      }
      if (items.length < 1000) break;
    }
  }
  return found;
}

async function countRows(table: string, uid: string): Promise<number> {
  const { count, error } = await admin.from(table).select("user_id", { count: "exact", head: true }).eq("user_id", uid);
  if (error) throw new Error("db_error");
  return count ?? 0;
}

// Borra el historial y todos los registros de consultas del usuario: escaneos (con la petición
// y la respuesta de la IA guardadas), fotos, inspecciones ligadas a escaneos y el registro de
// cada consulta (rate_events). No toca la clave ni la configuración ni el garaje.
// Si algo no se pudo borrar, complete es false y la acción no se da por terminada.
async function wipeHistory(uid: string) {
  const { data: scanRows, error: readError } = await admin.from("scans").select("photo_paths").eq("user_id", uid);
  if (readError) throw new Error("db_error");
  const knownPaths = [
    ...(await listUserPhotoPaths(uid)),
    ...(scanRows ?? []).flatMap((row: any) => row.photo_paths ?? []),
  ];
  // Solo se borran rutas dentro de la carpeta del propio usuario.
  const ownPaths = [...new Set<string>(knownPaths)].filter((path) => path.startsWith(uid + "/"));

  const { data: inspections, error: inspectionError } = await admin
    .from("vehicle_inspections").delete().eq("user_id", uid).select("user_id");
  if (inspectionError) throw new Error("db_error");
  const { data: scans, error: scanError } = await admin
    .from("scans").delete().eq("user_id", uid).select("user_id");
  if (scanError) throw new Error("db_error");
  const { data: events, error: eventError } = await admin
    .from("rate_events").delete().eq("user_id", uid).select("user_id");
  if (eventError) throw new Error("db_error");

  let photosDeleted = 0;
  let photosFailed = 0;
  for (let i = 0; i < ownPaths.length; i += 100) {
    const batch = ownPaths.slice(i, i + 100);
    const { data, error } = await admin.storage.from(PHOTO_BUCKET).remove(batch);
    if (error) photosFailed += batch.length;
    else photosDeleted += (data ?? []).length;
  }

  const remaining = {
    scans: await countRows("scans", uid),
    query_events: await countRows("rate_events", uid),
    inspections: await countRows("vehicle_inspections", uid),
    photos: (await listUserPhotoPaths(uid)).length,
  };
  return {
    complete: Object.values(remaining).every((n) => n === 0),
    deleted: {
      scans: scans?.length ?? 0,
      photos: photosDeleted,
      query_events: events?.length ?? 0,
      inspections: inspections?.length ?? 0,
    },
    photos_failed: photosFailed,
    remaining,
  };
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: CORS });
  if (req.method !== "POST") return json({ error: "metodo_no_permitido" }, 405);

  const token = (req.headers.get("Authorization") ?? "").replace(/^Bearer\s+/i, "");
  const { data: u, error: ue } = await admin.auth.getUser(token);
  if (ue || !u?.user) return json({ error: "no_autenticado" }, 401);
  const uid = u.user.id;

  let body: any;
  try {
    body = await req.json();
  } catch {
    return json({ error: "json_invalido" }, 400);
  }

  try {
    switch (body.action) {
      case "get": {
        const { data, error } = await admin
          .from("user_settings")
          .select("model, ai_provider, groq_key_enc, groq_key_last4, openrouter_key_enc, key_last4")
          .eq("user_id", uid)
          .maybeSingle();
        if (error) throw new Error("db_error");
        const provider = data?.ai_provider === "openrouter" ? "openrouter" : "groq";
        return json({
          model: data?.model ?? null,
          provider,
          groq: { hasKey: !!data?.groq_key_enc, last4: data?.groq_key_last4 ?? null },
          openrouter: { hasKey: !!data?.openrouter_key_enc, last4: data?.key_last4 ?? null },
        });
      }

      case "whoami": {
        const { data } = await admin.from("admins").select("user_id").eq("user_id", uid).maybeSingle();
        return json({ is_admin: !!data });
      }

      case "save_key": {
        const provider = body.provider === "openrouter" ? "openrouter" : body.provider === "groq" ? "groq" : null;
        if (!provider) return json({ error: "proveedor_no_disponible" }, 400);
        const key = String(body.key ?? "").trim();
        const validFormat = provider === "groq"
          ? /^gsk_[A-Za-z0-9]{20,200}$/.test(key)
          : /^sk-or-v1-[a-f0-9]{64}$/i.test(key);
        if (!validFormat) return json({ error: provider === "groq" ? "formato_de_clave_groq_invalido" : "formato_de_clave_openrouter_invalido" }, 400);
        if (!(await throttle(uid, "save_key_" + provider, 10))) return json({ error: "demasiados_intentos" }, 429);

        let validation: Response;
        try {
          validation = await fetch(
            provider === "groq" ? "https://api.groq.com/openai/v1/models" : "https://openrouter.ai/api/v1/key",
            { headers: { Authorization: `Bearer ${key}` }, signal: AbortSignal.timeout(15_000) },
          );
        } catch {
          return json({ error: provider === "groq" ? "groq_no_disponible" : "openrouter_no_disponible" }, 502);
        }
        if (!validation.ok) {
          return json({ error: provider === "groq" ? "clave_rechazada_por_groq" : "clave_rechazada_por_openrouter" }, 400);
        }

        if (provider === "groq") {
          const { error } = await admin.from("user_settings").upsert({
            user_id: uid,
            groq_key_enc: await encrypt(key),
            groq_key_last4: key.slice(-4),
            updated_at: new Date().toISOString(),
          });
          if (error) throw new Error("db_error");
        } else {
          const { error } = await admin.from("user_settings").upsert({
            user_id: uid,
            openrouter_key_enc: await encrypt(key),
            key_last4: key.slice(-4),
            updated_at: new Date().toISOString(),
          });
          if (error) throw new Error("db_error");
        }
        return json({ ok: true, provider, last4: key.slice(-4) });
      }

      case "delete_key": {
        const provider = body.provider === "openrouter" ? "openrouter" : body.provider === "groq" ? "groq" : null;
        if (!provider) return json({ error: "proveedor_no_disponible" }, 400);
        if (provider === "groq") {
          const { error } = await admin.from("user_settings").upsert({
            user_id: uid,
            groq_key_enc: null,
            groq_key_last4: null,
            updated_at: new Date().toISOString(),
          });
          if (error) throw new Error("db_error");
        } else {
          const { error } = await admin.from("user_settings").upsert({
            user_id: uid,
            openrouter_key_enc: null,
            key_last4: null,
            updated_at: new Date().toISOString(),
          });
          if (error) throw new Error("db_error");
        }
        return json({ ok: true, provider });
      }

      case "set_provider": {
        const provider = body.provider === "openrouter" ? "openrouter" : body.provider === "groq" ? "groq" : null;
        if (!provider) return json({ error: "proveedor_no_disponible" }, 400);
        // Un modelo de otro proveedor no debe reutilizarse al cambiar de proveedor.
        const { error } = await admin.from("user_settings").upsert({
          user_id: uid, ai_provider: provider, model: null, updated_at: new Date().toISOString(),
        });
        if (error) throw new Error("db_error");
        return json({ ok: true, provider });
      }

      case "set_model": {
        const provider = body.provider === "openrouter" ? "openrouter" : body.provider === "groq" ? "groq" : null;
        const model = String(body.model ?? "").trim();
        if (!provider || model.length > 180) return json({ error: "modelo_invalido" }, 400);
        if (provider === "groq" && !isGroqVisionModel(model)) return json({ error: "modelo_invalido" }, 400);
        if (provider === "openrouter") {
          const { data: st, error: readError } = await admin.from("user_settings")
            .select("openrouter_key_enc").eq("user_id", uid).maybeSingle();
          if (readError) throw new Error("db_error");
          if (!st?.openrouter_key_enc) return json({ error: "sin_clave_openrouter" }, 400);
          const models = await openRouterVisionModels(await decrypt(st.openrouter_key_enc));
          if (!models.some((entry: any) => entry.id === model)) return json({ error: "modelo_no_gratuito_o_sin_vision" }, 400);
        }
        const { error } = await admin.from("user_settings").upsert({
          user_id: uid, model, ai_provider: provider, updated_at: new Date().toISOString(),
        });
        if (error) throw new Error("db_error");
        return json({ ok: true, model, provider });
      }

      case "list_models": {
        if (!(await throttle(uid, "list_models", 30))) return json({ error: "demasiados_intentos" }, 429);
        const provider = body.provider === "openrouter" ? "openrouter" : body.provider === "groq" ? "groq" : null;
        if (!provider) return json({ error: "proveedor_no_disponible" }, 400);
        if (provider === "groq") {
          return json({
            provider,
            models: GROQ_VISION_MODELS.map((model) => ({
              id: model.id, name: model.name, in_per_m: 0, out_per_m: 0, max_images: model.max_images,
            })),
          });
        }
        const { data: st, error } = await admin.from("user_settings")
          .select("openrouter_key_enc").eq("user_id", uid).maybeSingle();
        if (error) throw new Error("db_error");
        if (!st?.openrouter_key_enc) return json({ error: "sin_clave_openrouter" }, 400);
        const models = await openRouterVisionModels(await decrypt(st.openrouter_key_enc));
        return json({ provider, models });
      }

      case "delete_history": {
        if (body.confirm !== "BORRAR") return json({ error: "confirmacion_requerida" }, 400);
        const summary = await wipeHistory(uid);
        if (!summary.complete) return json({ error: "borrado_incompleto", ...summary }, 500);
        return json({ ok: true, ...summary });
      }

      case "delete_data": {
        if (body.confirm !== "BORRAR") return json({ error: "confirmacion_requerida" }, 400);
        const summary = await wipeHistory(uid);
        if (!summary.complete) return json({ error: "borrado_incompleto", ...summary }, 500);
        const { error: settingsError } = await admin.from("user_settings").delete().eq("user_id", uid);
        if (settingsError) throw new Error("db_error");
        return json({ ok: true, ...summary });
      }

      case "delete_account": {
        if (body.confirm !== "BORRAR") return json({ error: "confirmacion_requerida" }, 400);
        const summary = await wipeHistory(uid);
        // Sin borrado completo no se elimina la cuenta: así no quedan fotos huérfanas.
        if (!summary.complete) return json({ error: "borrado_incompleto", ...summary }, 500);
        const { error: settingsError } = await admin.from("user_settings").delete().eq("user_id", uid);
        if (settingsError) throw new Error("db_error");
        const { error } = await admin.auth.admin.deleteUser(uid);
        if (error) throw new Error("db_error");
        return json({ ok: true });
      }

      default:
        return json({ error: "accion_desconocida" }, 400);
    }
  } catch (e) {
    console.error("settings error:", (e as Error).message);
    return json({ error: (e as Error).message === "server_misconfigured" ? "server_misconfigured" : "error_interno" }, 500);
  }
});
