// Site da cliente: vitrine de modelos + fluxo de agendamento com sinal via Pix
{
  const { $, $$, esc, brl, dataLonga, ymd, Calendar, renderSlots, fim, toast, maskPhone, gcalLink, mapsLink, waLink, fakeQR, spots, MESES } = window.UI;
  const C = window.GLAM_CONFIG;
  const API = window.GlamAPI;

  const S = { servicos: [], servico: null, data: null, hora: null, cupom: null, fidelidade: null, reserva: null, step: 1 };
  const NOMES = ['serviço', 'dia', 'horário', 'seus dados', 'pagamento'];
  let poll = null, tick = null, cal = null;

  // ---------- vitrine ----------
  if (API.isMock) $('#demoBar').hidden = false;
  spots($('#spotsA'), 3, 16); spots($('#spotsB'), 11, 12); spots($('#spotsC'), 7, 14);
  UI.mountLogos();

  const precoTxt = s => s.tipo === 'manutencao' ? `R$ ${s.preco_min} a ${s.preco_max}` : brl(s.preco);

  function renderModelos() {
    const list = S.servicos.filter(s => s.tipo === 'aplicacao');
    // foto do modelo (foto_url vem da aba Servicos). Sem foto, mostra o desenho do mapeamento.
    // fotos que já vêm com o site; a coluna foto_url da aba Servicos tem prioridade
    const FOTOS = { 'volume-brasileiro': '50% 58%', boneca: '50% 42%', gatinho: '58% 55%', personalizado: '55% 52%' };
    const foto = s => s.foto_url || (FOTOS[s.id] ? `assets/img/modelos/${s.id}.jpg` : '');
    const midia = s => foto(s)
      ? `<figure class="foto"><img src="${esc(foto(s))}" alt="Cílios no modelo ${esc(s.nome)}" loading="lazy" style="object-position:${esc(s.foto_pos || FOTOS[s.id] || '50% 50%')}"></figure>`
      : `<div class="map">${lashMapSVG(s.id, { label: 'Mapeamento do modelo ' + s.nome })}</div>`;
    $('#rail').innerHTML = list.map((s, i) => {
      const custom = s.id === 'personalizado';
      return `
      <article class="modelo ${custom ? 'custom' : ''}">
        ${midia(s)}
        <span class="num">Nº ${String(i + 1).padStart(2, '0')}${custom ? ' · a Ester escolhe' : ''}</span>
        <h3>${esc(s.nome)}${custom ? ' <span class="it">pra você</span>' : ''}</h3>
        ${custom ? '<p class="tagline" style="flex:0">Um olhar desenhado só pra você.</p>' : ''}
        <p>${esc(s.descricao)}</p>
        <div class="foot"><span class="price">${precoTxt(s)}</span><a class="btn btn-main" href="#agendar" data-pick="${esc(s.id)}">Agendar</a></div>
      </article>`;
    }).join('');
  }

  // entrada suave das seções (sem IntersectionObserver, tudo aparece direto)
  if ('IntersectionObserver' in window) {
    const io = new IntersectionObserver(es => es.forEach(e => { if (e.isIntersecting) { e.target.classList.add('in'); io.unobserve(e.target); } }), { rootMargin: '0px 0px -8% 0px' });
    $$('.reveal').forEach(el => io.observe(el));
  } else $$('.reveal').forEach(el => el.classList.add('in'));
  const rail = $('#rail');
  $('#railPrev').onclick = () => rail.scrollBy({ left: -rail.clientWidth * 0.85, behavior: 'smooth' });
  $('#railNext').onclick = () => rail.scrollBy({ left: rail.clientWidth * 0.85, behavior: 'smooth' });
  rail.addEventListener('keydown', e => { if (e.key === 'ArrowRight') $('#railNext').click(); if (e.key === 'ArrowLeft') $('#railPrev').click(); });

  document.addEventListener('click', e => {
    const a = e.target.closest('[data-pick]');
    if (!a) return;
    resetFlow();
    pickServico(a.dataset.pick);
    const r = $(`#opts input[value="${CSS.escape(a.dataset.pick)}"]`); if (r) r.checked = true;
  });

  // ---------- passos ----------
  function go(n, quiet) {
    S.step = n;
    $$('.step').forEach(el => el.hidden = Number(el.dataset.step) !== n);
    $$('.bar i').forEach((b, i) => b.classList.toggle('on', i < n));
    $('#stepLabel').textContent = `Passo ${n} de 5: ${NOMES[n - 1]}`;
    $('#back').hidden = n === 1 || (n === 5 && S.reserva);
    if (n === 2 && !cal) startCalendar();
    if (n === 3) loadSlots();
    if (n === 5) renderResumo();
    if (quiet) return;
    const top = $('#booking').getBoundingClientRect().top;
    if (top < 0 || top > innerHeight * 0.5) $('#booking').scrollIntoView({ behavior: 'smooth', block: 'start' });
  }
  $('#back').onclick = () => go(S.step - 1);

  // passo 1
  function renderOpts() {
    $('#opts').innerHTML = S.servicos.map(s => `
      <label class="opt"><input type="radio" name="serv" value="${esc(s.id)}">
        <span><b>${esc(s.nome)}</b>${s.id === 'personalizado' ? '<span class="small">A Ester escolhe o modelo ideal pra você</span>' : ''}${s.tipo === 'manutencao' ? '<span class="small">Só para quem já é cliente</span>' : ''}</span>
        <span class="val">${precoTxt(s)}</span></label>`).join('');
  }
  $('#opts').addEventListener('change', e => pickServico(e.target.value, true));
  function pickServico(id, stay) {
    S.servico = S.servicos.find(s => s.id === id) || null;
    const manut = S.servico && S.servico.tipo === 'manutencao';
    $('#manutBox').hidden = !manut;
    if (S.cupom && manut) { S.cupom = null; $('#cupomMsg').textContent = ''; }
    check1();
    if (!stay) { if (manut) go(1); else go(2); }
  }
  function check1() {
    const manut = S.servico && S.servico.tipo === 'manutencao';
    $('#go1').disabled = !S.servico || (manut && !($('#jaCliente').checked && $('#ciente').checked));
  }
  $('#jaCliente').onchange = check1; $('#ciente').onchange = check1;
  $('#go1').onclick = () => go(2);

  // passo 2
  function startCalendar() {
    const min = new Date(); min.setHours(0, 0, 0, 0); min.setDate(min.getDate() + 1);
    const max = new Date(min); max.setDate(max.getDate() + 59);
    cal = Calendar($('#cal'), {
      minDate: min, maxDate: max, selected: S.data,
      load: mes => API.dias(mes),
      onPick: d => { S.data = d; S.hora = null; go(3); }
    });
  }

  // passo 3
  async function loadSlots() {
    $('#diaEscolhido').textContent = dataLonga(S.data).replace(/^./, c => c.toUpperCase());
    $('#slots').innerHTML = '<p class="small">Carregando…</p>';
    try {
      const { horarios } = await API.horarios(S.data);
      renderSlots($('#slots'), horarios, S.hora, h => { S.hora = h; setTimeout(() => go(4), 180); });
    } catch (e) { $('#slots').innerHTML = `<p class="small">${esc(e.message)}</p>`; }
  }

  // passo 4
  $('#aniDia').innerHTML = '<option value="">Dia</option>' + Array.from({ length: 31 }, (_, i) => `<option>${String(i + 1).padStart(2, '0')}</option>`).join('');
  $('#aniMes').innerHTML = '<option value="">Mês</option>' + MESES.map((m, i) => `<option value="${String(i + 1).padStart(2, '0')}">${m}</option>`).join('');
  maskPhone($('#whats'));

  // cartão fidelidade: consulta quando o WhatsApp estiver completo
  let fidNum = '';
  async function checarFidelidade() {
    const d = $('#whats').value.replace(/\D/g, '');
    if (d.length < 10 || d === fidNum) return;
    fidNum = d;
    try { S.fidelidade = await API.fidelidade('55' + d); } catch (e) { S.fidelidade = null; }
    renderFidelidade($('#fidBox'), S.fidelidade);
  }
  $('#whats').addEventListener('input', () => { if ($('#whats').value.replace(/\D/g, '').length >= 10) checarFidelidade(); });
  $('#whats').addEventListener('blur', checarFidelidade);

  $('#aplicar').onclick = async () => {
    const cod = $('#cupom').value.trim().toUpperCase();
    if (!cod) return;
    $('#cupomMsg').textContent = 'Verificando…';
    try {
      const r = await API.cupom(cod, S.servico.id);
      S.cupom = r.valido ? { codigo: cod, percentual: r.percentual } : null;
      $('#cupomMsg').textContent = r.mensagem;
      $('#cupomMsg').style.color = r.valido ? 'var(--ok)' : 'var(--err)';
    } catch (e) { $('#cupomMsg').textContent = e.message; }
  };

  $('#form').addEventListener('submit', e => {
    e.preventDefault();
    const err = (id, msg) => { $('#e-' + id).textContent = msg; return !msg; };
    const nome = $('#nome').value.trim(), whats = $('#whats').value.replace(/\D/g, ''), email = $('#email').value.trim();
    let ok = true;
    ok = err('nome', nome.split(/\s+/).length < 2 ? 'Escreva nome e sobrenome.' : '') && ok;
    ok = err('whats', whats.length < 10 || whats.length > 11 ? 'Confira o número com DDD, ex.: (27) 99999-9999.' : '') && ok;
    ok = err('email', /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) ? '' : 'Confira o e-mail.') && ok;
    ok = err('ani', $('#aniDia').value && $('#aniMes').value ? '' : 'Escolha o dia e o mês.') && ok;
    ok = err('aceite', $('#aceite').checked && $('#msgs').checked ? '' : 'Para agendar, marque as duas opções acima.') && ok;
    if (!ok) { const f = $$('.err').find(x => x.textContent); if (f) f.previousElementSibling?.focus?.(); return; }
    S.cliente = { nome, whatsapp: '55' + whats, email, aniversario: `${$('#aniDia').value}/${$('#aniMes').value}`,
      primeira_vez: $('#primeira').value, alergias: $('#alergias').value.trim() };
    go(5);
  });

  // passo 5
  function valores() {
    const v = API.calcular(S.servico, { cupom: S.cupom, fidelidade: S.fidelidade });
    return { total: v.total_texto, rest: v.restante_texto, desc: v.desconto, tipo: v.desconto_tipo, pct: v.pct };
  }
  const row = (k, v, cls = '') => `<div class="${cls}"><dt>${k}</dt><dd>${v}</dd></div>`;
  function resumoHTML() {
    const v = valores();
    const rotulo = v.tipo === 'fidelidade' ? `Cartão fidelidade (${v.pct}%)` : `Desconto de aniversário (${v.pct}%)`;
    return row('Serviço', esc(S.servico.nome)) +
      row('Dia', esc(dataLonga(S.data))) +
      row('Horário', `${S.hora} às ${fim(S.hora)}`) +
      (v.desc ? row(rotulo, '− ' + brl(v.desc)) : (v.tipo === 'fidelidade' ? row(rotulo, `${v.pct}% no valor final`) : '')) +
      row('Total', v.total, 'total') +
      row('Sinal agora', brl(C.SINAL), 'pay') +
      row('No salão', v.rest);
  }
  function renderResumo() { if (!S.reserva) $('#resumo').innerHTML = resumoHTML(); }

  $('#pagar').onclick = async () => {
    const b = $('#pagar'); b.disabled = true; b.textContent = 'Gerando Pix…'; $('#erroReserva').textContent = '';
    try {
      S.reserva = await API.reservar({
        servico_id: S.servico.id, data: S.data, hora: S.hora, ...S.cliente,
        cupom: S.cupom ? S.cupom.codigo : '', ja_cliente: $('#jaCliente').checked, ciente_manutencao: $('#ciente').checked,
        aceite_politica: true, aceite_mensagens: true
      });
      showPix();
    } catch (e) {
      $('#erroReserva').textContent = e.message;
      b.disabled = false; b.textContent = `Gerar Pix de ${brl(C.SINAL)}`;
      if (/horário/i.test(e.message)) { S.hora = null; setTimeout(() => go(3), 1600); }
    }
  };

  function showPix() {
    const p = S.reserva.pix;
    $('#revisao').hidden = true; $('#pixBox').hidden = false; $('#back').hidden = true;
    $('#qr').innerHTML = p.qr_base64 ? `<img alt="QR Code Pix" src="data:image/png;base64,${p.qr_base64}">` : fakeQR(p.qr_code);
    $('#pixCode').textContent = p.qr_code;
    $('#demoTool').hidden = !API.isMock;
    const end = Date.parse(p.expira_em);
    const upd = () => {
      const s = Math.max(0, Math.round((end - Date.now()) / 1000));
      $('#timer').textContent = `${String(Math.floor(s / 60)).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}`;
      if (!s) checkStatus();
    };
    upd(); tick = setInterval(upd, 1000);
    poll = setInterval(checkStatus, 5000);
  }
  async function checkStatus() {
    try {
      const { status } = await API.status(S.reserva.id);
      if (status === 'CONFIRMADO') confirmed();
      if (status === 'EXPIRADO' || status === 'CANCELADO') expired();
    } catch (e) { /* tenta de novo no próximo ciclo */ }
  }
  $('#copiar').onclick = async () => {
    try { await navigator.clipboard.writeText($('#pixCode').textContent); toast('Código Pix copiado'); }
    catch (e) { const r = document.createRange(); r.selectNodeContents($('#pixCode')); getSelection().removeAllRanges(); getSelection().addRange(r); toast('Selecionei o código: copie com o menu do celular'); }
  };
  $('#simular').onclick = async () => { $('#simular').disabled = true; await API.simularPagamento(S.reserva.id); checkStatus(); };

  function stopTimers() { clearInterval(poll); clearInterval(tick); }
  function confirmed() {
    stopTimers();
    $('#flow').hidden = true; $('#done').hidden = false;
    $('#resumoFinal').innerHTML = resumoHTML().replace(/<div class="pay">.*?<\/div>/, row('Sinal pago', brl(C.SINAL)));
    $('#addCal').href = gcalLink({ titulo: `Cílios: ${S.servico.nome} (Studio Glam Lashes)`, data: S.data, hora: S.hora,
      local: `Studio Glam Lashes, ${C.CIDADE}`, detalhes: `Restante a pagar no salão: ${valores().rest}. Como chegar: ${mapsLink(C.LAT, C.LNG)}` });
    $('#rota').href = mapsLink(C.LAT, C.LNG);
    $('#demoGerenciar').hidden = !API.isMock;
    $('#done').scrollIntoView({ behavior: 'smooth', block: 'center' });
  }
  function expired() { stopTimers(); $('#flow').hidden = true; $('#expirado').hidden = false; }

  function resetFlow() {
    stopTimers();
    Object.assign(S, { data: null, hora: null, reserva: null });
    cal = null; $('#cal').innerHTML = '';
    $('#flow').hidden = false; $('#done').hidden = true; $('#expirado').hidden = true;
    $('#revisao').hidden = false; $('#pixBox').hidden = true; $('#simular').disabled = false;
    $('#pagar').disabled = false; $('#pagar').textContent = `Gerar Pix de ${brl(C.SINAL)}`;
  }
  $('#novo').onclick = () => { resetFlow(); S.servico = null; $$('#opts input').forEach(i => i.checked = false); check1(); go(1); };
  $('#recomecar').onclick = () => { resetFlow(); go(2); };

  // ---------- cartão fidelidade ----------
  // 4 selos (um por atendimento realizado); o 5º atendimento sai com 15% de desconto
  function selosHTML(pontos = 0, meta = 4, pct = 15) {
    let h = '';
    for (let i = 1; i <= meta; i++) h += `<span class="selo ${i <= pontos ? 'on' : ''}" aria-hidden="true">${i <= pontos ? '✦' : i}</span>`;
    return h + `<span class="selo premio ${pontos >= meta ? 'on' : ''}" aria-hidden="true"><b>${pct}%</b><small>OFF</small></span>`;
  }
  function renderFidelidade(el, f) {
    if (!el) return;
    if (!f) { el.hidden = true; return; }
    el.hidden = false;
    const falta = f.meta - f.pontos;
    el.innerHTML = `<div class="selos" role="img" aria-label="${f.pontos} de ${f.meta} selos no cartão fidelidade">${selosHTML(f.pontos, f.meta, f.percentual)}</div>
      <p>${f.disponivel
        ? `<b>Seu cartão fidelidade está completo!</b> Este atendimento sai com <b>${f.percentual}% de desconto</b>.`
        : f.pontos ? `Você tem <b>${f.pontos} de ${f.meta}</b> selos no cartão fidelidade. Faltam ${falta} para ganhar ${f.percentual}% de desconto.`
        : `Seu cartão fidelidade começa no primeiro atendimento: a cada ${f.meta}, o próximo sai com ${f.percentual}% de desconto.`}</p>`;
  }
  $('#fidSelos').innerHTML = selosHTML(4, 4, 15);

  // ---------- rodapé e links ----------
  $('#rotaLocal').href = mapsLink(C.LAT, C.LNG);
  $('#waLocal').href = waLink(C.WHATSAPP, 'Oi, Ester! Vim pelo site do Studio Glam Lashes.');
  $('#igLocal').href = `https://www.instagram.com/${C.INSTAGRAM}/`;
  $('#footWa').textContent = `WhatsApp ${C.WHATSAPP_EXIBIR}`;

  // ---------- início ----------
  (async () => {
    try {
      const r = await API.servicos();
      S.servicos = r.servicos;
      if (r.config && r.config.sinal) C.SINAL = Number(r.config.sinal);   // o valor do sinal vem da aba Config da planilha
      renderModelos(); renderOpts();
      const q = new URLSearchParams(location.search);
      if (q.get('cupom')) $('#cupom').value = q.get('cupom').toUpperCase();
      if (q.get('servico')) { const inp = $(`#opts input[value="${CSS.escape(q.get('servico'))}"]`); if (inp) { inp.checked = true; pickServico(q.get('servico'), true); } }
    } catch (e) {
      $('#rail').innerHTML = `<p class="small">Não foi possível carregar os modelos agora. Atualize a página ou chame no WhatsApp.</p>`;
    }
    go(1, true);
  })();
}
