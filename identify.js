// JARVIS Car Scanner · Fase 3 · identificación con IA
(() => {
  const $ = id => document.getElementById(id);
  const ERR = {
    no_autenticado: 'Sesión vencida. Ingresá de nuevo desde ⚙.',
    sin_clave: 'Falta tu clave de OpenRouter. Cargala en ⚙.',
    sin_clave_groq: 'Falta tu clave de Groq. Cargala en ⚙.',
    clave_invalida_en_groq: 'Groq rechazó tu clave. Volvé a cargarla en ⚙.',
    groq_pedido_grande: 'La consulta pidió una respuesta más larga de lo que permite el plan gratis de Groq. Probá de nuevo.',
    limite_groq: 'Llegaste al límite gratis de Groq por ahora. Esperá un momento y probá de nuevo.',
    groq_timeout: 'Groq tardó demasiado. Revisá tu conexión y volvé a intentarlo.',
    groq_error: 'Groq devolvió un error. Probá de nuevo en un momento.',
    modelo_no_disponible_en_groq: 'Groq no tiene disponible ese modelo ahora.',
    sin_modelo: 'Falta elegir un modelo con visión en ⚙.',
    imagen_invalida: 'La imagen no es válida o es demasiado grande.',
    demasiados_intentos: 'Demasiadas identificaciones en la última hora. Probá más tarde.',
    clave_invalida_en_openrouter: 'OpenRouter rechazó tu clave. Volvé a cargarla en ⚙.',
    saldo_insuficiente: 'Tu cuenta de OpenRouter no tiene saldo para este modelo.',
    limite_openrouter: 'OpenRouter limitó las consultas. Esperá un momento.',
    openrouter_timeout: 'La identificación tardó demasiado. La foto no se vuelve a enviar automáticamente; revisá tu conexión y volvé a intentarlo cuando quieras.',
    openrouter_error: 'OpenRouter devolvió un error. Probá con otro modelo.',
    modelo_no_disponible_en_openrouter: 'OpenRouter no pudo encontrar el modelo o endpoint solicitado (HTTP 404).',
    ningun_proveedor_cumple_privacidad: 'No hay un proveedor disponible que cumpla los filtros de privacidad de tu cuenta. No se envió la foto a un proveedor incompatible.',
    respuesta_ilegible: 'El modelo no devolvió un formato válido. Probá de nuevo o con otro modelo.',
    server_misconfigured: 'Falta el secreto KEY_ENC_SECRET en Supabase.',
    error_interno: 'Error interno del servidor.'
  };
  const esc = t => String(t ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

  function downscale(url, max = 1024) {
    return new Promise((res, rej) => {
      const im = new Image();
      im.onload = () => {
        const k = Math.min(1, max / Math.max(im.width, im.height));
        const c = document.createElement('canvas');
        c.width = Math.round(im.width * k);
        c.height = Math.round(im.height * k);
        c.getContext('2d').drawImage(im, 0, 0, c.width, c.height);
        res(c.toDataURL('image/jpeg', 0.8));
      };
      im.onerror = () => rej(new Error('Imagen inválida'));
      im.src = url;
    });
  }

  function render(r) {
    const cs = Array.isArray(r.candidates) ? r.candidates : [];
    let h = '';
    const observations = Array.isArray(r.observations) ? r.observations : [];
    if (observations.length) {
      h += '<div style="margin-bottom:7px"><b>Observaciones:</b> ' + observations.map(esc).join(' · ') + '</div>';
    }
    if (!r.vehicle_visible || !cs.length) {
      return h + 'No pude identificar un vehículo en estas fotos.' + (r.ask_for ? '<br><b>JARVIS pregunta:</b> ' + esc(r.ask_for) : '');
    }
    cs.forEach((c, i) => {
      const pct = Math.round(Math.max(0, Math.min(1, Number(c.confidence) || 0)) * 100);
      const name = [c.make, c.model].filter(Boolean).join(' ');
      const meta = [c.generation, c.years, c.body].filter(Boolean).join(' · ');
      const level = pct >= 85 ? 'PROBABILIDAD ALTA' : pct >= 60 ? 'PROBABILIDAD MEDIA' : 'PROBABILIDAD BAJA';
      h += '<div style="margin-bottom:8px"><b>' + (i + 1) + '. ' + esc(name) + '</b><span class="tag">' + level + '</span>' +
        (meta ? '<br>' + esc(meta) : '') +
        (c.visual_cues && c.visual_cues.length ? '<br><span style="opacity:.8">Detalles: ' + c.visual_cues.map(esc).join('; ') + '</span>' : '') + '</div>';
    });
    const enc = (r.catalog && Array.isArray(r.catalog.matches) ? r.catalog.matches : []).find(m => m && m.model && m.model.description);
    if (enc) {
      const mm = enc.model;
      const mk = Array.isArray(mm.markets) && mm.markets.length ? mm.markets.join(', ') : '';
      h += '<div style="margin:8px 0;padding:8px 10px;border:1px solid rgba(45,245,160,.25);border-radius:10px"><b>Enciclopedia JARVIS · ' + esc(mm.name) + '</b>' +
        '<div style="margin-top:4px">' + esc(mm.description) + '</div>' +
        (mk ? '<div style="opacity:.8;margin-top:4px;font-size:11px">Mercados: ' + esc(mk) + '</div>' : '') +
        (mm.source_url ? '<div style="opacity:.7;margin-top:3px;font-size:11px">Fuente: ' + esc(mm.source_name || mm.source_url) + '</div>' : '') +
        '</div>';
    }
    const calNotes = r.calibration && Array.isArray(r.calibration.notes) ? r.calibration.notes : [];
    if (calNotes.length) h += '<div style="margin-top:5px;color:#ffcb74">⚠ ' + calNotes.map(esc).join('<br>⚠ ') + '</div>';
    if (r.market_note) h += '<div style="opacity:.85;margin-top:5px"><b>Mercado:</b> ' + esc(r.market_note) + '</div>';
    if (r.uncertainty) h += '<div style="opacity:.85;margin-top:5px">' + esc(r.uncertainty) + '</div>';
    if (r.ask_for) h += '<div style="margin-top:6px"><b>JARVIS pregunta:</b> ' + esc(r.ask_for) + '</div>';
    h += '<div style="margin-top:6px;opacity:.65;font-size:11px">Reconocimiento visual probable, no confirmado. La versión y el motor exactos requieren más datos (VIN o ficha).</div>';
    return h;
  }

  async function run() {
    const info = $('info'), btn = $('bId');
    let keepErrorVisible = false;
    const sb = window.JCS_sb;
    if (!sb) {
      window.JCS_hold = false;
      info.textContent = 'Falta conectar Supabase (config.js).';
      return;
    }

    const selectedImages = Array.isArray(window.JCS_captures) && window.JCS_captures.length
      ? window.JCS_captures.slice(0, 4)
      : (window.lastCap ? [window.lastCap] : []);
    if (!selectedImages.length) {
      window.JCS_hold = false;
      info.textContent = 'Primero capturá un vehículo.';
      return;
    }

    btn.disabled = true;
    window.JCS_hold = true;
    info.textContent = 'Preparando imagen…';
    try {
      const auth = await sb.auth.getSession();
      if (auth.error) throw auth.error;
      const session = auth.data?.session;
      if (!session) {
        info.innerHTML = 'Ingresá a tu cuenta desde <b>⚙</b> para identificar.';
        return;
      }

      const imgs = await Promise.all(selectedImages.map(src => downscale(src)));
      info.textContent = 'Analizando ' + imgs.length + ' foto(s) con JARVIS. Puede tardar unos segundos…';
      const { data, error } = await sb.functions.invoke('identify', { body: { images: imgs } });
      info.textContent = 'Recibida la respuesta. Preparando resultado…';
      if (error) {
        let m = error.message;
        let providerMessage = "";
        let providerStatus = null;
        let retryAfterSeconds = null;
        try {
          const j = await error.context.json();
          m = j.error || m;
          providerMessage = j.provider_message || "";
          providerStatus = j.provider_status || null;
          retryAfterSeconds = Number(j.retry_after_seconds) || null;
        } catch (_) {}
        const details = [];
        if (providerStatus) details.push("HTTP " + providerStatus);
        if (retryAfterSeconds) details.push("Reintentá en " + retryAfterSeconds + " segundos");
        if (providerMessage && providerStatus !== 429) details.push(providerMessage);
        throw new Error([ERR[m] || m, ...details].join(" — "));
      }
      if (data && data.error) {
        const details = [];
        if (data.provider_status) details.push("HTTP " + data.provider_status);
        if (data.retry_after_seconds) details.push("Reintentá en " + Math.ceil(Number(data.retry_after_seconds)) + " segundos");
        if (data.provider_message && data.provider_status !== 429) details.push(data.provider_message);
        throw new Error([ERR[data.error] || data.error, ...details].join(" — "));
      }
      const savedNote = data?.saved
        ? '<div style="margin-top:7px;color:#9dffcf">✓ Escaneo y fotos guardados en tu historial privado.</div>'
        : '<div style="margin-top:7px;color:#ffcb74">⚠ Identificación lista, pero no se pudo guardar en el historial. No repitas el análisis todavía.</div>';
      $('resTitle').textContent = 'RESULTADO JARVIS';
      $('resBody').innerHTML = render(data?.result || {}) +
        '<div style="margin-top:4px;opacity:.65;font-size:11px">Modelo: ' + esc(data?.model || 'no informado') + ' · fotos analizadas: ' + imgs.length + '</div>' +
        savedNote;
      $('resPanel').classList.remove('hidden');
      info.textContent = 'Resultado listo. Cerralo con ✕ para seguir escaneando.';
      // Keep the AI result visible. The live camera detector also writes to #info
      // on every frame; release this hold only when the user captures/selects again.
      keepErrorVisible = true;
      if (data?.saved && typeof window.JCS_refreshHistory === 'function') window.JCS_refreshHistory();
    } catch (e) {
      keepErrorVisible = true;
      const message = esc(e.message || 'Error inesperado').replace(/\r?\n/g, '<br>');
      $('resTitle').textContent = 'NO SE PUDO IDENTIFICAR';
      $('resBody').innerHTML = '<span style="color:#ff7a7a">' + message + '</span>' +
        '<div style="margin-top:6px;color:#ffcb74;font-size:11px">El error queda visible hasta que cierres este panel.</div>';
      $('resPanel').classList.remove('hidden');
      info.textContent = 'Revisá el resultado o el error en el panel.';
    } finally {
      window.JCS_hold = keepErrorVisible;
      btn.disabled = false;
    }
  }

  $('bId').addEventListener('click', run);
})();
