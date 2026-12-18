// JARVIS Car Scanner · Fase 2 · cuenta, proveedor de IA (Groq u OpenRouter), clave y modelo
(() => {
  const $ = id => document.getElementById(id);
  const cfg = window.JCS_CONFIG || {};
  const configured = !!(cfg.SUPABASE_URL && cfg.SUPABASE_ANON_KEY && !/TU-PROYECTO|TU_/.test(cfg.SUPABASE_URL + cfg.SUPABASE_ANON_KEY));
  let sb = null, models = [], currentModel = null, provider = 'groq', saved = null;

  const ERR = {
    no_autenticado: 'Sesión vencida. Volvé a ingresar.',
    formato_de_clave_invalido: 'La clave no tiene un formato válido (Groq empieza con gsk_ y OpenRouter con sk-or-).',
    clave_rechazada_por_groq: 'Groq rechazó la clave. Revisá que esté completa y activa.',
    groq_no_disponible: 'Groq no responde ahora. Probá más tarde.',
    clave_rechazada_por_openrouter: 'OpenRouter rechazó la clave. Revisá que esté completa y activa.',
    demasiados_intentos: 'Demasiados intentos. Probá de nuevo en un rato.',
    modelo_invalido: 'Modelo inválido.',
    openrouter_no_disponible: 'OpenRouter no responde ahora. Probá más tarde.',
    server_misconfigured: 'Falta configurar el secreto KEY_ENC_SECRET en Supabase.',
    modelo_no_gratuito: 'Ese modelo no es gratuito. Solo se permiten modelos de visión con entrada y salida a $0.',
    no_se_pudo_verificar_precio_gratis: 'No se pudo comprobar el precio del modelo. No se guardó la selección.',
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

  const LABEL = { groq: 'Groq', openrouter: 'OpenRouter' };
  function keyInfo(p) {
    if (!saved) return { hasKey: false, last4: null };
    return p === 'groq' ? (saved.groq || { hasKey: false }) : { hasKey: !!saved.hasKey, last4: saved.last4 };
  }
  function renderProvider() {
    $('pSel').value = provider;
    $('kTitle').textContent = 'CLAVE DE ' + LABEL[provider].toUpperCase();
    $('kIn').placeholder = provider === 'groq' ? 'gsk_...' : 'sk-or-...';
    const k = keyInfo(provider);
    say('keyState', k.hasKey ? 'Clave guardada: ····' + k.last4 : 'No hay clave de ' + LABEL[provider] + ' guardada.', k.hasKey ? 'ok' : '');
    const active = saved && saved.provider === provider;
    say('modelState', 'Modelo actual: ' + (active && currentModel ? currentModel : 'ninguno elegido para ' + LABEL[provider]));
    say('pState', provider === 'groq'
      ? 'Creá tu clave gratis en console.groq.com → API Keys. Groq no entrena con tus fotos. Envía hasta 3 fotos por consulta.'
      : 'OpenRouter: solo modelos de visión con entrada y salida a $0. No se realizan búsquedas web facturables. Los modelos gratis pueden tener límites de uso.');
    $('mSearch').classList.add('hidden'); $('mList').classList.add('hidden'); say('mMsg', '');
  }

  async function refreshState(session) {
    if (!session) { show('auth'); return; }
    show('main');
    $('who').textContent = 'Sesión: ' + (session.user.email || 'usuario');
    say('keyState', 'Verificando…');
    try {
      saved = await call('get');
      currentModel = saved.model;
      provider = saved.model ? (saved.provider || 'openrouter') : 'groq';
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

    $('pSel').onchange = e => { provider = e.target.value === 'openrouter' ? 'openrouter' : 'groq'; renderProvider(); };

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
      if (!key) { say('kMsg', 'Pegá tu clave primero.', 'err'); return; }
      const isGroq = key.startsWith('gsk_');
      if (isGroq !== (provider === 'groq')) { say('kMsg', 'Esa clave no es de ' + LABEL[provider] + '. Cambiá el proveedor arriba o pegá la clave correcta.', 'err'); return; }
      say('kMsg', 'Validando con ' + LABEL[provider] + '…');
      try {
        const r = await call('save_key', { key });
        $('kIn').value = '';
        if (saved) { if (isGroq) saved.groq = { hasKey: true, last4: r.last4 }; else { saved.hasKey = true; saved.last4 = r.last4; } }
        say('kMsg', 'Clave guardada de forma segura (····' + r.last4 + ').', 'ok');
        say('keyState', 'Clave guardada: ····' + r.last4, 'ok');
      } catch (e) { say('kMsg', e.message, 'err'); }
    };
    $('bKeyDel').onclick = async () => {
      if (!confirm('¿Borrar la clave de ' + LABEL[provider] + ' guardada en el servidor?')) return;
      try {
        await call('delete_key', { provider });
        if (saved) { if (provider === 'groq') saved.groq = { hasKey: false }; else { saved.hasKey = false; saved.last4 = null; } }
        say('kMsg', 'Clave borrada.', 'ok'); say('keyState', 'No hay clave de ' + LABEL[provider] + ' guardada.');
      }
      catch (e) { say('kMsg', e.message, 'err'); }
    };

    $('bModels').onclick = async () => {
      say('mMsg', 'Cargando modelos con visión…');
      try {
        const r = await call('list_models', { provider });
        models = (r.models || []).filter(m => Number(m.in_per_m) === 0 && Number(m.out_per_m) === 0);
        $('mSearch').classList.remove('hidden');
        $('mList').classList.remove('hidden');
        renderModels();
        say('mMsg', models.length + ' modelos de visión gratuitos. Entrada y salida a $0.', 'ok');
      } catch (e) { say('mMsg', e.message, 'err'); }
    };
    $('mSearch').oninput = renderModels;
    $('mList').onchange = async e => {
      const id = e.target.value;
      try {
        await call('set_model', { model: id, provider });
        currentModel = id;
        if (saved) { saved.model = id; saved.provider = provider; }
        say('modelState', 'Modelo actual: ' + id);
        say('mMsg', 'Modelo guardado.', 'ok');
      } catch (er) { say('mMsg', er.message, 'err'); }
    };
  }

  init();
})();
