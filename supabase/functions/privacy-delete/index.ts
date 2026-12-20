import { createClient } from "npm:@supabase/supabase-js@2";
import { chunkPaths, isSafeUserObjectPath, splitStorageEntries } from "./privacy_helpers.ts";

const DEFAULT_ALLOWED_ORIGIN = "https://lolo-gltm.github.io";
const ALLOWED_ORIGIN = (Deno.env.get("APP_ALLOWED_ORIGIN") ?? DEFAULT_ALLOWED_ORIGIN).trim() || DEFAULT_ALLOWED_ORIGIN;
const BUCKET = "scan-photos";
const PAGE_SIZE = 1000;
const HOUR_MS = 60 * 60 * 1000;
const CORS = {
  "Access-Control-Allow-Origin": ALLOWED_ORIGIN,
  "Vary": "Origin",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};
const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { ...CORS, "Content-Type": "application/json", "Cache-Control": "no-store" },
  });

const admin = createClient(
  Deno.env.get("SUPABASE_URL")!,
  Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!,
  { auth: { persistSession: false, autoRefreshToken: false } },
);

async function listUserFiles(userId: string, prefix: string, depth = 0): Promise<string[]> {
  if (depth > 4) throw new Error("storage_folder_depth_exceeded");
  const paths: string[] = [];
  for (let offset = 0; ; offset += PAGE_SIZE) {
    const { data, error } = await admin.storage.from(BUCKET).list(prefix, {
      limit: PAGE_SIZE,
      offset,
      sortBy: { column: "name", order: "asc" },
    });
    if (error) throw new Error("storage_list_failed");
    const entries = splitStorageEntries((data ?? []) as { id: string | null; name: string }[]);
    for (const name of entries.files) {
      const path = prefix + "/" + name;
      if (isSafeUserObjectPath(path, userId)) paths.push(path);
    }
    for (const folder of entries.folders) {
      const childPrefix = prefix + "/" + folder;
      if (!isSafeUserObjectPath(childPrefix + "/placeholder", userId)) continue;
      paths.push(...await listUserFiles(userId, childPrefix, depth + 1));
    }
    if ((data ?? []).length < PAGE_SIZE) break;
  }
  return paths;
}

async function readAllUserRows<T>(table: string, columns: string, userId: string): Promise<T[]> {
  const rows: T[] = [];
  for (let offset = 0; ; offset += PAGE_SIZE) {
    const { data, error } = await admin.from(table).select(columns)
      .eq("user_id", userId).range(offset, offset + PAGE_SIZE - 1);
    if (error) throw new Error("user_data_read_failed");
    rows.push(...((data ?? []) as T[]));
    if ((data ?? []).length < PAGE_SIZE) break;
  }
  return rows;
}

async function deleteUserRows(table: string, userId: string): Promise<number> {
  const { data, error } = await admin.from(table).delete().eq("user_id", userId).select("id");
  if (error) throw new Error("user_data_delete_failed");
  return data?.length ?? 0;
}

Deno.serve(async (req: Request) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: CORS });
  if (req.method !== "POST") return json({ error: "metodo_no_permitido" }, 405);
  const origin = req.headers.get("Origin");
  if (origin && origin !== ALLOWED_ORIGIN) return json({ error: "origen_no_permitido" }, 403);

  const bearer = req.headers.get("Authorization") ?? "";
  const tokenMatch = bearer.match(/^Bearer\s+(.+)$/i);
  if (!tokenMatch) return json({ error: "no_autenticado" }, 401);

  const { data: authData, error: authError } = await admin.auth.getUser(tokenMatch[1]);
  if (authError || !authData?.user?.id) return json({ error: "no_autenticado" }, 401);
  const userId = authData.user.id;

  let body: unknown;
  try { body = await req.json(); } catch { return json({ error: "confirmacion_requerida" }, 400); }
  if (!body || typeof body !== "object" || (body as { confirm?: unknown }).confirm !== true) {
    return json({ error: "confirmacion_requerida" }, 400);
  }

  try {
    const [scans, garage] = await Promise.all([
      readAllUserRows<{ vin: string | null; photo_paths: string[] | null }>("scans", "vin,photo_paths", userId),
      readAllUserRows<{ vin: string | null; primary_photo_path: string | null }>("garage_vehicles", "vin,primary_photo_path", userId),
    ]);
    const vins = [...new Set([
      ...scans.map((row) => String(row.vin ?? "").trim().toUpperCase()),
      ...garage.map((row) => String(row.vin ?? "").trim().toUpperCase()),
    ].filter((vin) => /^[A-HJ-NPR-Z0-9]{17}$/.test(vin)))];

    const storagePaths = await listUserFiles(userId, userId);
    const referencedPaths = [
      ...scans.flatMap((row) => Array.isArray(row.photo_paths) ? row.photo_paths : []),
      ...garage.map((row) => row.primary_photo_path ?? ""),
    ].filter((path) => isSafeUserObjectPath(path, userId));
    const allPaths = [...new Set([...storagePaths, ...referencedPaths])];
    for (const batch of chunkPaths(allPaths)) {
      const { error } = await admin.storage.from(BUCKET).remove(batch);
      if (error) throw new Error("storage_delete_failed");
    }

    const inspections = await deleteUserRows("vehicle_inspections", userId);
    const vehicles = await deleteUserRows("garage_vehicles", userId);
    const deletedScans = await deleteUserRows("scans", userId);

    let vinCacheEntries = 0;
    for (const batch of chunkPaths(vins, 500)) {
      const { data, error } = await admin.from("vin_cache").delete().in("vin", batch).select("vin");
      if (error) throw new Error("vin_cache_delete_failed");
      vinCacheEntries += data?.length ?? 0;
    }

    const cutoff = new Date(Date.now() - HOUR_MS).toISOString();
    const { data: expiredEvents, error: rateError } = await admin.from("rate_events")
      .delete().eq("user_id", userId).lt("created_at", cutoff).select("id");
    if (rateError) throw new Error("rate_counter_cleanup_failed");

    const { count: recentRateEvents, error: countError } = await admin.from("rate_events")
      .select("id", { count: "exact", head: true }).eq("user_id", userId).gte("created_at", cutoff);
    if (countError) throw new Error("rate_counter_check_failed");

    return json({
      ok: true,
      deleted: {
        scans: deletedScans, photos: allPaths.length, garage_vehicles: vehicles,
        inspections, vin_cache_entries: vinCacheEntries, expired_rate_events: expiredEvents?.length ?? 0,
      },
      retained: { recent_rate_events: recentRateEvents ?? 0, rate_limit_window_minutes: 60, account_and_ai_key: true },
    });
  } catch (error) {
    const code = error instanceof Error ? error.message : "error_interno";
    const allowed = [
      "storage_folder_depth_exceeded", "storage_list_failed", "storage_delete_failed",
      "user_data_read_failed", "user_data_delete_failed", "vin_cache_delete_failed",
      "rate_counter_cleanup_failed", "rate_counter_check_failed",
    ];
    return json({ error: allowed.includes(code) ? code : "error_interno" }, 500);
  }
});
