// JARVIS Car Scanner · Fase 3 · identificación con IA
(() => {
  const $ = id => document.getElementById(id);
  const ERR = {
    no_autenticado: 'Sesión vencida. Ingresá de nuevo desde ⚙.',
    sin_clave: 'Falta tu clave de OpenRouter. Cargala en ⚙.',
    sin_clave_groq: 'Falta tu clave de Groq. Cargala en ⚙.',
    sin_clave_openrouter: 'Falta tu clave de OpenRouter. Cargala en ⚙.',
    limite_diario_gratis: 'Llegaste al máximo diario gratuito de Groq. Volvé mañana o cambiá a OpenRouter.',
    limite_por_minuto_gratis: 'Llegaste al límite gratuito por minuto de Groq. Esperá un momento.',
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
    modelo_no_gratuito: 'Ese modelo no es gratuito. Elegí uno con entrada y salida a $0.',
    no_se_pudo_verificar_precio_gratis: 'No se pudo verificar que el modelo sea gratuito. No se envió la foto; probá más tarde.',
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

  const isUrl = u => /^https:\/\//i.test(String(u || ''));
  const link = (u, label) => isUrl(u) ? '<a href="' + esc(u) + '" target="_blank" rel="noopener noreferrer">' + esc(label || 'fuente') + '</a>' : '';
  const badge = kind => '<span class="dbadge ' + kind + '">' + ({ ok: 'CONFIRMADO', est: 'ESTIMADO', na: 'NO DISPONIBLE' }[kind]) + '</span>';
  const fmt = (v, unit) => (v === null || v === undefined || v === '') ? '' : esc(v) + (unit ? ' ' + esc(unit) : '');
  const yearsOf = g => [g.start_year, g.end_year || (g.start_year ? 'presente' : '')].filter(Boolean).join('–');

  // Ficha técnica: solo datos del catálogo con fuente se marcan como confirmados.
  function renderSheet(catalog, candidate) {
    const matches = Array.isArray(catalog?.matches) ? catalog.matches : [];
    const m = matches[0];
    let h = '<section class="sheet"><div class="result-heading"><span>FICHA TÉCNICA</span><span>ENCICLOPEDIA JARVIS</span></div>';
    if (!m) {
      h += '<p class="sheet-empty">' + badge('na') + ' Este vehículo todavía no tiene una ficha guardada en la enciclopedia. Durante el escaneo JARVIS consulta Groq para buscar datos en fuentes oficiales; los campos no verificados se mantienen pendientes.</p>';
      const research = catalog?.research;
      if (research?.note) h += '<p class="result-note">' + esc(research.note) + '</p>';
      return h + '</section>';
    }
    const img = (m.bavaria360?.records || []).flatMap(r => r.images || []).find(i => i.publishable && isUrl(i.image_url));
    if (img) {
      h += '<figure class="sheet-img"><img src="' + esc(img.image_url) + '" alt="' + esc(m.candidate) + '" loading="lazy" referrerpolicy="no-referrer">' +
        '<figcaption>' + [img.author && 'Autor: ' + esc(img.author), img.license && esc(img.license), link(img.source_page || img.source_url, 'origen')].filter(Boolean).join(' · ') + '</figcaption></figure>';
    }
    const rows = [];
    const row = (k, v, kind, src) => rows.push('<tr><th>' + esc(k) + '</th><td>' + (v || '—') + ' ' + badge(v ? kind : 'na') + (src ? ' <small>' + src + '</small>' : '') + '</td></tr>');
    const brandSource = m.brand?.official_domain_source_url || m.brand?.source_url;
    row('Marca', esc(m.brand?.name) + (m.brand?.country ? ' · ' + esc(m.brand.country) : ''), brandSource ? 'ok' : 'est', link(brandSource, 'fuente oficial'));
    row('Modelo', esc(m.model?.name) + (m.model?.segment ? ' · ' + esc(m.model.segment) : ''), m.model?.source_url ? 'ok' : 'est', link(m.model?.source_url, m.model?.source_name || 'fuente'));
    const gens = Array.isArray(m.generations) ? m.generations : [];
    const g = m.status === 'generation_match' || m.status === 'technical_data_available'
      ? (gens.find(x => String(x.code || '').toLowerCase() === String(candidate?.generation || '').toLowerCase()) || gens[0]) : null;
    if (g) {
      row('Generación', esc([g.code, g.name].filter(Boolean).join(' · ')), g.source_url ? 'ok' : 'est', link(g.source_url, g.source_name || 'fuente'));
      row('Años de fabricación', esc(yearsOf(g)), g.source_url ? 'ok' : 'est');
      row('Carrocería', esc((g.body_styles || []).join(', ')), g.source_url ? 'ok' : 'est');
    } else {
      row('Generación', esc(candidate?.generation || ''), 'est');
      if (gens.length) h += '<p class="result-note"><b>Generaciones registradas:</b> ' + gens.map(x => esc([x.code, yearsOf(x)].filter(Boolean).join(' '))).join(' · ') + '</p>';
    }
    h += '<table class="sheet-table">' + rows.join('') + '</table>';
    const facts = Array.isArray(m.facts) ? m.facts : [];
    if (facts.length) {
      h += '<details class="sheet-version"><summary>HISTORIA Y DATOS GENERALES · ' + facts.length + ' campos guardados</summary><ul>' +
        facts.slice(0, 24).map(f => '<li>' + esc(f.field) + ': ' + fmt(f.value, f.unit) +
          ' ' + badge(f.source_url ? 'ok' : 'na') +
          (f.market && f.market !== 'Global' ? ' <small>' + esc(f.market) + '</small>' : '') +
          (f.source_url ? ' <small>' + link(f.source_url, f.source_name || 'fuente') + '</small>' : '') +
          '</li>').join('') + '</ul></details>';
    }
    const versions = Array.isArray(m.versions) ? m.versions : [];
    if (versions.length) {
      h += '<div class="sheet-sub">VERSIONES Y MOTORES REGISTRADOS</div><p class="result-note">Datos por versión: no son específicos de este auto hasta confirmar la versión exacta (VIN o insignia).</p>';
      versions.slice(0, 6).forEach(v => {
        const engines = (v.engines || []).map(e => {
          const parts = [e.name || e.code, e.configuration, e.displacement_cc && e.displacement_cc + ' cm³', e.fuel, e.aspiration, e.hybrid_type,
            e.power_hp && e.power_hp + ' CV', e.power_kw && e.power_kw + ' kW', e.torque_nm && e.torque_nm + ' Nm'].filter(Boolean).map(esc).join(' · ');
          return '<li>' + parts + ' ' + badge(e.source_url ? 'ok' : 'est') + (e.source_url ? ' <small>' + link(e.source_url, e.source_name || 'fuente') + '</small>' : '') + (e.market ? ' <small>Mercado: ' + esc(e.market) + '</small>' : '') + '</li>';
        }).join('');
        const specs = (v.specs || []).filter(x => x.value !== null && x.value !== '').slice(0, 14).map(x =>
          '<li>' + esc(x.field) + ': ' + fmt(x.value, x.unit) + ' ' + badge(x.source_url ? 'ok' : 'est') + (x.market ? ' <small>' + esc(x.market) + '</small>' : '') + (x.source_url ? ' <small>' + link(x.source_url, x.source_name || 'fuente') + '</small>' : '') + '</li>').join('');
        h += '<details class="sheet-version"><summary>' + esc(v.name) + (v.years ? ' · ' + esc(v.years) : '') + (v.market ? ' · ' + esc(v.market) : '') + '</summary>' +
          (engines ? '<ul>' + engines + '</ul>' : '<p class="result-note">' + badge('na') + ' Sin motores registrados.</p>') +
          (specs ? '<ul>' + specs + '</ul>' : '') + (v.source_url ? '<small>' + link(v.source_url, v.source_name || 'fuente de la versión') + '</small>' : '') + '</details>';
      });
    } else {
      h += '<p class="result-note">' + badge('na') + ' Motor, potencia, torque, transmisión, tracción y prestaciones: todavía no hay datos verificados suficientes para esta generación. Groq los buscará en fuentes oficiales cuando la búsqueda esté disponible; no se muestran cifras inventadas.</p>';
    }
    const legacy = m.bavaria360;
    if (legacy?.records?.length) {
      h += '<details class="sheet-version"><summary>' + esc(legacy.source) + ' · ' + legacy.records.length + ' registro(s)</summary><p class="result-note">' + esc(legacy.note || '') + '</p><ul>' +
        legacy.records.slice(0, 8).map(r => '<li>' + esc([r.name, r.years].filter(Boolean).join(' · ')) + ' ' + badge(r.source_verified ? 'ok' : 'est') + (r.source_url ? ' <small>' + link(r.source_url, r.source_name || 'fuente') + '</small>' : '') + '</li>').join('') + '</ul></details>';
    }
    if (catalog?.note) h += '<p class="result-disclaimer">' + esc(catalog.note) + '</p>';
    return h + '</section>';
  }

  window.JCS_renderSheet = renderSheet;
  function render(r) {
    const candidates = Array.isArray(r.candidates) ? r.candidates.slice(0, 3) : [];
    const observations = Array.isArray(r.observations) ? r.observations : [];
    let h = '<section class="result-panel"><div class="result-heading"><span>ANÁLISIS VISUAL JARVIS</span><span>' + (r.confirmed ? 'CONFIRMADO' : 'IDENTIFICACIÓN PROBABLE') + '</span></div>';
    if (observations.length) {
      h += '<div class="result-observations"><b>Observaciones:</b> ' + observations.map(esc).join(' · ') + '</div>';
    }
    if (!r.vehicle_visible || !candidates.length) {
      h += '<div class="result-empty">No pude identificar un vehículo con evidencia suficiente.' +
        (r.ask_for ? '<br><b>JARVIS recomienda:</b> ' + esc(r.ask_for) : ' Probá con una imagen más clara o un ángulo diferente.') + '</div>';
      if (r.uncertainty) h += '<div class="result-note">' + esc(r.uncertainty) + '</div>';
      return h + '</section>';
    }
    candidates.forEach((candidate, index) => {
      const brandOnly = candidate.make && !candidate.model;
      const name = [candidate.make, candidate.model].filter(Boolean).join(' ');
      const metadata = [
        candidate.generation && 'Generación estimada: ' + candidate.generation,
        candidate.year_estimate ? 'Año probable: ' + candidate.year_estimate : (candidate.years && 'Producción: ' + candidate.years),
        candidate.body
      ].filter(Boolean);
      const cues = Array.isArray(candidate.visual_cues) ? candidate.visual_cues.filter(Boolean).slice(0, 5) : [];
      const trims = Array.isArray(candidate.trim_options) ? candidate.trim_options.filter(t => t && t.name).slice(0, 2) : [];
      const engines = Array.isArray(candidate.engine_options) ? candidate.engine_options.filter(e => e && e.engine).slice(0, 2) : [];
      h += '<article class="result-candidate ' + (index === 0 ? 'primary' : '') + '">' +
        '<div class="result-overline"><span>' + (index === 0 ? 'CANDIDATO PRINCIPAL' : 'ALTERNATIVA ' + index) + '</span><span class="result-score">ESTIMACIÓN VISUAL</span></div>' +
        '<h3>' + esc(name || 'Vehículo sin identificar completamente') + '</h3>' +
        (brandOnly ? '<p class="result-note">Solo se reconoce la marca; el modelo no se puede determinar con esta foto.</p>' : '') +
        (metadata.length ? '<div class="result-meta">' + metadata.map(value => '<span class="result-chip">' + esc(value) + '</span>').join('') + '</div>' : '') +
        (cues.length ? '<p class="result-cues"><b>' + (index === 0 ? 'Rasgos que lo respaldan:' : 'Por qué podría ser este:') + '</b> ' + cues.map(esc).join(' · ') + '</p>' : '') +
        (trims.length ? '<p class="result-cues"><b>Versión' + (candidate.trim_confident ? ' (insignia visible):' : ' posible:') + '</b> ' + trims.map(t => esc(t.name) + (t.how_to_tell ? ' <small>(' + esc(t.how_to_tell) + ')</small>' : '')).join(' · ') + '</p>' : '') +
        (engines.length ? '<p class="result-cues"><b>Motorización probable:</b> ' + engines.map(e => esc(e.engine) + (e.note ? ' <small>(' + esc(e.note) + ')</small>' : '')).join(' · ') + '</p>' : '') +
        (candidate.model && typeof window.JCS_fsRegister === 'function' ? '<button type="button" class="fs-open" data-fs="' + window.JCS_fsRegister(candidate, index === 0 ? r.catalog : null) + '">VER FICHA COMPLETA · FOTOS Y MOTOR</button>' : '') +
        '</article>';
    });
    h += '<div class="fix"><button type="button" class="fs-open-fix">NO ES ESTE AUTO</button><form class="fix-form" hidden>' +
      '<input name="make" placeholder="Marca (ej. Volkswagen)" maxlength="60" required>' +
      '<input name="model" placeholder="Modelo (ej. Nivus)" maxlength="80" required>' +
      '<button type="submit">VER FICHA CORRECTA</button></form></div>';
    if (r.market_note) h += '<div class="result-note"><b>Mercado:</b> ' + esc(r.market_note) + '</div>';
    if (r.uncertainty) h += '<div class="result-note">' + esc(r.uncertainty) + '</div>';
    if (r.ask_for) h += '<div class="result-note"><b>Para afinar:</b> ' + esc(r.ask_for) + '</div>';
    if (r.catalog) h += renderSheet(r.catalog, candidates[0]);
    h += '<div class="result-disclaimer">La identificación visual es una estimación, no una probabilidad calibrada. La versión y motorización exactas se confirman con VIN, insignias o documentación.</div></section>';
    return h;
  }
  window.JCS_renderResult = render;

  // Corrección manual: abre la ficha del modelo que indica el usuario (no entrena a la IA).
  document.addEventListener('click', e => {
    const b = e.target.closest && e.target.closest('.fs-open-fix');
    if (b) b.nextElementSibling.hidden = !b.nextElementSibling.hidden;
  });
  document.addEventListener('submit', e => {
    if (!e.target.classList || !e.target.classList.contains('fix-form')) return;
    e.preventDefault();
    const make = e.target.elements.make.value.trim(), model = e.target.elements.model.value.trim();
    if (make && model && window.JCS_fsRegister && window.JCS_openFullSheet) window.JCS_openFullSheet(window.JCS_fsRegister({ make, model }, null));
  });

  // Estados reales del análisis: cada paso se marca solo cuando ocurre.
  const STEPS = ['Preparando imagen', 'Analizando características (IA)', 'Comparando candidatos', 'Consultando enciclopedia', 'Preparando ficha técnica', 'Resultado'];
  function stages(done, active, failed) {
    return '<ol class="stages">' + STEPS.map((label, i) => {
      const cls = i < done ? 'done' : i === active ? (failed ? 'fail' : 'active') : '';
      return '<li class="' + cls + '">' + esc(label) + (i === 1 && active === 1 && !failed ? ' <small>· en el servidor, incluye pasos 2–4</small>' : '') + '</li>';
    }).join('') + '</ol>';
  }

  async function fingerprint(list) {
    try {
      const buf = new TextEncoder().encode(list.join('|'));
      const d = await crypto.subtle.digest('SHA-256', buf);
      return Array.from(new Uint8Array(d)).map(b => b.toString(16).padStart(2, '0')).join('');
    } catch (_) { return null; }
  }
  let busy = false;
  const done = new Map(); // huella de fotos -> HTML del resultado (evita escaneos duplicados)
  window.JCS_isIdentificationBusy = () => busy;
  window.JCS_clearIdentificationMemory = () => {
    if (busy) return false;
    done.clear();
    return true;
  };
  const retryUntil = { t: 0 };

  async function run() {
    if (busy) return; // evita dobles solicitudes por un mismo toque
    const info = $('info'), btn = $('bId');
    let keepErrorVisible = false;
    const sb = window.JCS_sb;
    if (!sb) {
      window.JCS_hold = true;
      info.textContent = 'Falta conectar Supabase (config.js).';
      return;
    }
    const wait = Math.ceil((retryUntil.t - Date.now()) / 1000);
    if (wait > 0) {
      window.JCS_hold = true;
      info.innerHTML = '<span style="color:#ffcb74">El proveedor pidió esperar. Reintentá en ' + wait + ' segundos.</span>';
      return;
    }

    const selectedImages = Array.isArray(window.JCS_captures) && window.JCS_captures.length
      ? window.JCS_captures.slice(0, 4)
      : (window.lastCap ? [window.lastCap] : []);
    if (!selectedImages.length) {
      window.JCS_hold = false;
      info.textContent = 'Primero capturá o elegí una foto del vehículo.';
      return;
    }

    busy = true;
    btn.disabled = true;
    window.JCS_hold = true;
    info.innerHTML = stages(0, 0);
    try {
      const fp = await fingerprint(selectedImages);
      if (fp && done.has(fp)) {
        info.innerHTML = done.get(fp) + '<div class="result-save">Estas mismas fotos ya se analizaron: se muestra el resultado anterior sin consultar de nuevo a la IA.</div>';
        keepErrorVisible = true;
        return;
      }
      const auth = await sb.auth.getSession();
      if (auth.error) throw auth.error;
      const session = auth.data?.session;
      if (!session) {
        info.innerHTML = 'Ingresá a tu cuenta desde <b>⚙</b> para identificar.';
        keepErrorVisible = true;
        return;
      }

      const imgs = await Promise.all(selectedImages.map(src => downscale(src)));
      info.innerHTML = stages(1, 1);
      const { data, error } = await sb.functions.invoke('identify', { body: { images: imgs } });
      const fail = (code, status, message, retry) => {
        if (retry) retryUntil.t = Date.now() + retry * 1000;
        const details = [];
        if (status) details.push('HTTP ' + status);
        if (retry) details.push('Reintentá en ' + Math.ceil(retry) + ' segundos');
        if (message && status !== 429) details.push(message);
        return new Error([ERR[code] || code, ...details].join(' — '));
      };
      if (error) {
        let j = {};
        try { j = await error.context.json(); } catch (_) {}
        throw fail(j.error || error.message, j.provider_status, j.provider_message, Number(j.retry_after_seconds) || null);
      }
      if (data && data.error) throw fail(data.error, data.provider_status, data.provider_message, Number(data.retry_after_seconds) || null);
      info.innerHTML = stages(4, 4);
      const r = data?.result || {};
      const savedNote = data?.saved
        ? '<div class="result-save">✓ Escaneo y fotos guardados en tu historial privado.</div>'
        : '<div class="result-save warning">⚠ Identificación lista, pero no se pudo guardar en el historial. No repitas el análisis todavía.</div>';
      const html = render(r) +
        '<div class="result-model">Modelo: ' + esc(data?.model || 'no informado') + ' · fotos analizadas: ' + (data?.photos || imgs.length) +
        (data?.photos_captured > data?.photos ? ' de ' + data.photos_captured + ' (límite del proveedor)' : '') + '</div>';
      if (fp) done.set(fp, html + savedNote);
      info.innerHTML = html + savedNote;
      info.scrollTop = 0;
      // Mantener visible el resultado: el detector en vivo no lo pisa hasta nueva captura.
      keepErrorVisible = true;
      if (data?.saved && typeof window.JCS_refreshHistory === 'function') window.JCS_refreshHistory();
    } catch (e) {
      keepErrorVisible = true;
      const message = esc(e.message || 'Error inesperado').replace(/\r?\n/g, '<br>');
      info.innerHTML = '<span style="color:#ff7a7a">' + message + '</span>' +
        '<div style="margin-top:6px;color:#ffcb74;font-size:11px">Tus fotos siguen cargadas: podés volver a tocar IDENTIFICAR cuando quieras.</div>';
    } finally {
      window.JCS_hold = keepErrorVisible;
      busy = false;
      btn.disabled = false;
    }
  }

  $('bId').addEventListener('click', run);
})();
