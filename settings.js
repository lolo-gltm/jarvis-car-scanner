// JARVIS Car Scanner · ajustes de cuenta, claves y proveedor IA
(() => {
  const $ = id => document.getElementById(id);
  const cfg = window.JCS_CONFIG || {};
  const configured = !!(cfg.SUPABASE_URL && cfg.SUPABASE_ANON_KEY && !/TU-PROYECTO|TU_/.test(cfg.SUPABASE_URL + cfg.SUPABASE_ANON_KEY));
  let sb = null, models = [], currentModel = null, provider = "groq", saved = null;

  const ERR = {
    no_autenticado: "Sesión vencida. Volvé a ingresar.",
    formato_de_clave_groq_invalido: "La clave de Groq no tiene el formato esperado (gsk_...).",
    formato_de_clave_openrouter_invalido: "La clave de OpenRouter debe tener el formato sk-or-v1- seguido de 64 caracteres hexadecimales.",
    clave_rechazada_por_groq: "Groq rechazó la clave. Revisá que esté completa y activa.",
    clave_rechazada_por_openrouter: "OpenRouter rechazó la clave. Revisá que esté activa.",
    groq_no_disponible: "Groq no responde ahora. Probá más tarde.",
    openrouter_no_disponible: "OpenRouter no responde ahora. Probá más tarde.",
    sin_clave_groq: "Guardá primero una clave de Groq.",
    sin_clave_openrouter: "Guardá primero una clave de OpenRouter.",
    modelo_no_gratuito_o_sin_vision: "Ese modelo no es gratuito o no admite imágenes. Elegí otro de la lista.",
    demasiados_intentos: "Demasiados intentos. Probá de nuevo en un rato.",
    modelo_invalido: "Modelo inválido.",
    server_misconfigured: "Falta configurar KEY_ENC_SECRET en Supabase.",
    error_interno: "Error interno del servidor."
  };
  const say = (id, text, cls) => { const e = $(id); if (e) { e.textContent = text || ""; e.className = cls || ""; } };

  async function call(action, extra = {}) {
    const { data, error } = await sb.functions.invoke("settings", { body: { action, ...extra } });
    if (error) {
      let m = error.message;
      try { const j = await error.context.json(); m = j.error || m; } catch (_) {}
      throw new Error(ERR[m] || m);
    }
    if (data && data.error) throw new Error(ERR[data.error] || data.error);
    return data;
  }

  function show(which) {
    $("secAuth").classList.toggle("hidden", which !== "auth");
    $("secMain").classList.toggle("hidden", which !== "main");
  }

  function keyInfo(which) {
    return saved?.[which] || { hasKey: false, last4: null };
  }

  function renderKeyStatuses() {
    for (const which of ["groq", "openrouter"]) {
      const info = keyInfo(which);
      say(which + "KeyState",
        info.hasKey ? "Clave guardada: ····" + info.last4 : "No hay clave guardada.",
        info.hasKey ? "ok" : "");
    }
  }

  function renderProvider() {
    $("pSel").value = provider;
    const label = provider === "groq" ? "Groq" : "OpenRouter";
    const k = keyInfo(provider);
    say("pState", provider === "groq"
      ? "JARVIS enviará las fotos a Groq. Se aplican los límites gratuitos configurados para Groq."
      : "JARVIS enviará las fotos a OpenRouter. La lista muestra solo modelos con visión y precio de entrada y salida igual a cero.");
    say("modelState", "Proveedor activo: " + label + " · Modelo: " + (currentModel || "ninguno elegido"));
    if (!k.hasKey) say("mMsg", "Falta guardar la clave de " + label + " para cargar sus modelos.");
    $("mSearch").classList.add("hidden");
    $("mList").classList.add("hidden");
    models = [];
  }

  async function refreshState(session) {
    if (!session) { show("auth"); return; }
    show("main");
    $("who").textContent = "Sesión: " + (session.user.email || "usuario");
    say("groqKeyState", "Verificando…");
    say("openrouterKeyState", "Verificando…");
    try {
      saved = await call("get");
      provider = saved.provider === "openrouter" ? "openrouter" : "groq";
      currentModel = saved.model || null;
      renderKeyStatuses();
      renderProvider();
    } catch (e) {
      say("groqKeyState", e.message, "err");
      say("openrouterKeyState", e.message, "err");
    }
  }

  function renderModels() {
    const q = $("mSearch").value.trim().toLowerCase();
    const sel = $("mList");
    sel.textContent = "";
    models.filter(m => !q || (m.id + " " + m.name).toLowerCase().includes(q)).slice(0, 200).forEach(m => {
      const o = document.createElement("option");
      o.value = m.id;
      o.textContent = provider === "openrouter" ? m.name + " · GRATIS" : m.name;
      if (m.id === currentModel) o.selected = true;
      sel.appendChild(o);
    });
  }

  async function saveKey(which) {
    const input = $(which + "KeyIn");
    const message = which + "KeyMsg";
    const key = input.value.trim();
    if (!key) { say(message, "Pegá tu clave de " + (which === "groq" ? "Groq" : "OpenRouter") + " primero.", "err"); return; }
    say(message, "Validando y guardando…");
    try {
      const result = await call("save_key", { provider: which, key });
      input.value = "";
      if (saved) saved[which] = { hasKey: true, last4: result.last4 };
      renderKeyStatuses();
      say(message, "Clave guardada y cifrada en el servidor (····" + result.last4 + ").", "ok");
      renderProvider();
    } catch (e) { say(message, e.message, "err"); }
  }

  async function deleteKey(which) {
    const label = which === "groq" ? "Groq" : "OpenRouter";
    if (!confirm("¿Borrar la clave de " + label + " guardada en el servidor?")) return;
    try {
      await call("delete_key", { provider: which });
      if (saved) saved[which] = { hasKey: false, last4: null };
      renderKeyStatuses();
      say(which + "KeyMsg", "Clave de " + label + " borrada.", "ok");
      renderProvider();
    } catch (e) { say(which + "KeyMsg", e.message, "err"); }
  }

  async function changeProvider(next) {
    const previous = provider;
    provider = next === "openrouter" ? "openrouter" : "groq";
    $("pSel").disabled = true;
    try {
      await call("set_provider", { provider });
      if (saved) saved.provider = provider;
      currentModel = null;
      renderProvider();
      say("mMsg", "Proveedor activo: " + (provider === "groq" ? "Groq" : "OpenRouter") + ". Cargá o elegí un modelo.");
    } catch (e) {
      provider = previous;
      $("pSel").value = previous;
      say("mMsg", e.message, "err");
    } finally {
      $("pSel").disabled = false;
    }
  }

  function init() {
    $("bCfg").onclick = () => $("cfg").classList.remove("hidden");
    $("cfgClose").onclick = () => $("cfg").classList.add("hidden");

    if (!configured) {
      say("cfgNotice", "Falta conectar Supabase: completá SUPABASE_URL y SUPABASE_ANON_KEY en config.js (ver README).", "err");
      return;
    }
    if (!window.supabase) { say("cfgNotice", "No se pudo cargar la librería de Supabase (revisá tu conexión).", "err"); return; }
    sb = window.supabase.createClient(cfg.SUPABASE_URL, cfg.SUPABASE_ANON_KEY, { auth: { persistSession: true, autoRefreshToken: true } });

    window.JCS_sb = sb;
    sb.auth.onAuthStateChange((_ev, session) => { setTimeout(() => refreshState(session), 0); });
    sb.auth.getSession().then(({ data }) => refreshState(data.session));

    const creds = () => ({ email: $("aEmail").value.trim(), password: $("aPass").value });
    $("bIn").onclick = async () => {
      say("aMsg", "Ingresando…");
      const { error } = await sb.auth.signInWithPassword(creds());
      say("aMsg", error ? "No pude ingresar: " + error.message : "", error ? "err" : "");
      if (!error) $("aPass").value = "";
    };
    $("bUp").onclick = async () => {
      const c = creds();
      if (c.password.length < 8) { say("aMsg", "La contraseña necesita al menos 8 caracteres.", "err"); return; }
      say("aMsg", "Creando cuenta…");
      const { data, error } = await sb.auth.signUp(c);
      if (error) { say("aMsg", "No pude crear la cuenta: " + error.message, "err"); return; }
      $("aPass").value = "";
      say("aMsg", data.session ? "" : "Cuenta creada. Revisá tu correo para confirmarla y después ingresá.", "ok");
    };
    $("bOut").onclick = async () => { await sb.auth.signOut(); };

    $("pSel").onchange = event => changeProvider(event.target.value);
    $("bGroqKeySave").onclick = () => saveKey("groq");
    $("bOpenrouterKeySave").onclick = () => saveKey("openrouter");
    $("bGroqKeyDel").onclick = () => deleteKey("groq");
    $("bOpenrouterKeyDel").onclick = () => deleteKey("openrouter");

    $("bModels").onclick = async () => {
      say("mMsg", "Cargando modelos con visión gratuitos…");
      $("bModels").disabled = true;
      try {
        const result = await call("list_models", { provider });
        models = result.models || [];
        $("mSearch").classList.remove("hidden");
        $("mList").classList.remove("hidden");
        renderModels();
        say("mMsg", models.length
          ? models.length + " modelo(s) con visión disponibles para " + (provider === "groq" ? "Groq." : "OpenRouter (solo gratuitos).")
          : "No hay modelos gratuitos con visión disponibles para este proveedor.", models.length ? "ok" : "");
      } catch (e) { say("mMsg", e.message, "err"); }
      finally { $("bModels").disabled = false; }
    };
    $("mSearch").oninput = renderModels;
    $("mList").onchange = async event => {
      const id = event.target.value;
      try {
        await call("set_model", { model: id, provider });
        currentModel = id;
        if (saved) { saved.model = id; saved.provider = provider; }
        say("modelState", "Proveedor activo: " + (provider === "groq" ? "Groq" : "OpenRouter") + " · Modelo: " + id);
        say("mMsg", "Modelo guardado.", "ok");
      } catch (e) { say("mMsg", e.message, "err"); }
    };

    $("bCatalogFill").onclick = async () => {
      const button = $("bCatalogFill");
      button.disabled = true;
      button.textContent = "ACTUALIZANDO…";
      say("catalogFillMsg", "Buscando y guardando hasta dos fichas con fuentes públicas gratuitas…");
      try {
        const { data, error } = await sb.functions.invoke("identify", {
          body: { action: "catalog_backfill", batch: 2 }
        });
        if (error) {
          let detail = error.message || "No se pudo completar la actualización.";
          try {
            const payload = await error.context?.json?.();
            detail = payload?.error || detail;
          } catch (_) {}
          throw new Error(detail);
        }
        if (data?.error) throw new Error(data.error);

        const results = Array.isArray(data?.results) ? data.results : [];
        const lines = results.map(item => {
          const c = item.candidate || {};
          const research = item.research || {};
          const name = [c.make, c.model, c.generation].filter(Boolean).join(" · ");
          return name + ": " + (research.status || "procesado") + " — " + (item.saved_rows || 0) + " datos nuevos.";
        });

        if (data?.completed && !results.length) {
          say("catalogFillMsg", "¡BAVARIA 360 está al día! No quedan fichas pendientes según los criterios de cobertura.", "ok");
        } else {
          const heading = "Tanda terminada: " + (data.processed || results.length) + " fichas revisadas; " + (data.saved_rows_total || 0) + " datos guardados.";
          const ending = data.completed
            ? " La enciclopedia no tiene más candidatos pendientes."
            : " Tocá ACTUALIZAR ENCICLOPEDIA otra vez para continuar con las próximas fichas.";
          say("catalogFillMsg", [heading, ...lines, ending].join("\n"), Number(data.saved_rows_total) > 0 ? "ok" : "");
        }
      } catch (error) {
        const messages = {
          limite_de_actualizaciones: "Alcanzaste el límite de 6 tandas por hora. Probá más tarde.",
          limite_de_consultas_publicas: "Se alcanzó el límite de consultas públicas. Probá más tarde.",
          catalog_permissions_error: "La base de datos todavía no permite leer todas las tablas del catálogo. Avisá con esta captura.",
          error_interno: "El servidor encontró un error al actualizar la enciclopedia.",
        };
        say("catalogFillMsg", messages[error.message] || String(error.message || "Error al actualizar la enciclopedia."), "err");
      } finally {
        button.disabled = false;
        button.textContent = "ACTUALIZAR ENCICLOPEDIA";
      }
    };
  }

  init();
})();
