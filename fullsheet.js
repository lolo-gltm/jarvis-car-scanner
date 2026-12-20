// JARVIS Car Scanner · Ficha completa del modelo
// Junta la enciclopedia JARVIS con Wikipedia y Wikimedia Commons (gratis, sin clave).
// A Wikipedia solo se envía el nombre del modelo, nunca tus fotos.
(() => {
  const esc = t => String(t ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const isUrl = u => /^https:\/\//i.test(String(u || ''));
  const norm = v => String(v ?? '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]/g, '');
  const CACHE_DAYS = 14;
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

  async function getJson(url) {
    const r = await fetch(url, { headers: { Accept: 'application/json' }, signal: AbortSignal.timeout ? AbortSignal.timeout(12000) : undefined });
    if (!r.ok) throw new Error('HTTP ' + r.status);
    return r.json();
  }
  const api = (lang, params) => 'https://' + lang + '.wikipedia.org/w/api.php?' + new URLSearchParams({ format: 'json', origin: '*', formatversion: '2', ...params });

  // --- Limpieza de wikitexto de las fichas (infobox) ---
  function splitTop(text, sep) {
    const out = []; let depth = 0, cur = '';
    for (let i = 0; i < text.length; i++) {
      const two = text.slice(i, i + 2);
      if (two === '{{' || two === '[[') { depth++; cur += two; i++; continue; }
      if ((two === '}}' || two === ']]') && depth > 0) { depth--; cur += two; i++; continue; }
      if (text[i] === sep && depth === 0) { out.push(cur); cur = ''; continue; }
      cur += text[i];
    }
    out.push(cur); return out;
  }
  function tpl(inner) {
    const parts = splitTop(inner, '|').map(x => x.trim());
    const name = (parts[0] || '').toLowerCase();
    const args = parts.slice(1).filter(a => !/^[a-z_ ]+=/.test(a));
    if (/^(convert|cvt)$/.test(name)) {
      const num = args[0] || ''; let unit = args[1] || '';
      if (/^(-|to|–|and|or)$/.test(unit)) unit = (args[2] || '') + ' ' + (args[3] || '');
      return (num + ' ' + unit.replace(/^l$/i, 'L').replace(/^PS$/, 'CV')).trim();
    }
    if (/^(ubl|unbulleted list|plainlist|plain list|flatlist|hlist|bulleted list|cslist)$/.test(name)) return args.join(', ');
    if (/^(nowrap|nobr|small|sup|abbr|lang|nbsp)$/.test(name)) return args[0] || '';
    if (/^(start date|end date|start year)/.test(name)) return args.join('-');
    return '';
  }
  function clean(v) {
    let s = String(v || '');
    s = s.replace(/<!--[\s\S]*?-->/g, '').replace(/<ref[^>]*\/>/gi, '').replace(/<ref[\s\S]*?<\/ref>/gi, '');
    for (let n = 0; n < 6 && /\{\{/.test(s); n++) s = s.replace(/\{\{([^{}]*)\}\}/g, (_, inner) => tpl(inner));
    s = s.replace(/\[\[(?:[^\]|]*\|)?([^\]]*)\]\]/g, '$1').replace(/\[https?:\/\/\S+\s([^\]]+)\]/g, '$1');
    s = s.replace(/<br\s*\/?>/gi, ', ').replace(/<[^>]+>/g, '').replace(/'''?/g, '').replace(/&nbsp;/g, ' ');
    s = s.replace(/^\s*[*#]\s*/gm, '').replace(/\n+/g, ', ').replace(/\s+,/g, ',').replace(/(,\s*){2,}/g, ', ').replace(/\s{2,}/g, ' ');
    return s.replace(/^[,\s]+|[,\s]+$/g, '').slice(0, 600);
  }
  function infoboxes(wikitext) {
    const boxes = []; let i = 0;
    const re = /\{\{\s*(Infobox[ _]automobile|Infobox[ _]car|Ficha de automóvil|Ficha de autom[oó]vil)/ig;
    let m;
    while ((m = re.exec(wikitext))) {
      let depth = 0, j = m.index;
      for (; j < wikitext.length; j++) {
        if (wikitext.startsWith('{{', j)) { depth++; j++; } else if (wikitext.startsWith('}}', j)) { depth--; j++; if (depth === 0) break; }
      }
      const body = wikitext.slice(m.index + 2, j - 1);
      const fields = {};
      splitTop(body, '|').slice(1).forEach(part => {
        const k = part.indexOf('='); if (k < 1) return;
        const key = part.slice(0, k).trim().toLowerCase().replace(/\s+/g, '_');
        const val = clean(part.slice(k + 1)); if (val) fields[key] = val;
      });
      boxes.push(fields); re.lastIndex = j; if (++i > 8) break;
    }
    return boxes;
  }
  const ORD = ['', 'first', 'second', 'third', 'fourth', 'fifth', 'sixth', 'seventh', 'eighth', 'ninth', 'tenth'];
  function genNumber(text) {
    const t = String(text || '').toLowerCase();
    const roman = { i: 1, ii: 2, iii: 3, iv: 4, v: 5, vi: 6, vii: 7, viii: 8, ix: 9, x: 10 };
    const words = { primera: 1, segunda: 2, tercera: 3, cuarta: 4, quinta: 5, sexta: 6, septima: 7, séptima: 7, octava: 8, novena: 9, decima: 10, décima: 10 };
    for (const [w, n] of Object.entries(words)) if (t.includes(w)) return n;
    for (let n = 1; n < ORD.length; n++) if (t.includes(ORD[n])) return n;
    const d = t.match(/(?:^|[^0-9])(10|[1-9])\s*(?:\.?\s*[ªa°º]|\s*gen|$)/) || t.match(/\bmk\s*(10|[1-9])\b/);
    if (d) return Number(d[1]);
    const r = t.match(/\b(viii|vii|vi|iv|ix|v|iii|ii|i|x)\b/); return r ? roman[r[1]] : 0;
  }
  function pickBox(boxes, cand) {
    if (!boxes.length) return null;
    const year = parseInt(String(cand.year_estimate || cand.years || '').match(/(19|20)\d{2}/)?.[0] || '', 10);
    const gen = norm(cand.generation), gnum = genNumber(cand.generation);
    let best = boxes[0], bestScore = -1;
    boxes.forEach((b, i) => {
      let score = 0;
      const label = [b.name, b.aka, b.model_code, b.generation].join(' ');
      const prod = String(b.production || b.model_years || b.producción || '');
      if (gen && gen.length > 1 && norm(label).includes(gen)) score += 4;
      if (gnum && ORD[gnum] && label.toLowerCase().includes(ORD[gnum] + ' generation')) score += 4;
      if (year) {
        const ys = (prod.match(/(19|20)\d{2}/g) || []).map(Number);
        const end = /present|actualidad|presente/i.test(prod) ? 9999 : (ys[1] || ys[0]);
        if (ys.length && year >= ys[0] - 1 && year <= end) score += 2 + Math.max(0, 1 - (year - ys[0]) / 30);
      }
      if (boxes.length > 1 && i === 0 && /generation/i.test(boxes.slice(1).map(x => x.name).join(' '))) score -= 1; // ficha general de todas las generaciones
      if (score > bestScore) { bestScore = score; best = b; }
    });
    return best;
  }
  const LAYOUT = [[/front[- ]engine/gi, 'motor delantero'], [/mid[- ]engine/gi, 'motor central'], [/rear[- ]engine/gi, 'motor trasero'],
    [/rear[- ]wheel[- ]drive/gi, 'tracción trasera'], [/front[- ]wheel[- ]drive/gi, 'tracción delantera'], [/all[- ]wheel[- ]drive/gi, 'tracción integral (AWD)'],
    [/four[- ]wheel[- ]drive/gi, 'tracción 4x4'], [/\bor\b/g, 'o'], [/\band\b/g, 'y'], [/present/gi, 'actualidad'], [/manual/gi, 'manual'], [/automatic/gi, 'automática'], [/-speed/gi, ' velocidades']];
  const es = v => LAYOUT.reduce((s, [a, b]) => s.replace(a, b), String(v || ''));
  const FIELDS = [
    ['Producción', ['production', 'producción', 'fabricación']], ['Años de modelo', ['model_years']], ['Fabricante', ['manufacturer', 'fabricante']],
    ['Ensamblado en', ['assembly', 'planta', 'ensamblaje']], ['Diseñador', ['designer', 'diseñador']], ['Segmento / clase', ['class', 'segmento', 'clase']],
    ['Carrocería', ['body_style', 'carrocería', 'tipo']], ['Disposición y tracción', ['layout', 'configuración', 'tracción']], ['Plataforma', ['platform', 'plataforma']],
    ['Motor', ['engine', 'motor', 'motores']], ['Motor eléctrico', ['motor_(electric)', 'electric_motor']], ['Potencia', ['power', 'power_output', 'potencia']], ['Torque', ['torque', 'par_motor']],
    ['Transmisión', ['transmission', 'transmisión', 'caja_de_cambios']], ['Batería', ['battery', 'batería']], ['Autonomía', ['range', 'electric_range', 'autonomía']],
    ['Distancia entre ejes', ['wheelbase', 'batalla', 'distancia_entre_ejes']], ['Largo', ['length', 'longitud', 'largo']], ['Ancho', ['width', 'anchura', 'ancho']],
    ['Alto', ['height', 'altura', 'alto']], ['Peso', ['weight', 'kerb_weight', 'curb_weight', 'peso']], ['Relacionados', ['related', 'relacionados']],
    ['Antecesor', ['predecessor', 'predecesor']], ['Sucesor', ['successor', 'sucesor']]
  ];

  async function findArticles(lang, cand) {
    const make = norm(cand.make), model = norm(cand.model), found = [];
    const queries = [[cand.make, cand.model, cand.generation].filter(Boolean).join(' '), [cand.make, cand.model].filter(Boolean).join(' ')];
    for (const q of [...new Set(queries)]) {
      if (!q) continue;
      const d = await getJson(api(lang, { action: 'query', list: 'search', srsearch: q, srlimit: '6', srnamespace: '0' }));
      (d.query?.search || []).forEach(h => {
        const t = norm(h.title);
        if (((model && t.includes(model)) || (make && t.includes(make))) && !/^(list|lista)/i.test(h.title) && !found.includes(h.title)) found.push(h.title);
      });
      if (found.length >= 3) break;
    }
    return found.slice(0, 4);
  }

  async function wiki(cand) {
    const key = 'jcs-fs5:' + norm([cand.make, cand.model, cand.generation, cand.year_estimate].join('|'));
    try { const c = JSON.parse(localStorage.getItem(key) || 'null'); if (c && Date.now() - c.t < CACHE_DAYS * 864e5) return c.v; } catch (_) {}
    const out = { photos: [], rows: [], summary: '', sources: [] };
    let esTitle = null;
    const enTitles = await findArticles('en', cand).catch(() => []);
    // Se recorren los artículos encontrados hasta hallar uno con ficha técnica (evita páginas de desambiguación).
    for (const enTitle of enTitles.slice(0, 3)) {
      const d = await getJson(api('en', { action: 'query', titles: enTitle, prop: 'revisions|langlinks|pageimages', rvprop: 'content', rvslots: 'main', lllang: 'es', piprop: 'original', redirects: '1' })).catch(() => null);
      const page = d?.query?.pages?.[0];
      const text = page?.revisions?.[0]?.slots?.main?.content || '';
      const box = pickBox(infoboxes(text), cand);
      if (!box) continue;
      FIELDS.forEach(([label, keys]) => { const k = keys.find(x => box[x]); if (k) out.rows.push([label, es(box[k])]); });
      esTitle = page?.langlinks?.[0]?.title || null;
      out.sources.push({ label: 'Wikipedia (inglés): ' + page.title, url: 'https://en.wikipedia.org/wiki/' + encodeURIComponent(page.title.replace(/ /g, '_')) });
      if (page?.original?.source) { const file = decodeURIComponent(page.original.source.split('/').pop().split('?')[0]); out.photos.push({ url: page.original.source, file, page: 'https://commons.wikimedia.org/wiki/File:' + encodeURIComponent(file) }); }
      out.article = page.title;
      break;
    }
    if (!esTitle) esTitle = (await findArticles('es', cand).catch(() => []))[0] || null;
    if (esTitle) {
      const d = await getJson(api('es', { action: 'query', titles: esTitle, prop: 'extracts', exintro: '1', explaintext: '1', exchars: '1400', redirects: '1' })).catch(() => null);
      const page = d?.query?.pages?.[0];
      if (page?.extract) {
        out.summary = page.extract;
        out.sources.push({ label: 'Wikipedia (español): ' + page.title, url: 'https://es.wikipedia.org/wiki/' + encodeURIComponent(page.title.replace(/ /g, '_')) });
      }
    }
    // Fotos del modelo en Wikimedia Commons, con autor y licencia.
    const year = String(cand.year_estimate || '').match(/(19|20)\d{2}/)?.[0] || '';
    const q = [cand.make, cand.model, cand.generation || year].filter(Boolean).join(' ');
    for (const query of [...new Set([out.article, q, [cand.make, cand.model].join(' ')].filter(Boolean))]) {
      if (out.photos.length >= 4) break;
      const d = await getJson('https://commons.wikimedia.org/w/api.php?' + new URLSearchParams({ action: 'query', format: 'json', formatversion: '2', origin: '*', generator: 'search', gsrsearch: query + ' filetype:bitmap', gsrnamespace: '6', gsrlimit: '14', prop: 'imageinfo', iiprop: 'url|extmetadata', iiurlwidth: '900' })).catch(() => null);
      const pages = (d?.query?.pages || []).sort((a, b) => (a.index || 0) - (b.index || 0));
      for (const p of pages) {
        if (out.photos.length >= 4) break;
        const t = p.title || '';
        if (/logo|emblem|badge|interior|dashboard|engine|motor|cockpit|wheel|rim|seat|key|\.svg/i.test(t)) continue;
        const nt = norm(t); if (![cand.model, cand.generation, String(out.article || '').replace(/\(.*\)/, '').split(' ').slice(1).join(' ')].map(norm).filter(x => x.length > 1).some(x => nt.includes(x.slice(0, 8)))) continue;
        const info = p.imageinfo?.[0]; if (!info?.thumburl) continue;
        const meta = info.extmetadata || {};
        const file = t.replace(/^File:/, '');
        if (out.photos.some(x => norm(x.file) === norm(file))) { const ex = out.photos.find(x => norm(x.file) === norm(file)); Object.assign(ex, { url: info.thumburl, page: info.descriptionurl, license: meta.LicenseShortName?.value, author: clean(meta.Artist?.value) }); continue; }
        out.photos.push({ url: info.thumburl, page: info.descriptionurl, file, license: meta.LicenseShortName?.value || '', author: clean(meta.Artist?.value || '').slice(0, 80) });
      }
    }
    out.photos = out.photos.filter(p => isUrl(p.url)).slice(0, 4);
    try { localStorage.setItem(key, JSON.stringify({ t: Date.now(), v: out })); } catch (_) {}
    return out;
  }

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
    const name = [c.make, c.model].filter(Boolean).join(' ') || 'Vehículo';
    panel.innerHTML = '<div class="fs-top"><b>FICHA COMPLETA</b><button class="fs-close" type="button">CERRAR</button></div>' +
      '<h2>' + esc(name) + '</h2><div class="fs-sub">' + esc([c.generation, c.year_estimate || c.years, c.body].filter(Boolean).join(' · ')) + ' · identificación PROBABLE</div>' +
      '<div class="fs-loading">Buscando fotos e información del modelo en Wikipedia…</div><div class="fs-body"></div>';
    panel.classList.remove('hidden'); panel.scrollTop = 0;
    panel.querySelector('.fs-close').onclick = close;
    let h = '';
    let w = null;
    try { w = await wiki(c); } catch (e) { h += '<p class="fs-note">No pude consultar Wikipedia ahora (' + esc(e.message) + '). Revisá tu conexión.</p>'; }
    if (panel.classList.contains('hidden')) return;
    if (w?.photos?.length) {
      h += '<div class="fs-photos">' + w.photos.map(p => '<figure><a href="' + esc(p.page || p.url) + '" target="_blank" rel="noopener noreferrer"><img src="' + esc(p.url) + '" alt="' + esc(name) + '" loading="lazy" referrerpolicy="no-referrer"></a><figcaption>' +
        esc([p.author, p.license].filter(Boolean).join(' · ') || 'Wikimedia Commons') + '</figcaption></figure>').join('') + '</div>' +
        '<p class="fs-note">Fotos de referencia del modelo (Wikimedia Commons). Pueden ser de otro año o versión del mismo modelo.</p>';
    } else if (w) h += '<p class="fs-note">No encontré fotos libres de este modelo en Wikimedia Commons.</p>';
    if (w?.summary) h += '<div class="fs-sec">HISTORIA Y RESUMEN</div><p>' + esc(w.summary) + '</p>';
    if (w?.rows?.length) h += '<div class="fs-sec">FICHA TÉCNICA · WIKIPEDIA</div>' + table(w.rows, 'WIKIPEDIA') +
      '<p class="fs-note">Datos de Wikipedia para la generación más cercana al año estimado. Motores y potencias varían por mercado y versión; la versión exacta se confirma con VIN o insignias.</p>';
    else if (w) h += '<div class="fs-sec">FICHA TÉCNICA · WIKIPEDIA</div><p class="fs-note">Wikipedia no tiene una ficha técnica estructurada para este modelo.</p>';
    const ai = aiRows(c);
    if (ai.length) h += '<div class="fs-sec">ESTIMACIÓN VISUAL DE LA IA</div>' + table(ai, 'ESTIMADO', 'ai');
    if (item.catalog && typeof window.JCS_renderSheet === 'function') h += '<div class="fs-sec">ENCICLOPEDIA JARVIS</div>' + window.JCS_renderSheet(item.catalog, c);
    if (w?.sources?.length) h += '<div class="fs-sec">FUENTES</div><p>' + w.sources.map(s => '<a href="' + esc(s.url) + '" target="_blank" rel="noopener noreferrer">' + esc(s.label) + '</a>').join('<br>') + '</p><p class="fs-note">Texto de Wikipedia bajo licencia CC BY-SA 4.0. A Wikipedia solo se envía el nombre del modelo, nunca tus fotos.</p>';
    panel.querySelector('.fs-loading')?.remove();
    panel.querySelector('.fs-body').innerHTML = h;
  }
  window.JCS_openFullSheet = open;
  document.addEventListener('click', e => {
    const b = e.target.closest && e.target.closest('.fs-open');
    if (b) { e.preventDefault(); open(Number(b.dataset.fs)); }
  });
})();
