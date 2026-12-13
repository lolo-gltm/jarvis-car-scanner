// JARVIS Car Scanner · Fase 2 · cuenta, clave de OpenRouter y modelo
(() => {
  const $ = id => document.getElementById(id);
  const cfg = window.JCS_CONFIG || {};
  const configured = !!(cfg.SUPABASE_URL && cfg.SUPABASE_ANON_KEY && !/TU-PROYECTO|TU_/.test(cfg.SUPABASE_URL + cfg.SUPABASE_ANON_KEY));
  let sb = null, models = [], currentModel = null;

  const ERR = {
    no_autenticado: 'Sesión vencida. Volvé a ingresar.',
    formato_de_clave_invalido: 'La clave no tiene el formato de OpenRouter (empieza con sk-or-).',
    clave_rechazada_por_openrouter: 'OpenRouter rechazó la clave. Revisá que esté completa y activa.',
    demasiados_intentos: 'Demasiados intentos. Probá de nuevo en un rato.',
    modelo_invalido: 'Modelo inválido.',
    openrouter_no_disponible: 'OpenRouter no responde ahora. Probá más tarde.',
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

  async function refreshState(session) {
    if (!session) { show('auth'); return; }
    show('main');
    $('who').textContent = 'Sesión: ' + (session.user.email || 'usuario');
    say('keyState', 'Verificando…');
    try {
      const s = await call('get');
      say('keyState', s.hasKey ? 'Clave guardada: ····' + s.last4 : 'No hay clave guardada.', s.hasKey ? 'ok' : '');
      currentModel = s.model;
      say('modelState', 'Modelo actual: ' + (s.model || 'ninguno elegido'));
    } catch (e) { say('keyState', e.message, 'err'); }
  }

  function renderModels() {
    const q = $('mSearch').value.trim().toLowerCase();
    const sel = $('mList');
    sel.textContent = '';
    models.filter(m => !q || (m.id + ' ' + m.name).toLowerCase().includes(q)).slice(0, 200).forEach(m => {
      const o = document.createElement('option');
      o.value = m.id;
      const price = m.in_per_m == null ? '' : ' · $' + m.in_per_m + '/M entrada';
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
      say('kMsg', 'Validando con OpenRouter…');
      try {
        const r = await call('save_key', { key });
        $('kIn').value = '';
        say('kMsg', 'Clave guardada de forma segura (····' + r.last4 + ').', 'ok');
        say('keyState', 'Clave guardada: ····' + r.last4, 'ok');
      } catch (e) { say('kMsg', e.message, 'err'); }
    };
    $('bKeyDel').onclick = async () => {
      if (!confirm('¿Borrar la clave guardada en el servidor?')) return;
      try { await call('delete_key'); say('kMsg', 'Clave borrada.', 'ok'); say('keyState', 'No hay clave guardada.'); }
      catch (e) { say('kMsg', e.message, 'err'); }
    };

    $('bModels').onclick = async () => {
      say('mMsg', 'Cargando modelos con visión…');
      try {
        const r = await call('list_models');
        models = r.models || [];
        $('mSearch').classList.remove('hidden');
        $('mList').classList.remove('hidden');
        renderModels();
        say('mMsg', models.length + ' modelos con visión. Tocá uno para elegirlo.', 'ok');
      } catch (e) { say('mMsg', e.message, 'err'); }
    };
    $('mSearch').oninput = renderModels;
    $('mList').onchange = async e => {
      const id = e.target.value;
      try {
        await call('set_model', { model: id });
        currentModel = id;
        say('modelState', 'Modelo actual: ' + id);
        say('mMsg', 'Modelo guardado.', 'ok');
      } catch (er) { say('mMsg', er.message, 'err'); }
    };
  }

  init();
})();
