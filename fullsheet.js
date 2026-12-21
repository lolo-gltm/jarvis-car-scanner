// JARVIS Car Scanner · Ficha completa del modelo
// La ficha completa utiliza exclusivamente la enciclopedia Supabase/BAVARIA 360 y los datos de Groq ya guardados.
(() => {
  const esc = t => String(t ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const isUrl = u => /^https:\/\//i.test(String(u || ''));
  const norm = v => String(v ?? '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]/g, '');
  const registry = [];
  window.JCS_fsRegister = (candidate, catalog) => { registry.push({ candidate, catalog }); return registry.length - 1; };

  const css = `
#fsheet{position:fixed;inset:0;z-index:9999;background:#020806;color:#cfe9da;overflow-y:auto;-webkit-overflow-scrolling:touch;font:400 14px/1.55 Inter,ui-sans-serif,system-ui,sans-serif;padding:calc(12px + env(safe-area-inset-top,0px)) 14px calc(28px + env(safe-area-inset-bottom,0px))}
#fsheet.hidden{display:none}
#fsheet .fs-top{position:sticky;top:-12px;display:flex;align-items:center;gap:10px;padding:10px 0;background:#020806;z-index:2;border-bottom:1px solid #12392a}
#fsheet .fs-top b{flex:1;color:#2df5a0;letter-spacing:.12em;font-size:12px}
#fsheet button.fs-close{flex:none;width:auto;padding:9px 14px;border-radius:10px;border:1px solid #2df5a0;background:transparent;color:#2df5a0;font-weight:700}
#fsheet h2{margin:14px 0 2px;font-size:24px;color:#fff;letter-spacing:.02em}
#fsheet .fs-sub{color:#7fb79c;font-size:12px;margin-bottom:10px}
#fsheet .fs-photos{display:grid;grid-template-columns:1fr 1fr;gap:8px;margin:10px 0}
#fsheet .fs-photos figure{margin:0;background:#06140e;border:1px solid #12392a;border-radius:10px;overflow:hidden}
#fsheet .fs-photos figure:first-child{grid-column:1/-1}
#fsheet .fs-photos img{display:block;width:100%;aspect-ratio:4/3;object-fit:cover;background:#041009}
#fsheet .fs-photos figure:first-child img{aspect-ratio:16/9}
#fsheet .fs-photos figcaption{font-size:10px;color:#6f9a85;padding:4px 6px;line-height:1.3}
#fsheet .fs-sec{margin:16px 0 6px;color:#2df5a0;font-size:11px;letter-spacing:.14em;font-weight:700;border-top:1px solid #12392a;padding-top:12px}
#fsheet table{width:100%;border-collapse:collapse}
#fsheet th{text-align:left;vertical-align:top;color:#8fc4aa;font-weight:600;width:38%;padding:7px 8px 7px 0;border-bottom:1px solid #0d2a1f;font-size:12px}
#fsheet td{padding:7px 0;border-bottom:1px solid #0d2a1f;color:#e9fff3;font-size:13px;word-break:break-word}
#fsheet p{margin:6px 0}
#fsheet a{color:#2df5a0}
#fsheet .fs-tag{display:inline-block;font-size:9px;letter-spacing:.08em;padding:1px 6px;border-radius:6px;border:1px solid #2b6d52;color:#8fd9b5;margin-left:4px;vertical-align:middle}
#fsheet .fs-tag.ai{border-color:#7a6a2b;color:#ffd77a}
#fsheet .fs-note{font-size:11px;color:#7fa893}
#fsheet .fs-loading{padding:18px 0;color:#8fd9b5}
#fsheet .sheet{margin-top:8px}
.fs-open{display:block;width:100%;margin:10px 0 2px;padding:12px;border-radius:12px;border:1px solid #2df5a0;background:#2df5a0;color:#00140b;font-weight:800;letter-spacing:.08em}`;
  const style = document.createElement('style'); style.textContent = css; document.head.appendChild(style);
  const panel = document.createElement('div'); panel.id = 'fsheet'; panel.className = 'hidden';
  panel.setAttribute('role', 'dialog'); panel.setAttribute('aria-modal', 'true');
  document.body.appendChild(panel);
  const close = () => { panel.classList.add('hidden'); panel.innerHTML = ''; };
  window.addEventListener('keydown', e => { if (e.key === 'Escape' && !panel.classList.contains('hidden')) close(); });

  function aiRows(c) {
    const rows = [];
    if (c.generation) rows.push(['Generación', c.generation]);
    if (c.years) rows.push(['Producción de la generación', c.years]);
    if (c.year_estimate) rows.push(['Año probable de este vehículo', c.year_estimate]);
    if (c.body) rows.push(['Carrocería', c.body]);
    (c.engine_options || []).filter(e => e && e.engine).forEach((e, i) => rows.push(['Motor probable ' + (i + 1), e.engine + (e.note ? ' (' + e.note + ')' : '')]));
    (c.trim_options || []).filter(t => t && t.name).forEach((t, i) => rows.push(['Versión posible ' + (i + 1), t.name + (t.how_to_tell ? ' — ' + t.how_to_tell : '')]));
    return rows;
  }
  const table = (rows, tag, cls) => '<table>' + rows.map(([k, v]) => '<tr><th>' + esc(k) + '</th><td>' + esc(v) + ' <span class="fs-tag ' + (cls || '') + '">' + tag + '</span></td></tr>').join('') + '</table>';

  async function open(idx) {
    const item = registry[idx]; if (!item) return;
    const c = item.candidate || {};
    const catalog = item.catalog || null;
    const candidateKey = norm([c.make, c.model].filter(Boolean).join(' '));
    const match = (catalog?.matches || []).find(x => norm(x?.candidate || '') === candidateKey) ||
      (catalog?.matches || []).find(x => x?.model?.id) || (catalog?.matches || [])[0] || null;
    const name = [c.make, c.model].filter(Boolean).join(' ') || 'Vehículo';

    // No se hacen búsquedas externas desde esta pantalla: el escaneo ya consultó Groq si faltaba información.
    panel.innerHTML = '<div class="fs-top"><b>FICHA COMPLETA</b><button class="fs-close" type="button">CERRAR</button></div>' +
      '<h2>' + esc(name) + '</h2><div class="fs-sub">' +
      esc([c.generation, c.year_estimate || c.years, c.body].filter(Boolean).join(' · ')) +
      ' · identificación PROBABLE</div><div class="fs-body"></div>';
    panel.classList.remove('hidden'); panel.scrollTop = 0;
    panel.querySelector('.fs-close').onclick = close;

    let h = '';
    if (match?.model?.description) {
      h += '<div class="fs-sec">HISTORIA Y RESUMEN</div><p>' + esc(match.model.description) + '</p>';
      if (match.model.source_url) {
        h += '<p class="fs-note"><a href="' + esc(match.model.source_url) + '" target="_blank" rel="noopener noreferrer">' +
          esc(match.model.source_name || 'Fuente del fabricante') + '</a></p>';
      }
    }

    const facts = Array.isArray(match?.facts) ? match.facts : [];
    const factTable = (rows, heading) => {
      if (!rows.length) return '';
      return '<div class="fs-sec">' + heading + '</div><table>' + rows.map(x =>
        '<tr><th>' + esc(x.field) +
        (x.market && x.market !== 'Global' ? '<small> · ' + esc(x.market) + '</small>' : '') +
        '</th><td>' + esc([x.value, x.unit].filter(Boolean).join(' ')) +
        ' <span class="fs-tag">' + esc(x.source_name || 'ENCICLOPEDIA') + '</span>' +
        (x.source_url ? ' <a href="' + esc(x.source_url) + '" target="_blank" rel="noopener noreferrer">VER FUENTE</a>' : '') +
        '</td></tr>'
      ).join('') + '</table>';
    };
    h += factTable(facts.filter(x => x.scope === 'model'), 'DATOS GENERALES DEL MODELO');
    h += factTable(facts.filter(x => x.scope === 'generation'), 'DATOS DE LA GENERACIÓN');

    if (catalog && typeof window.JCS_renderSheet === 'function') {
      h += '<div class="fs-sec">ENCICLOPEDIA JARVIS</div>' + window.JCS_renderSheet(catalog, c);
    } else {
      h += '<p class="fs-note">Todavía no hay una ficha de enciclopedia disponible para este candidato.</p>';
    }

    const ai = aiRows(c);
    if (ai.length) h += '<div class="fs-sec">ESTIMACIÓN VISUAL DE LA IA</div>' + table(ai, 'ESTIMADO', 'ai');

    const research = catalog?.research;
    if (research?.note) h += '<p class="fs-note">' + esc(research.note) + '</p>';
    const sources = Array.isArray(research?.sources) ? research.sources : [];
    if (sources.length) {
      h += '<div class="fs-sec">FUENTES DE LA INVESTIGACIÓN</div><ul>' +
        sources.slice(0, 12).map(source =>
          '<li><a href="' + esc(source.url) + '" target="_blank" rel="noopener noreferrer">' +
          esc(source.title || source.url) + '</a></li>'
        ).join('') + '</ul>';
    }

    if (!match?.model?.id) {
      h += '<p class="fs-note">El modelo aún no tiene una ficha verificada completa en BAVARIA 360. JARVIS intenta completarla con fuentes públicas gratuitas de Wikipedia cuando faltan datos. Los campos que siguen sin fuente quedan pendientes; no se rellenan con suposiciones.</p>';
    }
    panel.querySelector('.fs-body').innerHTML = h;
  }
  window.JCS_openFullSheet = open;
  document.addEventListener('click', e => {
    const b = e.target.closest && e.target.closest('.fs-open');
    if (b) { e.preventDefault(); open(Number(b.dataset.fs)); }
  });
})();
