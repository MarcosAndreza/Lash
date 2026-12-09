// Utilitários de interface compartilhados (site e página de remarcação)
(function () {
  const $ = (s, el = document) => el.querySelector(s);
  const $$ = (s, el = document) => [...el.querySelectorAll(s)];
  const pad = n => String(n).padStart(2, '0');
  const ymd = d => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
  const parse = s => { const [y, m, d] = s.split('-').map(Number); return new Date(y, m - 1, d); };
  const esc = v => String(v ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const MESES = ['janeiro', 'fevereiro', 'março', 'abril', 'maio', 'junho', 'julho', 'agosto', 'setembro', 'outubro', 'novembro', 'dezembro'];
  const DIAS = ['domingo', 'segunda', 'terça', 'quarta', 'quinta', 'sexta', 'sábado'];
  const brl = v => 'R$ ' + Number(v).toFixed(2).replace('.', ',').replace(',00', '');
  const dataLonga = s => { const d = parse(s); return `${DIAS[d.getDay()]}, ${d.getDate()} de ${MESES[d.getMonth()]}`; };
  const dataCurta = s => { const d = parse(s); return `${pad(d.getDate())}/${pad(d.getMonth() + 1)}`; };

  // rosetas de onça desenhadas por código (padrão próprio)
  // foil = true: rosetas em dourado (contorno currentColor), como a onça do cartão em foil
  function spots(el, seed = 1, count = 14, foil = true) {
    const stroke = foil ? 'currentColor' : '#1A0E09';
    const core = foil ? '.14' : '.35';
    let s = seed;
    const r = () => (s = (s * 9301 + 49297) % 233280) / 233280;
    let g = '';
    for (let i = 0; i < count; i++) {
      const cx = 20 + r() * 260, cy = 20 + r() * 260, rx = 10 + r() * 13, ry = rx * (0.7 + r() * 0.3), a = r() * 180;
      g += `<g transform="translate(${cx.toFixed(0)} ${cy.toFixed(0)}) rotate(${a.toFixed(0)})">`;
      g += `<ellipse rx="${(rx * 0.55).toFixed(1)}" ry="${(ry * 0.5).toFixed(1)}" fill="currentColor" opacity="${core}"/>`;
      let ang = r() * 6;
      const parts = 3 + Math.floor(r() * 2);
      for (let k = 0; k < parts; k++) {
        const span = (2 * Math.PI / parts) * (0.55 + r() * 0.25);
        const x1 = Math.cos(ang) * rx, y1 = Math.sin(ang) * ry, x2 = Math.cos(ang + span) * rx, y2 = Math.sin(ang + span) * ry;
        g += `<path d="M${x1.toFixed(1)} ${y1.toFixed(1)}A${rx.toFixed(1)} ${ry.toFixed(1)} 0 0 1 ${x2.toFixed(1)} ${y2.toFixed(1)}" stroke="${stroke}" stroke-width="${(foil ? 2 + r() * 2.4 : 3 + r() * 3).toFixed(1)}"/>`;
        ang += 2 * Math.PI / parts;
      }
      g += '</g>';
    }
    el.innerHTML = `<svg viewBox="0 0 300 300" aria-hidden="true">${g}</svg>`;
  }

  // Logo do Studio Glam Lashes (redesenhada em vetor a partir da logo da dona, sem o nome embaixo).
  // full: monograma GL com "STUDIO GLAM LASHES" atravessando; mono: só o monograma.
  let logoN = 0;
  function logo(variant = 'full') {
    const id = 'glm' + (++logoN);
    const txt = variant === 'full';
    return `<svg class="logo-svg ${variant}" viewBox="0 0 420 250" role="img" aria-label="Studio Glam Lashes">
      <defs><mask id="${id}"><rect width="420" height="250" fill="#fff"/>${txt ? '<rect x="0" y="118" width="420" height="30" fill="#000"/>' : ''}</mask></defs>
      <g mask="url(#${id})" fill="currentColor" font-family="'Bodoni Moda','Didot','Bodoni 72',Georgia,serif" font-size="232">
        <text x="78" y="214">G</text><text x="203" y="214">L</text>
      </g>
      ${txt ? `<text x="210" y="142" text-anchor="middle" fill="currentColor" font-family="Jost,'Avenir Next',sans-serif" font-size="22" letter-spacing="7.2">STUDIO GLAM LASHES</text>` : ''}
    </svg>`;
  }

  // QR ilustrativo (modo demonstração). No modo real, usar a imagem qr_base64 do Mercado Pago.
  function fakeQR(text) {
    const N = 29; let h = 0;
    for (const c of text) h = (h * 33 + c.charCodeAt(0)) >>> 0;
    const r = () => (h = (h * 1103515245 + 12345) >>> 0) / 4294967296;
    let cells = '';
    const finder = (x, y) => `<rect x="${x}" y="${y}" width="7" height="7" fill="#000"/><rect x="${x + 1}" y="${y + 1}" width="5" height="5" fill="#fff"/><rect x="${x + 2}" y="${y + 2}" width="3" height="3" fill="#000"/>`;
    const inF = (x, y) => (x < 8 && y < 8) || (x > N - 9 && y < 8) || (x < 8 && y > N - 9);
    for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) if (!inF(x, y) && r() > 0.52) cells += `<rect x="${x}" y="${y}" width="1" height="1"/>`;
    return `<svg viewBox="-1 -1 ${N + 2} ${N + 2}" shape-rendering="crispEdges" role="img" aria-label="QR Code Pix"><rect x="-1" y="-1" width="${N + 2}" height="${N + 2}" fill="#fff"/><g fill="#000">${cells}</g>${finder(0, 0)}${finder(N - 7, 0)}${finder(0, N - 7)}</svg>`;
  }

  // calendário mensal com dias livres
  function Calendar(el, { load, onPick, minDate, maxDate, selected }) {
    let view = new Date(minDate.getFullYear(), minDate.getMonth(), 1);
    let free = new Set(), sel = selected || null;
    async function render() {
      const mes = `${view.getFullYear()}-${pad(view.getMonth() + 1)}`;
      el.innerHTML = `<div class="cal-loading">Buscando horários livres…</div>`;
      try { free = new Set((await load(mes)).dias); }
      catch (e) { el.innerHTML = `<div class="cal-loading">${esc(e.message)}</div>`; return; }
      const first = new Date(view.getFullYear(), view.getMonth(), 1);
      const days = new Date(view.getFullYear(), view.getMonth() + 1, 0).getDate();
      const prevOk = view > new Date(minDate.getFullYear(), minDate.getMonth(), 1);
      const nextOk = new Date(view.getFullYear(), view.getMonth() + 1, 1) <= maxDate;
      let h = `<div class="cal-head"><button type="button" data-m="-1" ${prevOk ? '' : 'disabled'} aria-label="Mês anterior">‹</button><b>${MESES[view.getMonth()]} ${view.getFullYear()}</b><button type="button" data-m="1" ${nextOk ? '' : 'disabled'} aria-label="Próximo mês">›</button></div><div class="cal">`;
      h += ['D', 'S', 'T', 'Q', 'Q', 'S', 'S'].map(d => `<span class="dow">${d}</span>`).join('');
      for (let i = 0; i < first.getDay(); i++) h += '<span></span>';
      for (let d = 1; d <= days; d++) {
        const s = `${view.getFullYear()}-${pad(view.getMonth() + 1)}-${pad(d)}`;
        const ok = free.has(s);
        h += `<button type="button" data-d="${s}" class="${ok ? 'free' : ''} ${s === sel ? 'sel' : ''}" ${ok ? '' : 'disabled'} aria-label="${dataLonga(s)}${ok ? ', com horários livres' : ', sem horários'}">${d}</button>`;
      }
      h += '</div>';
      if (!free.size) h += `<p class="small" style="margin-top:12px">Nenhum horário livre neste mês. Veja o próximo.</p>`;
      el.innerHTML = h;
    }
    el.addEventListener('click', e => {
      const b = e.target.closest('button'); if (!b || b.disabled) return;
      if (b.dataset.m) { view = new Date(view.getFullYear(), view.getMonth() + Number(b.dataset.m), 1); render(); }
      if (b.dataset.d) { sel = b.dataset.d; $$('.cal button', el).forEach(x => x.classList.toggle('sel', x === b)); onPick(sel); }
    });
    render();
    return { render };
  }

  function renderSlots(el, list, selected, onPick) {
    if (!list.length) { el.innerHTML = '<p class="small">Nenhum horário neste dia.</p>'; return; }
    el.innerHTML = list.map(s => `<button type="button" class="slot ${s.hora === selected ? 'sel' : ''}" data-h="${esc(s.hora)}" ${s.livre ? '' : 'disabled'}>${esc(s.hora)}<small>${s.livre ? 'até ' + fim(s.hora) : 'ocupado'}</small></button>`).join('');
    el.onclick = e => { const b = e.target.closest('.slot'); if (!b || b.disabled) return; $$('.slot', el).forEach(x => x.classList.toggle('sel', x === b)); onPick(b.dataset.h); };
  }
  const fim = h => { const [a, b] = h.split(':').map(Number); return `${pad(a + 2)}:${pad(b)}`; };

  let tt;
  function toast(msg) {
    let t = $('#toast');
    if (!t) { t = document.createElement('div'); t.id = 'toast'; t.className = 'toast'; t.setAttribute('role', 'status'); document.body.append(t); }
    t.textContent = msg; t.hidden = false; clearTimeout(tt); tt = setTimeout(() => t.hidden = true, 2600);
  }

  // diálogo de confirmação próprio (alert/confirm não funcionam em todos os lugares)
  function ask({ title, text, ok, cancel = 'Voltar', danger }) {
    return new Promise(res => {
      const w = document.createElement('div');
      w.className = 'sheet';
      w.innerHTML = `<div class="sheet-box" role="dialog" aria-modal="true" aria-labelledby="sh-t"><h3 id="sh-t">${esc(title)}</h3><p class="small" style="margin-top:10px">${esc(text)}</p><div class="actions"><button class="btn btn-main" data-v="1">${esc(ok)}</button><button class="btn btn-line" data-v="0">${esc(cancel)}</button></div></div>`;
      document.body.append(w);
      w.querySelector('[data-v="1"]').focus();
      w.addEventListener('click', e => {
        const b = e.target.closest('[data-v]');
        if (b || e.target === w) { w.remove(); res(b ? b.dataset.v === '1' : false); }
      });
    });
  }

  function maskPhone(input) {
    input.addEventListener('input', () => {
      const d = input.value.replace(/\D/g, '').slice(0, 11);
      let v = d;
      if (d.length > 2) v = `(${d.slice(0, 2)}) ${d.slice(2)}`;
      if (d.length > 7) v = `(${d.slice(0, 2)}) ${d.slice(2, d.length - 4)}-${d.slice(-4)}`;
      input.value = v;
    });
  }

  function gcalLink({ titulo, data, hora, local, detalhes }) {
    const [y, m, d] = data.split('-'); const [hh, mm] = hora.split(':');
    const ini = `${y}${m}${d}T${hh}${mm}00`;
    const f = fim(hora).replace(':', '');
    const p = new URLSearchParams({ action: 'TEMPLATE', text: titulo, dates: `${ini}/${y}${m}${d}T${f}00`, ctz: 'America/Sao_Paulo', location: local, details: detalhes });
    return 'https://calendar.google.com/calendar/render?' + p.toString();
  }
  const mapsLink = (lat, lng) => `https://www.google.com/maps/dir/?api=1&destination=${lat},${lng}`;
  const waLink = (num, txt = '') => `https://wa.me/${num}${txt ? '?text=' + encodeURIComponent(txt) : ''}`;

  // preenche todo elemento com data-logo="full|mono"
  function mountLogos(root = document) { $$('[data-logo]', root).forEach(el => { el.innerHTML = logo(el.dataset.logo || 'full'); }); }

  window.UI = { $, $$, pad, ymd, parse, esc, brl, dataLonga, dataCurta, spots, fakeQR, logo, mountLogos, Calendar, renderSlots, fim, toast, ask, maskPhone, gcalLink, mapsLink, waLink, MESES, DIAS };
})();
