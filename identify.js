// JARVIS Car Scanner · Fase 3 · identificación con IA
(() => {
  const $ = id => document.getElementById(id);
  const ERR = {
    no_autenticado: 'Sesión vencida. Ingresá de nuevo desde ⚙.',
    sin_clave: 'Falta tu clave de OpenRouter. Cargala en ⚙.',
    sin_modelo: 'Falta elegir un modelo con visión en ⚙.',
    imagen_invalida: 'La imagen no es válida o es demasiado grande.',
    demasiados_intentos: 'Demasiadas identificaciones en la última hora. Probá más tarde.',
    clave_invalida_en_openrouter: 'OpenRouter rechazó tu clave. Volvé a cargarla en ⚙.',
    saldo_insuficiente: 'Tu cuenta de OpenRouter no tiene saldo para este modelo.',
    limite_openrouter: 'OpenRouter limitó las consultas. Esperá un momento.',
    openrouter_error: 'OpenRouter devolvió un error. Probá con otro modelo.',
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
    const cs = r.candidates || [];
    if (!r.vehicle_visible || !cs.length) {
      return 'No pude identificar un vehículo en esta captura.' + (r.ask_for ? '<br><b>JARVIS pregunta:</b> ' + esc(r.ask_for) : '');
    }
    let h = '';
    cs.forEach((c, i) => {
      const pct = Math.round(c.confidence * 100);
      const name = [c.make, c.model].filter(Boolean).join(' ');
      const meta = [c.generation, c.years, c.body].filter(Boolean).join(' · ');
      h += '<div style="margin-bottom:8px"><b>' + (i + 1) + '. ' + esc(name) + '</b><span class="tag">' + pct + '% PROBABLE</span>' +
        (meta ? '<br>' + esc(meta) : '') +
        (c.visual_cues && c.visual_cues.length ? '<br><span style="opacity:.8">Detalles: ' + c.visual_cues.map(esc).join('; ') + '</span>' : '') + '</div>';
    });
    if (r.uncertainty) h += '<div style="opacity:.85">' + esc(r.uncertainty) + '</div>';
    if (r.ask_for) h += '<div style="margin-top:6px"><b>JARVIS pregunta:</b> ' + esc(r.ask_for) + '</div>';
    h += '<div style="margin-top:6px;opacity:.65;font-size:11px">Reconocimiento visual probable, no confirmado. La versión y el motor exactos requieren más datos (VIN o ficha).</div>';
    return h;
  }

  async function run() {
    const info = $('info'), btn = $('bId');
    const sb = window.JCS_sb;
    window.JCS_hold = true;
    if (!sb) { info.textContent = 'Falta conectar Supabase (config.js).'; return; }
    if (!window.lastCap) { info.textContent = 'Primero capturá un vehículo.'; return; }
    const { data: { session } } = await sb.auth.getSession();
    if (!session) { info.innerHTML = 'Ingresá a tu cuenta desde <b>⚙</b> para identificar.'; return; }

    btn.disabled = true;
    info.textContent = 'JARVIS analizando la imagen…';
    try {
      const img = await downscale(window.lastCap);
      const { data, error } = await sb.functions.invoke('identify', { body: { image: img } });
      if (error) {
        let m = error.message;
        try { const j = await error.context.json(); m = j.error || m; } catch (_) {}
        throw new Error(ERR[m] || m);
      }
      if (data && data.error) throw new Error(ERR[data.error] || data.error);
      info.innerHTML = render(data.result) +
        '<div style="margin-top:4px;opacity:.55;font-size:11px">Modelo: ' + esc(data.model) + ' · tocá la pantalla para volver a escanear</div>';
    } catch (e) {
      info.innerHTML = '<span style="color:#ff7a7a">' + esc(e.message) + '</span>';
    } finally {
      btn.disabled = false;
    }
  }

  $('bId').addEventListener('click', run);
})();
