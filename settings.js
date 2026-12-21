// JARVIS Car Scanner · Fase 2 · cuenta, proveedor Groq, clave y modelo
(() => {
  const $ = id => document.getElementById(id);
  const cfg = window.JCS_CONFIG || {};
  const configured = !!(cfg.SUPABASE_URL && cfg.SUPABASE_ANON_KEY && !/TU-PROYECTO|TU_/.test(cfg.SUPABASE_URL + cfg.SUPABASE_ANON_KEY));
  let sb = null, models = [], currentModel = null, provider = 'groq', saved = null;

  const ERR = {
    no_autenticado: 'Sesión vencida. Volvé a ingresar.',
    formato_de_clave_invalido: 'La clave de Groq debe comenzar con gsk_.',
    clave_rechazada_por_groq: 'Groq rechazó la clave. Revisá que esté completa y activa.',
    groq_no_disponible: 'Groq no responde ahora. Probá más tarde.',
    demasiados_intentos: 'Demasiados intentos. Probá de nuevo en un rato.',
    modelo_invalido: 'Modelo inválido.',
    server_misconfigured: 'Falta configurar el secreto KEY_ENC_SECRET en Supabase.',
    error_interno: 'Error interno del servidor.'
  };
  const say = (id, text, cls) => { const e = $(id); e.textContent = text || ''; e.className = cls || ''; };

  async function call(action, extra = {}) {
    const { data, error } = await sb.functions.invoke('settings', { body: { action, ...extra } });
    if (error) {
      let m = error.message;
      try { const j = await error.context.json(); m = j.error || m; } catch (_) {}
      throw new Error(ERR[m] || m);
    }
    if (data && data.error) throw new Error(ERR[data.error] || data.error);
    return data;
  }

  function show(which) {
    $('secAuth').classList.toggle('hidden', which !== 'auth');
    $('secMain').classList.toggle('hidden', which !== 'main');
  }

  const LABEL = { groq: 'Groq' };
  function keyInfo() {
    return saved?.groq || { hasKey: false, last4: null };
  }
  function renderProvider() {
    provider = 'groq';
    $('pSel').value = 'groq';
    $('kTitle').textContent = 'CLAVE DE GROQ';
    $('kIn').placeholder = 'gsk_...';
    const k = keyInfo();
    say('keyState', k.hasKey ? 'Clave guardada: ····' + k.last4 : 'No hay clave de Groq guardada.', k.hasKey ? 'ok' : '');
    say('modelState', 'Modelo actual: ' + (currentModel || 'ninguno elegido para Groq'));
    say('pState', 'Groq analiza las fotos con el modelo de visión seleccionado. La búsqueda web de la enciclopedia usa GPT-OSS 20B y puede consumir tokens/crédito según el plan de Groq.');
    $('catalogSearchEnabled').checked = !!saved?.catalogWebSearchEnabled;
    $('bCatalogFill').disabled = !saved?.catalogWebSearchEnabled || !k.hasKey;
    $('mSearch').classList.add('hidden'); $('mList').classList.add('hidden'); say('mMsg', '');
  }

  async function refreshState(session) {
    if (!session) { show('auth'); return; }
    show('main');
    $('who').textContent = 'Sesión: ' + (session.user.email || 'usuario');
    say('keyState', 'Verificando…');
    try {
      saved = await call('get');
      provider = 'groq';
      currentModel = saved.provider === 'groq' ? saved.model : null;
      renderProvider();
    } catch (e) { say('keyState', e.message, 'err'); }
  }

  function renderModels() {
    const q = $('mSearch').value.trim().toLowerCase();
    const sel = $('mList');
    sel.textContent = '';
    models.filter(m => !q || (m.id + ' ' + m.name).toLowerCase().includes(q)).slice(0, 200).forEach(m => {
      const o = document.createElement('option');
      o.value = m.id;
      const price = m.in_per_m == null || provider === 'groq' ? '' : ' · $' + m.in_per_m + '/M entrada';
      o.textContent = m.name + price;
      if (m.id === currentModel) o.selected = true;
      sel.appendChild(o);
    });
  }

  function init() {
    $('bCfg').onclick = () => $('cfg').classList.remove('hidden');
    $('cfgClose').onclick = () => $('cfg').classList.add('hidden');

    if (!configured) {
      say('cfgNotice', 'Falta conectar Supabase: completá SUPABASE_URL y SUPABASE_ANON_KEY en config.js (ver README).', 'err');
      return;
    }
    if (!window.supabase) { say('cfgNotice', 'No se pudo cargar la librería de Supabase (revisá tu conexión).', 'err'); return; }
    sb = window.supabase.createClient(cfg.SUPABASE_URL, cfg.SUPABASE_ANON_KEY, { auth: { persistSession: true, autoRefreshToken: true } });

    window.JCS_sb = sb;
    sb.auth.onAuthStateChange((_ev, session) => { setTimeout(() => refreshState(session), 0); });
    sb.auth.getSession().then(({ data }) => refreshState(data.session));

    $('pSel').value = 'groq';

    const creds = () => ({ email: $('aEmail').value.trim(), password: $('aPass').value });
    $('bIn').onclick = async () => {
      say('aMsg', 'Ingresando…');
      const { error } = await sb.auth.signInWithPassword(creds());
      say('aMsg', error ? 'No pude ingresar: ' + error.message : '', error ? 'err' : '');
      if (!error) $('aPass').value = '';
    };
    $('bUp').onclick = async () => {
      const c = creds();
      if (c.password.length < 8) { say('aMsg', 'La contraseña necesita al menos 8 caracteres.', 'err'); return; }
      say('aMsg', 'Creando cuenta…');
      const { data, error } = await sb.auth.signUp(c);
      if (error) { say('aMsg', 'No pude crear la cuenta: ' + error.message, 'err'); return; }
      $('aPass').value = '';
      say('aMsg', data.session ? '' : 'Cuenta creada. Revisá tu correo para confirmarla y después ingresá.', 'ok');
    };
    $('bOut').onclick = async () => { await sb.auth.signOut(); };

    $('bKeySave').onclick = async () => {
      const key = $('kIn').value.trim();
      if (!key) { say('kMsg', 'Pegá tu clave de Groq primero.', 'err'); return; }
      if (!key.startsWith('gsk_')) { say('kMsg', 'Esta aplicación utiliza una clave de Groq (gsk_).', 'err'); return; }
      say('kMsg', 'Validando con Groq…');
      try {
        const result = await call('save_key', { key });
        $('kIn').value = '';
        if (saved) saved.groq = { hasKey: true, last4: result.last4 };
        say('kMsg', 'Clave guardada de forma segura (····' + result.last4 + ').', 'ok');
        renderProvider();
      } catch (e) { say('kMsg', e.message, 'err'); }
    };
    $('bKeyDel').onclick = async () => {
      if (!confirm('¿Borrar la clave de Groq guardada en el servidor?')) return;
      try {
        await call('delete_key', { provider: 'groq' });
        if (saved) saved.groq = { hasKey: false };
        say('kMsg', 'Clave de Groq borrada.', 'ok'); renderProvider();
      } catch (e) { say('kMsg', e.message, 'err'); }
    };

    $('bModels').onclick = async () => {
      say('mMsg', 'Cargando modelos con visión…');
      try {
        const r = await call('list_models', { provider });
        models = r.models || [];
        $('mSearch').classList.remove('hidden');
        $('mList').classList.remove('hidden');
        renderModels();
        say('mMsg', models.length + ' modelo(s) de visión disponibles en Groq.', 'ok');
      } catch (e) { say('mMsg', e.message, 'err'); }
    };
    $('mSearch').oninput = renderModels;
    $('mList').onchange = async e => {
      const id = e.target.value;
      try {
        await call('set_model', { model: id, provider: 'groq' });
        currentModel = id;
        if (saved) { saved.model = id; saved.provider = 'groq'; }
        say('modelState', 'Modelo actual: ' + id);
        say('mMsg', 'Modelo guardado.', 'ok');
      } catch (er) { say('mMsg', er.message, 'err'); }
    };

    $('catalogSearchEnabled').onchange = async () => {
      const enabled = $('catalogSearchEnabled').checked;
      $('catalogSearchEnabled').disabled = true;
      try {
        const result = await call('set_catalog_search', { enabled });
        if (saved) saved.catalogWebSearchEnabled = result.enabled === true;
        say('catalogFillMsg', result.enabled
          ? 'Búsqueda oficial de Groq activada. Solo se ejecutará cuando falten datos en la enciclopedia.'
          : 'Búsqueda web desactivada. Los modelos ya guardados seguirán consultándose desde Supabase.', 'ok');
      } catch (error) {
        $('catalogSearchEnabled').checked = !enabled;
        say('catalogFillMsg', error.message, 'err');
      } finally {
        $('catalogSearchEnabled').disabled = false;
        renderProvider();
      }
    };

    $('bCatalogFill').onclick = async () => {
      if (!saved?.catalogWebSearchEnabled) {
        say('catalogFillMsg', 'Activá primero la búsqueda web de Groq.', 'err');
        return;
      }
      $('bCatalogFill').disabled = true;
      say('catalogFillMsg', 'Buscando la siguiente ficha incompleta en fuentes oficiales…');
      try {
        const { data, error } = await sb.functions.invoke('identify', { body: { action: 'catalog_backfill' } });
        if (error) {
          let detail = error.message;
          try { const payload = await error.context.json(); detail = payload.error || detail; } catch (_) {}
          throw new Error(detail);
        }
        if (data?.error) throw new Error(data.error);
        if (data?.completed) {
          say('catalogFillMsg', 'BAVARIA 360 no tiene más candidatos pendientes según los criterios actuales.', 'ok');
        } else {
          const candidate = data?.candidate || {};
          const research = data?.research || {};
          const label = [candidate.make, candidate.model, candidate.generation].filter(Boolean).join(' · ');
          say('catalogFillMsg', label + ' — ' + (research.status || 'procesado') +
            '. Registros guardados: ' + (research.saved_rows || 0) + '. ' +
            (research.note || data.progress_note || ''), Number(research.saved_rows) > 0 ? 'ok' : '');
        }
      } catch (error) {
        const messages = {
          busqueda_no_activada: 'Activá la búsqueda web de Groq antes de completar la enciclopedia.',
          sin_clave_groq: 'Guardá primero tu clave de Groq.',
          demasiadas_investigaciones: 'Llegaste al límite de 4 investigaciones por hora.',
        };
        say('catalogFillMsg', messages[error.message] || error.message, 'err');
      } finally {
        $('bCatalogFill').disabled = !saved?.catalogWebSearchEnabled || !keyInfo().hasKey;
      }
    };
  }

  init();
})();
