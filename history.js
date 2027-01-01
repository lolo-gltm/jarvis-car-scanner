// JARVIS Car Scanner · Historial privado y borrado de datos personales
(() => {
  const $ = (id) => document.getElementById(id);
  let historyRequestId = 0;
  let clearing = false;
  const showConfigAction = (visible) => $("historyConfig").classList.toggle("hidden", !visible);
  const formatDate = (value) => {
    const date = new Date(value);
    return Number.isNaN(date.getTime()) ? "Fecha no disponible" : date.toLocaleString("es-AR");
  };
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
    const model = record.openrouter_response?.model || record.openrouter_request?.model;
    const provider = record.provider || record.openrouter_request?.provider;
    if (provider) meta.textContent += " · " + String(provider).toUpperCase();
    if (model) meta.textContent += " · " + model;
    card.append(heading, meta);

    if (best) {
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

    if (typeof window.JCS_renderResult === "function" && (candidates.length || identification.catalog)) {
      const open = node("button", "scan-open", "ABRIR FICHA");
      open.type = "button";
      const view = node("div", "scan-result hidden");
      open.addEventListener("click", () => {
        if (!view.dataset.ready) { view.innerHTML = window.JCS_renderResult(identification); view.dataset.ready = "1"; }
        const hidden = view.classList.toggle("hidden");
        open.textContent = hidden ? "ABRIR FICHA" : "CERRAR FICHA";
      });
      card.append(open, view);
    }

    const details = node("details", "scan-details");
    details.append(node("summary", "", "Ver detalles técnicos del análisis de IA"));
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
      const { data: scans, error } = await sb.from("scans")
        .select("id,created_at,kind,title,confidence,vin,result,photo_paths")
        .order("created_at", { ascending: false }).limit(50);
      if (error) throw error;
      if (requestId !== historyRequestId) return;

      if (!scans?.length) {
        status.textContent = "Todavía no hay escaneos guardados. Cuando identifiques un vehículo, aparecerá acá.";
        return;
      }

      status.textContent = scans.length + " escaneo(s) guardado(s). Las fotos son privadas y solo se comparten con enlaces temporales.";
      for (let offset = 0; offset < scans.length; offset += 10) {
        const batch = await Promise.all(scans.slice(offset, offset + 10).map(async (scan) => {
          const paths = Array.isArray(scan.photo_paths) ? scan.photo_paths.slice(0, 4) : [];
          const signedPhotos = await Promise.all(paths.map(async (path) => {
            const { data, error: signError } = await sb.storage.from("scan-photos").createSignedUrl(path, 3600);
            return !signError && data?.signedUrl ? { path, url: data.signedUrl } : null;
          }));
          return { scan, signedPhotos };
        }));
        if (requestId !== historyRequestId) return;
        batch.forEach(({ scan, signedPhotos }) => list.append(buildCard(scan, signedPhotos.filter(Boolean))));
      }
    } catch (error) {
      if (requestId !== historyRequestId) return;
      status.textContent = "No pude cargar el historial: " + (error?.message || "error desconocido");
    }
  }

  async function clearAllUserData() {
    if (clearing) return;
    const sb = window.JCS_sb;
    if (!sb) {
      $("historyStatus").textContent = "Conectá Supabase desde Configuración.";
      showConfigAction(true);
      return;
    }
    if (typeof window.JCS_isIdentificationBusy === "function" && window.JCS_isIdentificationBusy()) {
      $("historyStatus").textContent = "Esperá a que termine la identificación antes de borrar los datos.";
      return;
    }

    const confirmed = window.confirm(
      "¿Borrar permanentemente todos tus datos guardados por JARVIS?\n\n" +
      "Se eliminarán escaneos, solicitudes y respuestas de IA guardadas, fotos, consultas VIN, vehículos del garaje e inspecciones. " +
      "También se quitarán las entradas de caché VIN relacionadas.\n\n" +
      "Tu cuenta, claves de Groq y OpenRouter cifradas y modelo elegido se conservarán. Los contadores anti-abuso de los últimos 60 minutos se mantienen hasta que caduquen. " +
      "Esta acción no puede borrar registros internos de OpenRouter ni logs técnicos externos. No se puede deshacer."
    );
    if (!confirmed) return;

    clearing = true;
    historyRequestId += 1;
    const button = $("historyClear");
    const previousLabel = button.textContent;
    button.disabled = true;
    button.textContent = "BORRANDO…";
    $("historyList").textContent = "";
    $("historyStatus").textContent = "Borrando tus datos guardados y archivos privados…";
    showConfigAction(false);

    try {
      const { data, error } = await sb.functions.invoke("privacy-delete", { body: { confirm: true } });
      if (error) {
        let code = error.message || "error_interno";
        try {
          const details = await error.context.json();
          code = details.error || code;
        } catch (_) {}
        const messages = {
          no_autenticado: "Tu sesión venció. Ingresá otra vez y repetí el borrado.",
          storage_list_failed: "No se pudieron revisar todas tus fotos privadas. No se borró el historial de la base de datos; probá nuevamente.",
          storage_delete_failed: "No se pudieron borrar todas las fotos. El borrado de datos se detuvo; probá nuevamente.",
          user_data_read_failed: "No se pudieron leer tus registros. No se completó el borrado.",
          user_data_delete_failed: "El borrado quedó incompleto. Volvé a intentarlo para terminar la limpieza.",
          vin_cache_delete_failed: "Se borraron parte de tus datos, pero no se pudo completar la limpieza de VIN. Volvé a intentarlo.",
          rate_counter_cleanup_failed: "Se borraron parte de tus datos, pero no se pudo completar la limpieza de contadores antiguos.",
          rate_counter_check_failed: "No se pudo verificar el cierre del borrado. Actualizá el historial para comprobarlo.",
          error_interno: "No se pudo completar el borrado por un error del servidor."
        };
        throw new Error(messages[code] || "No se pudo completar el borrado. Código: " + code);
      }
      if (!data?.ok) throw new Error("El servidor no confirmó el borrado.");

      if (typeof window.JCS_clearIdentificationMemory === "function" && !window.JCS_clearIdentificationMemory()) {
        throw new Error("La identificación sigue en curso. Volvé a abrir el historial y repetí el borrado.");
      }
      if (typeof window.JCS_clearLocalCaptures === "function") window.JCS_clearLocalCaptures();

      const d = data.deleted || {};
      $("historyList").textContent = "";
      $("historyStatus").textContent =
        "Limpieza completada: " + (d.scans || 0) + " escaneos, " +
        (d.photos || 0) + " fotos, " + (d.garage_vehicles || 0) + " vehículos del garaje y " +
        (d.inspections || 0) + " inspecciones eliminados. También se borraron las entradas VIN relacionadas y los contadores antiguos. " +
        "La cuenta y la clave de IA siguen guardadas; los contadores de la última hora se conservan temporalmente.";
    } catch (error) {
      $("historyStatus").textContent = error?.message || "No se pudo completar el borrado.";
      await loadHistory();
    } finally {
      clearing = false;
      button.disabled = false;
      button.textContent = previousLabel;
    }
  }

  $("bHistory").addEventListener("click", async () => {
    $("history").classList.remove("hidden");
    await loadHistory();
  });
  $("historyClose").addEventListener("click", () => $("history").classList.add("hidden"));
  $("historyRefresh").addEventListener("click", loadHistory);
  $("historyClear").addEventListener("click", clearAllUserData);
  // Borrado total del historial: escaneos, fotos, inspecciones y el registro de cada consulta a la IA,
  // incluido el de la última hora. No borra la clave, el modelo ni el garaje (BORRAR DATOS sí borra el garaje).
  $("historyDelete").addEventListener("click", async () => {
    const sb = window.JCS_sb;
    const status = $("historyStatus");
    const button = $("historyDelete");
    if (!sb) {
      status.textContent = "Conectá Supabase desde Configuración.";
      showConfigAction(true);
      return;
    }
    if (clearing) return;
    if (typeof window.JCS_isIdentificationBusy === "function" && window.JCS_isIdentificationBusy()) {
      status.textContent = "Esperá a que termine la identificación antes de borrar el historial.";
      return;
    }
    const typed = window.prompt(
      "Esto borra TODO tu historial: escaneos, fotos, inspecciones y el registro de cada consulta a la IA, incluido el de la última hora. No se puede deshacer. Tus claves de Groq y OpenRouter, tu modelo y tu garaje no se borran.\n\nPara confirmar, escribí BORRAR:"
    );
    if (typed === null) return;
    if (typed.trim() !== "BORRAR") {
      status.textContent = "No se borró nada: escribí BORRAR exactamente para confirmar.";
      return;
    }
    clearing = true;
    historyRequestId += 1;
    button.disabled = true;
    status.textContent = "Borrando historial y registros…";
    try {
      const { data, error } = await sb.functions.invoke("settings", {
        body: { action: "delete_history", confirm: "BORRAR" }
      });
      let payload = data;
      if (error) {
        try { payload = await error.context.json(); } catch (_) { payload = null; }
      }
      if (error || !payload?.ok) {
        const left = payload?.remaining || {};
        status.textContent = payload?.error === "borrado_incompleto"
          ? "El borrado quedó incompleto: quedan " + (left.scans || 0) + " escaneo(s), " + (left.photos || 0) + " foto(s) y " + (left.query_events || 0) + " registro(s). Volvé a tocar BORRAR HISTORIAL Y REGISTROS para reintentar."
          : "No se pudo borrar el historial. Probá de nuevo en un momento.";
        return;
      }
      if (typeof window.JCS_clearLocalCaptures === "function") window.JCS_clearLocalCaptures();
      $("historyList").textContent = "";
      const d = payload.deleted || {};
      const memoryNote = typeof window.JCS_clearIdentificationMemory === "function" && !window.JCS_clearIdentificationMemory()
        ? " La identificación sigue en curso: al terminar, volvé a tocar el botón para limpiar la memoria."
        : "";
      status.textContent = "Listo: se borraron " + (d.scans || 0) + " escaneo(s), " + (d.photos || 0) + " foto(s), " + (d.inspections || 0) + " inspección(es) y " + (d.query_events || 0) + " registro(s) de consulta. No queda ningún escaneo, foto ni registro de consultas. Las claves de Groq y OpenRouter, el modelo y el garaje se conservan." + memoryNote;
    } catch (_) {
      status.textContent = "No se pudo borrar el historial. Probá de nuevo en un momento.";
    } finally {
      clearing = false;
      button.disabled = false;
    }
  });
  $("historyConfig").addEventListener("click", () => {
    $("history").classList.add("hidden");
    $("cfg").classList.remove("hidden");
  });
  window.JCS_refreshHistory = () => {
    if (!$("history").classList.contains("hidden")) return loadHistory();
  };
  window.addEventListener("keydown", (event) => {
    if (event.key === "Escape" && !clearing) $("history").classList.add("hidden");
  });
})();
