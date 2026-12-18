// JARVIS Car Scanner · Historial privado de escaneos
(() => {
  const $ = (id) => document.getElementById(id);
  const showConfigAction = (visible) => $("historyConfig").classList.toggle("hidden", !visible);
  const formatDate = (value) => {
    const date = new Date(value);
    return Number.isNaN(date.getTime()) ? "Fecha no disponible" : date.toLocaleString("es-AR");
  };
  let historyRequestId = 0;
  const node = (tag, className, text) => {
    const element = document.createElement(tag);
    if (className) element.className = className;
    if (text !== undefined) element.textContent = text;
    return element;
  };

  function buildCard(scan, signedPhotos) {
    const record = scan.result && typeof scan.result === "object" ? scan.result : {};
    const identification = record.identification || record;
    const candidates = Array.isArray(identification.candidates) ? identification.candidates : [];
    const best = candidates[0];
    const card = node("article", "scan-card");
    const heading = node("h3", "scan-title", scan.title || "Escaneo de vehículo");
    const meta = node("p", "scan-meta", formatDate(scan.created_at));
    if (scan.confidence !== null && scan.confidence !== undefined) {
      meta.textContent += " · " + Math.round(Number(scan.confidence) * 100) + "% probable";
    }
    const model = record.openrouter_response?.model || record.openrouter_request?.model;
    if (model) meta.textContent += " · " + model;
    card.append(heading, meta);
    const isVin = scan.kind === "vin";
    const vinData = record.decoded && typeof record.decoded === "object" ? record.decoded : {};
    const openDetail = node("button", "scan-open", isVin ? "VER DECODIFICACIÓN VIN" : "ABRIR FICHA COMPLETA");
    openDetail.type = "button";
    openDetail.style.cssText = "width:100%;margin-top:10px;padding:11px;border:1px solid #00ad6b;border-radius:8px;background:rgba(0,255,156,.07);color:#00ff9c;font:inherit;font-size:10px;letter-spacing:.12em;cursor:pointer";
    openDetail.addEventListener("click", () => {
      const target = isVin
        ? "library.html?tab=vin&scan=" + encodeURIComponent(scan.id)
        : "vehicle.html?id=" + encodeURIComponent(scan.id);
      window.location.assign(target);
    });
    card.append(openDetail);

    if (isVin) {
      const description = [
        [vinData.make, vinData.model].filter(Boolean).join(" "),
        vinData.model_year,
        vinData.series,
        vinData.trim
      ].filter(Boolean).join(" · ");
      card.append(node("p", "scan-description", description || ("VIN consultado: " + (scan.vin || record.vin || "sin dato"))));
    } else if (best) {
      const description = [
        [best.make, best.model].filter(Boolean).join(" "),
        best.generation,
        best.year_estimate || best.years,
        best.body
      ].filter(Boolean).join(" · ");
      if (description) card.append(node("p", "scan-description", description));
    }
    if (Array.isArray(identification.observations) && identification.observations.length) {
      card.append(node("p", "scan-description", "Observaciones: " + identification.observations.join(" · ")));
    }

    if (signedPhotos.length) {
      const gallery = node("div", "scan-photos");
      signedPhotos.forEach(({ url }, index) => {
        const link = node("a", "");
        link.href = url;
        link.target = "_blank";
        link.rel = "noopener noreferrer";
        link.setAttribute("aria-label", "Abrir foto " + (index + 1));
        const image = node("img");
        image.src = url;
        image.alt = "Foto " + (index + 1) + " del escaneo";
        image.loading = "lazy";
        link.append(image);
        gallery.append(link);
      });
      card.append(gallery);
    } else if (scan.photo_paths?.length) {
      card.append(node("p", "scan-warning", "Las fotos están guardadas, pero no se pudieron generar sus enlaces temporales."));
    }

    const details = node("details", "scan-details");
    details.append(node("summary", "", isVin ? "Ver datos guardados de la consulta VIN" : "Ver todo lo enviado y recibido por OpenRouter"));
    const raw = node("pre", "", JSON.stringify({
      openrouter_request: record.openrouter_request || null,
      openrouter_response: record.openrouter_response || null,
      identification,
      photos: record.photos || scan.photo_paths || []
    }, null, 2));
    details.append(raw);
    card.append(details);
    return card;
  }

  async function loadHistory() {
    const requestId = ++historyRequestId;
    const sb = window.JCS_sb;
    const list = $("historyList");
    const status = $("historyStatus");
    list.textContent = "";
    showConfigAction(false);
    if (!sb) {
      status.textContent = "Conectá Supabase desde Configuración.";
      showConfigAction(true);
      return;
    }

    status.textContent = "Verificando sesión…";
    try {
      const { data: auth, error: authError } = await sb.auth.getSession();
      if (authError) throw authError;
      if (requestId !== historyRequestId) return;
      if (!auth?.session) {
        status.textContent = "Iniciá sesión desde Configuración para consultar tu historial privado.";
        showConfigAction(true);
        return;
      }

      status.textContent = "Cargando tus escaneos…";
      const { data: scans, error } = await sb
        .from("scans")
        .select("id,created_at,kind,title,confidence,vin,result,photo_paths")
        .order("created_at", { ascending: false })
        .limit(50);
      if (error) throw error;
      if (requestId !== historyRequestId) return;

      if (!scans?.length) {
        status.textContent = "Todavía no hay escaneos guardados. Cuando identifiques un auto, aparecerá acá con sus fotos.";
        return;
      }

      status.textContent = scans.length + " escaneo(s) guardado(s). Las fotos son privadas y solo se comparten con enlaces temporales.";
      // Generar enlaces en lotes pequeños y preservar el orden del historial.
      for (let offset = 0; offset < scans.length; offset += 10) {
        const batch = await Promise.all(scans.slice(offset, offset + 10).map(async (scan) => {
          const paths = Array.isArray(scan.photo_paths) ? scan.photo_paths.slice(0, 4) : [];
          const signedPhotos = await Promise.all(paths.map(async (path) => {
            const { data, error: signError } = await sb.storage
              .from("scan-photos")
              .createSignedUrl(path, 3600);
            return !signError && data?.signedUrl ? { path, url: data.signedUrl } : null;
          }));
          return { scan, signedPhotos };
        }));
        if (requestId !== historyRequestId) return;
        batch.forEach(({ scan, signedPhotos }) => {
          list.append(buildCard(scan, signedPhotos.filter(Boolean)));
        });
      }
    } catch (error) {
      if (requestId !== historyRequestId) return;
      status.textContent = "No pude cargar el historial: " + (error?.message || "error desconocido");
    }
  }

  $("bHistory").addEventListener("click", async () => {
    $("history").classList.remove("hidden");
    await loadHistory();
  });
  $("historyClose").addEventListener("click", () => $("history").classList.add("hidden"));
  $("historyRefresh").addEventListener("click", loadHistory);
  $("historyConfig").addEventListener("click", () => {
    $("history").classList.add("hidden");
    $("cfg").classList.remove("hidden");
  });
  window.JCS_refreshHistory = () => {
    if (!$("history").classList.contains("hidden")) return loadHistory();
  };
  window.addEventListener("keydown", (event) => {
    if (event.key === "Escape") $("history").classList.add("hidden");
  });
})();
