// JARVIS Car Scanner · Ficha ampliada del vehículo
(() => {
  const $ = id => document.getElementById(id);
  const scanId = new URLSearchParams(location.search).get("id");
  let photoUrls = [], currentPhoto = 0, currentShareText = "", toastTimer;

  const node = (tag, cls, text) => {
    const el = document.createElement(tag);
    if (cls) el.className = cls;
    if (text !== undefined && text !== null) el.textContent = String(text);
    return el;
  };
  const clean = value => String(value ?? "").trim();
  const hideEmpty = (id, hide) => $(id).classList.toggle("hidden", !!hide);
  const setText = (id, value) => { $(id).textContent = clean(value); };
  const showState = (message, error = false) => {
    setText("stateMessage", message);
    $("statePanel").classList.remove("hidden");
    $("vehicleContent").classList.add("hidden");
    $("statePanel").classList.toggle("state-error", error);
  };
  const addDataCell = (grid, label, value) => {
    if (!clean(value)) return;
    const cell = node("div", "data-cell");
    cell.append(node("span", "data-label", label), node("strong", "data-value", value));
    grid.append(cell);
  };
  const addOption = (container, tag, title, description) => {
    const card = node("article", "option-card");
    card.append(node("span", "option-tag", tag), node("h3", "", title));
    if (description) card.append(node("p", "", description));
    container.append(card);
  };
  function selectPhoto(index) {
    currentPhoto = index;
    $("heroPhoto").src = photoUrls[index];
    $("heroPhoto").alt = "Foto " + (index + 1) + " del vehículo";
    Array.from($("photoThumbs").children).forEach((el, i) => el.classList.toggle("active", i === index));
  }
  function renderPhotos(urls) {
    photoUrls = (urls || []).filter(Boolean);
    if (!photoUrls.length) { $("gallerySection").classList.add("hidden"); return; }
    $("gallerySection").classList.remove("hidden");
    setText("photoCount", photoUrls.length + (photoUrls.length === 1 ? " FOTO" : " FOTOS"));
    const thumbs = $("photoThumbs");
    thumbs.textContent = "";
    photoUrls.forEach((url, index) => {
      const button = node("button", "thumb-button" + (index === 0 ? " active" : ""));
      button.type = "button";
      button.setAttribute("aria-label", "Mostrar foto " + (index + 1));
      const image = node("img");
      image.src = url; image.alt = "Vista " + (index + 1) + " del vehículo"; image.loading = "lazy";
      button.append(image);
      button.addEventListener("click", () => selectPhoto(index));
      thumbs.append(button);
    });
    selectPhoto(0);
  }
  function render(result, photos, metadata) {
    const garageAction = $("garageAction");
    if (garageAction) garageAction.href = scanId ? "library.html?tab=garage&from=" + encodeURIComponent(scanId) : "library.html?tab=garage";
    const data = result && typeof result === "object" ? result : {};
    const candidates = Array.isArray(data.candidates) ? data.candidates : [];
    const best = candidates[0] || null;
    const name = best ? [best.make, best.model].filter(Boolean).join(" ") : "Vehículo no identificado";
    setText("vehicleMake", best?.make || "JARVIS SCAN");
    setText("vehicleTitle", name);
    setText("vehicleMeta", [best?.generation, best?.year_estimate || best?.years, best?.body].filter(Boolean).join(" · ") || "No se pudo establecer la generación exacta.");
    const confidence = best && Number.isFinite(Number(best.confidence)) ? Math.max(0, Math.min(1, Number(best.confidence))) : null;
    setText("confidenceBadge", confidence === null ? "CONFIANZA NO DISPONIBLE" : Math.round(confidence * 100) + "% PROBABLE");
    $("confidenceBar").style.width = confidence === null ? "0%" : Math.round(confidence * 100) + "%";
    setText("trimBadge", best?.trim_confident ? "VERSIÓN CON INDICIOS VISIBLES" : "VERSIÓN POR CONFIRMAR");

    const grid = $("overviewGrid");
    grid.textContent = "";
    addDataCell(grid, "TIPO DE VEHÍCULO", best?.vehicle_type === "motorcycle" ? "Motocicleta" : "Automóvil");
    addDataCell(grid, "MARCA", best?.make);
    addDataCell(grid, "MODELO", best?.model);
    addDataCell(grid, "GENERACIÓN", best?.generation);
    addDataCell(grid, "PRODUCCIÓN", best?.years);
    addDataCell(grid, "AÑO ESTIMADO", best?.year_estimate);
    addDataCell(grid, "CARROCERÍA", best?.body);
    if (!grid.children.length) grid.append(node("p", "note-panel", "JARVIS no pudo extraer datos suficientes. Probá con fotos más claras de frente, lateral y parte trasera."));


    const catalog = data.catalog && typeof data.catalog === "object" ? data.catalog : null;
    const catalogStatus = $("catalogStatus");
    const catalogRoot = $("catalogMatches");
    catalogRoot.textContent = "";
    if (!catalog || catalog.status === "unavailable") {
      catalogStatus.textContent = catalog?.note || "No hay consulta del catálogo disponible para este escaneo.";
      catalogRoot.classList.add("hidden");
    } else {
      catalogStatus.textContent = catalog.note || "Coincidencia del catálogo JARVIS.";
      const research = catalog.research && typeof catalog.research === "object" ? catalog.research : null;
      if (research) {
        const labels = {
          saved: "BÚSQUEDA OFICIAL · DATOS INCORPORADOS A LA ENCICLOPEDIA",
          catalog_sufficient: "ENCICLOPEDIA SUFICIENTE · NO HIZO FALTA BUSCAR",
          official_sources_found_no_verified_data: "FUENTES OFICIALES CONSULTADAS · DATOS INSUFICIENTES",
          official_sources_found_no_structured_data: "FUENTES OFICIALES CONSULTADAS · SIN FICHA ESTRUCTURADA",
          no_official_results: "SIN RESULTADOS OFICIALES CONFIRMABLES",
          brand_not_indexed: "MARCA SIN DOMINIO OFICIAL REGISTRADO",
          search_failed: "NO SE PUDO COMPLETAR LA BÚSQUEDA OFICIAL",
        };
        const researchCard = node("article", "option-card");
        researchCard.append(node("span", "option-tag", labels[research.status] || "ESTADO DE INVESTIGACIÓN OFICIAL"));
        if (research.note) researchCard.append(node("p", "", research.note));
        if (Number(research.saved_rows) > 0) {
          researchCard.append(node("p", "option-tag", research.saved_rows + " registro(s) técnico(s) agregado(s) a Supabase"));
        }
        const sources = Array.isArray(research.sources) ? research.sources : [];
        sources.filter(source => typeof source?.url === "string" && /^https:\/\//i.test(source.url)).slice(0, 8).forEach(source => {
          const link = node("a", "option-tag", "FUENTE OFICIAL: " + (source.title || new URL(source.url).hostname));
          link.href = source.url;
          link.target = "_blank";
          link.rel = "noopener noreferrer";
          researchCard.append(link);
        });
        if (research.search_failed || research.status === "search_failed") {
          researchCard.append(node("p", "", "La identificación visual sigue disponible; la enciclopedia conserva los campos que aún no tienen respaldo."));
        }
        catalogRoot.append(researchCard);
      }
      const matches = Array.isArray(catalog.matches) ? catalog.matches : [];
      matches.forEach(match => {
        const matchCard = node("article", "option-card");
        const matched = match.brand && match.model;
        const tag = node("span", "option-tag", match.status === "technical_data_available" ? "DATOS TÉCNICOS DEL CATÁLOGO" : match.status === "generation_match" ? "GENERACIÓN COINCIDENTE" : match.status === "index_only" ? "ÍNDICE DE MODELOS · SIN FICHA TÉCNICA" : "COINCIDENCIA PARCIAL");
        matchCard.append(tag);
        matchCard.append(node("h3", "", matched ? [match.brand.name, match.model.name].filter(Boolean).join(" · ") : (match.candidate || "Candidato no encontrado")));
        if (match.brand?.country) matchCard.append(node("p", "", "Marca: " + match.brand.country));
        if (match.model?.segment) matchCard.append(node("p", "", "Segmento: " + match.model.segment));
        (match.generations || []).slice(0, 5).forEach(generation => {
          const generationName = [generation.code, generation.name, generation.start_year, generation.end_year].filter(Boolean).join(" · ");
          matchCard.append(node("p", "", "Generación disponible: " + (generationName || "Sin identificar") + " · " + (generation.data_status || "index_only")));
          if (generation.source_name) matchCard.append(node("p", "option-tag", "Fuente de generación: " + generation.source_name));
          if (generation.source_url && /^https:\/\//i.test(generation.source_url)) {
            const generationLink = node("a", "option-tag", "ABRIR FUENTE DE GENERACIÓN");
            generationLink.href = generation.source_url; generationLink.target = "_blank"; generationLink.rel = "noopener noreferrer";
            matchCard.append(generationLink);
          }
        });
        (match.versions || []).slice(0, 5).forEach(version => {
          matchCard.append(node("p", "", "VERSIÓN: " + [version.name, version.years, version.market].filter(Boolean).join(" · ")));
          if (version.source_name) matchCard.append(node("p", "option-tag", "Fuente de versión: " + version.source_name));
          if (version.source_url && /^https:\/\//i.test(version.source_url)) {
            const versionLink = node("a", "option-tag", "ABRIR FUENTE DE VERSIÓN");
            versionLink.href = version.source_url; versionLink.target = "_blank"; versionLink.rel = "noopener noreferrer";
            matchCard.append(versionLink);
          }
          (version.engines || []).slice(0, 4).forEach(engine => {
            const facts = [engine.name || engine.code, engine.configuration, engine.fuel, engine.displacement_cc ? engine.displacement_cc + " cc" : "", engine.power_hp ? engine.power_hp + " hp" : "", engine.torque_nm ? engine.torque_nm + " Nm" : ""].filter(Boolean);
            if (facts.length) matchCard.append(node("p", "", "Motor documentado: " + facts.join(" · ")));
            if (engine.source_name) matchCard.append(node("p", "option-tag", "Fuente motor: " + engine.source_name));
            if (engine.source_url && /^https?:\/\//i.test(engine.source_url)) {
              const link = node("a", "option-tag", "ABRIR FUENTE DEL MOTOR");
              link.href = engine.source_url; link.target = "_blank"; link.rel = "noopener noreferrer";
              matchCard.append(link);
            }
          });
          (version.specs || []).slice(0, 20).forEach(spec => {
            const value = [spec.value, spec.unit, spec.market].filter(Boolean).join(" · ");
            addDataCell(matchCard, spec.field, value);
          });
          (version.specs || []).filter(spec => spec.source_url && /^https?:\/\//i.test(spec.source_url)).slice(0, 5).forEach(spec => {
            const link = node("a", "option-tag", "FUENTE: " + (spec.source_name || spec.field));
            link.href = spec.source_url; link.target = "_blank"; link.rel = "noopener noreferrer";
            matchCard.append(link);
          });
        });
        const legacyRecords = Array.isArray(match.bavaria360?.records) ? match.bavaria360.records : [];
        legacyRecords.forEach(record => {
          const original = record.original && typeof record.original === "object" ? record.original : {};
          const legacyCard = node("section", "option-card");
          legacyCard.append(node("span", "option-tag",
            record.source_verified ? "BAVARIA 360 · VERIFICADO CON FUENTE" : "BAVARIA 360 · FICHA ORIGINAL NO VERIFICADA"));
          legacyCard.append(node("h3", "", [record.name, record.series, record.years].filter(Boolean).join(" · ") || "Ficha heredada BAVARIA 360"));
          legacyCard.append(node("p", "meta", record.vehicle_type === "motorcycle" ? "Motocicleta BMW" : "Automóvil BMW"));

          [
            ["Motor", original.engine],
            ["Cilindrada", original.displacement ? original.displacement + " cc" : original.displacementLabel],
            ["Cilindros", original.cylinders],
            ["Potencia heredada", original.hp !== undefined && original.hp !== null && original.hp !== "" ? original.hp + " CV" : ""],
            ["Par heredado", original.nm !== undefined && original.nm !== null && original.nm !== "" ? original.nm + " Nm" : ""],
            ["Combustible", original.fuel],
            ["Transmisión final / tracción", original.drive || original.secondaryDrive],
            ["Transmisión", original.transmission],
            ["Arquitectura", original.architecture || original.engineLayout],
            ["Código", original.code],
            ["Carrocería", original.body]
          ].forEach(([label, value]) => addDataCell(legacyCard, label, value));

          if (original.description) legacyCard.append(node("p", "", original.description));
          if (original.notes) legacyCard.append(node("p", "", original.notes));
          if (original.maintenance) legacyCard.append(node("p", "", "Mantenimiento: " + original.maintenance));
          if (Array.isArray(original.highlights) && original.highlights.length) {
            legacyCard.append(node("p", "", "Características: " + original.highlights.join(" · ")));
          } else if (typeof original.highlights === "string" && original.highlights) {
            legacyCard.append(node("p", "", "Características: " + original.highlights));
          }
          if (original.didactic?.lesson) legacyCard.append(node("p", "", "Dato didáctico: " + original.didactic.lesson));
          if (original.didactic?.engineLesson) legacyCard.append(node("p", "", "Motor: " + original.didactic.engineLesson));

          if (record.source_name) legacyCard.append(node("p", "meta", "Fuente declarada en BAVARIA 360: " + record.source_name));
          if (record.source_url && /^https:\/\//i.test(record.source_url)) {
            const sourceLink = node("a", "option-tag", "ABRIR FUENTE ORIGINAL");
            sourceLink.href = record.source_url;
            sourceLink.target = "_blank";
            sourceLink.rel = "noopener noreferrer";
            legacyCard.append(sourceLink);
          }

          const media = Array.isArray(record.images) ? record.images : [];
          const licensedImages = media.filter(image => image?.publishable === true && typeof image.image_url === "string" && /^https?:\/\//i.test(image.image_url));
          if (licensedImages.length) {
            const mediaRow = node("div", "legacy-media-row");
            licensedImages.slice(0, 4).forEach(image => {
              const link = node("a", "legacy-media-link");
              link.href = image.source_page || image.source_url || image.image_url;
              link.target = "_blank";
              link.rel = "noopener noreferrer";
              const photo = node("img", "legacy-media-image");
              photo.src = image.image_url;
              photo.alt = [record.name, image.view === "rear" ? "vista trasera" : "vista frontal"].filter(Boolean).join(" · ");
              photo.loading = "lazy";
              link.append(photo);
              mediaRow.append(link);
              if (image.author || image.license) {
                legacyCard.append(node("p", "meta", ["Imagen", image.author, image.license].filter(Boolean).join(" · ")));
              }
            });
            legacyCard.append(mediaRow);
          } else if (media.length) {
            legacyCard.append(node("p", "meta", "La ficha tiene referencias de imágenes, pero no se muestran porque su permiso de reutilización necesita revisión."));
          }
          legacyCard.append(node("p", "meta", "Las cifras heredadas son orientativas hasta que cada dato tenga verificación técnica y fuente oficial individual."));
          matchCard.append(legacyCard);
        });
        catalogRoot.append(matchCard);
      });
      if (!matches.length) catalogRoot.append(node("p", "note-panel", "No se encontró una coincidencia exacta. OpenRouter conserva la estimación visual, pero la base no inventa una ficha técnica."));
      catalogRoot.classList.remove("hidden");
    }

    const observations = Array.isArray(data.observations) ? data.observations.filter(Boolean) : [];
    $("observationsList").textContent = "";
    observations.forEach(item => $("observationsList").append(node("span", "observation-chip", item)));
    const cues = Array.isArray(best?.visual_cues) ? best.visual_cues.filter(Boolean) : [];
    $("visualCueList").textContent = "";
    cues.forEach(item => $("visualCueList").append(node("li", "", item)));
    hideEmpty("visualCues", !cues.length);
    hideEmpty("observationsSection", !observations.length && !cues.length);

    const trims = Array.isArray(best?.trim_options) ? best.trim_options : [];
    $("trimList").textContent = "";
    trims.forEach((item, index) => addOption($("trimList"), "OPCIÓN " + (index + 1), item.name, item.how_to_tell));
    hideEmpty("trimSection", !trims.length);

    const engines = Array.isArray(best?.engine_options) ? best.engine_options : [];
    $("engineList").textContent = "";
    engines.forEach((item, index) => addOption($("engineList"), "MOTOR POSIBLE " + (index + 1), item.engine, item.note));
    hideEmpty("engineSection", !engines.length);

    const market = clean(data.market_note);
    setText("marketNote", market);
    hideEmpty("marketSection", !market);
    const uncertainty = clean(data.uncertainty);
    setText("uncertaintyNote", uncertainty || "No hay una advertencia adicional, pero la identificación sigue siendo visual.");
    const askFor = clean(data.ask_for);
    setText("askForText", askFor);
    hideEmpty("askFor", !askFor);
    hideEmpty("uncertaintySection", !uncertainty && !askFor);

    const alternatives = candidates.slice(1);
    $("alternativesList").textContent = "";
    alternatives.forEach((item, index) => {
      const pct = Math.round(Math.max(0, Math.min(1, Number(item.confidence) || 0)) * 100);
      const title = [item.make, item.model].filter(Boolean).join(" ") || "Candidato alternativo";
      const detail = [item.generation, item.years, item.body, pct + "% probable"].filter(Boolean).join(" · ");
      addOption($("alternativesList"), "ALTERNATIVA " + (index + 1), title, detail);
    });
    hideEmpty("alternativesSection", !alternatives.length);

    renderPhotos(photos);
    const model = metadata?.model || "Modelo no informado";
    const date = metadata?.created_at ? new Date(metadata.created_at).toLocaleString("es-AR") : "fecha actual";
    setText("recordMeta", model + " · " + (photos || []).length + " foto(s) · " + date);
    setText("recordStatus", metadata?.saved ? "✓ GUARDADO EN HISTORIAL PRIVADO" : "RESULTADO TEMPORAL · NO GUARDADO");
    currentShareText = [
      "JARVIS CAR SCANNER", name, $("vehicleMeta").textContent,
      confidence === null ? "" : Math.round(confidence * 100) + "% de confianza visual",
      engines.length ? "Motores posibles: " + engines.map(x => x.engine).join(", ") : "",
      "Datos estimados: confirmar versión y motor mediante VIN o documentación."
    ].filter(Boolean).join("\n");
    $("statePanel").classList.add("hidden");
    $("vehicleContent").classList.remove("hidden");
  }
  async function loadSaved() {
    const cfg = window.JCS_CONFIG || {};
    if (!window.supabase || !cfg.SUPABASE_URL || !cfg.SUPABASE_ANON_KEY) throw new Error("No se pudo conectar con Supabase para abrir la ficha privada.");
    const sb = window.supabase.createClient(cfg.SUPABASE_URL, cfg.SUPABASE_ANON_KEY, { auth: { persistSession: true, autoRefreshToken: true } });
    const { data: auth, error: authError } = await sb.auth.getSession();
    if (authError) throw authError;
    if (!auth?.session) throw new Error("Tu sesión no está activa. Iniciá sesión desde el escáner para ver tus fichas privadas.");
    const { data: scan, error } = await sb.from("scans").select("id,created_at,result,photo_paths").eq("id", scanId).maybeSingle();
    if (error) throw error;
    if (!scan) throw new Error("No encontré este escaneo en tu historial o no tenés permiso para verlo.");
    const paths = Array.isArray(scan.photo_paths) ? scan.photo_paths.slice(0, 4) : [];
    let signed = await Promise.all(paths.map(async path => {
      const { data, error: signError } = await sb.storage.from("scan-photos").createSignedUrl(path, 3600);
      return !signError && data?.signedUrl ? data.signedUrl : null;
    }));
    const record = scan.result && typeof scan.result === "object" ? scan.result : {};
    if (!signed.some(Boolean) && Array.isArray(record.photos)) {
      signed = await Promise.all(record.photos.slice(0, 4).map(async photo => {
        if (!photo?.path) return null;
        const { data, error: signError } = await sb.storage.from("scan-photos").createSignedUrl(photo.path, 3600);
        return !signError && data?.signedUrl ? data.signedUrl : null;
      }));
    }
    const identification = record.identification || record;
    render(identification, signed.filter(Boolean), {
      model: record.openrouter_response?.model || record.openrouter_request?.model,
      created_at: scan.created_at, saved: true
    });
  }
  async function loadTemporary() {
    const raw = sessionStorage.getItem("jcs_pending_vehicle");
    if (!raw) throw new Error("No encontré el resultado temporal. Volvé al escáner y repetí la identificación.");
    const pending = JSON.parse(raw);
    sessionStorage.removeItem("jcs_pending_vehicle");
    render(pending.result, Array.isArray(pending.photos) ? pending.photos : [], pending);
  }
  function toast(message) {
    const el = $("toast");
    el.textContent = message; el.classList.add("visible");
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => el.classList.remove("visible"), 2400);
  }
  async function share() {
    if (!currentShareText) return;
    try {
      if (navigator.share) await navigator.share({ title: "Ficha del vehículo · JARVIS", text: currentShareText });
      else if (navigator.clipboard?.writeText) { await navigator.clipboard.writeText(currentShareText); toast("Ficha copiada al portapapeles."); }
      else toast("Tu navegador no permite compartir desde esta pantalla.");
    } catch (error) { if (error?.name !== "AbortError") toast("No se pudo compartir la ficha."); }
  }

  $("photoStage").addEventListener("click", () => {
    if (!photoUrls[currentPhoto]) return;
    $("viewerImage").src = photoUrls[currentPhoto];
    $("viewerCaption").textContent = "FOTO " + (currentPhoto + 1) + " / " + photoUrls.length;
    $("photoViewer").classList.remove("hidden");
  });
  $("photoViewerClose").addEventListener("click", () => $("photoViewer").classList.add("hidden"));
  $("photoViewer").addEventListener("click", event => { if (event.target === $("photoViewer")) $("photoViewer").classList.add("hidden"); });
  $("shareButton").addEventListener("click", share);
  $("shareBottom").addEventListener("click", share);
  window.addEventListener("keydown", event => { if (event.key === "Escape") $("photoViewer").classList.add("hidden"); });

  (async () => {
    try { if (scanId) await loadSaved(); else await loadTemporary(); }
    catch (error) { showState(error?.message || "No se pudo cargar la ficha del vehículo.", true); }
  })();
})();