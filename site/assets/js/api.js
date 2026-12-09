/*
  Camada de API do site.
  - MODE 'live': chama o Web App do Apps Script (glamlash-api). Contrato abaixo.
  - MODE 'mock': simula tudo no navegador, para demonstração e desenvolvimento.

  CONTRATO (o Apps Script deve responder sempre {ok:true, data:...} ou {ok:false, error:"mensagem"})
  GET  ?route=servicos                       -> {servicos:[Servico], config:{sinal, pix_minutos, horarios}}
  GET  ?route=dias&mes=2027-01               -> {dias:["2027-01-04", ...]}  (dias com pelo menos 1 horário livre)
  GET  ?route=horarios&data=2027-01-04       -> {horarios:[{hora:"08:00", livre:true}, ...]}
  GET  ?route=cupom&codigo=X&servico=ID      -> {valido:true, percentual:10, mensagem}
  GET  ?route=fidelidade&whatsapp=27999…     -> {pontos:0..4, meta:4, percentual:15, disponivel:bool}
  POST ?route=reservar   body Reserva        -> ReservaCriada
  GET  ?route=status&id=AG-XXXX              -> {status:"PRE_RESERVA"|"CONFIRMADO"|"EXPIRADO"|..., expira_em}
  GET  ?route=gerenciar&t=TOKEN              -> {agendamento}
  POST ?route=remarcar   body {t, data, hora}-> {agendamento}
  POST ?route=cancelar   body {t}            -> {agendamento}

  Servico = {id, nome, tipo:"aplicacao"|"manutencao", preco, preco_min, preco_max, descricao, foto_url, foto_pos}
  Reserva = {servico_id, data, hora, nome, whatsapp, email, aniversario:"dd/mm", primeira_vez,
             alergias, cupom, ja_cliente, ciente_manutencao, aceite_politica, aceite_mensagens}
  ReservaCriada = {id, token, status, total_texto, total, desconto, desconto_tipo:"cupom"|"fidelidade"|"", sinal, restante_texto,
                   pix:{qr_code, qr_base64, ticket_url, expira_em (ISO)}}

  POSTs usam Content-Type text/plain para evitar o preflight de CORS no Apps Script.
*/
(function () {
  const C = window.GLAM_CONFIG;

  // ---------- LIVE ----------
  async function call(route, params = {}, body) {
    const qs = new URLSearchParams({ route, ...params }).toString();
    const res = await fetch(`${C.API_URL}?${qs}`, body ? {
      method: 'POST',
      headers: { 'Content-Type': 'text/plain;charset=utf-8' },
      body: JSON.stringify(body)
    } : {});
    if (!res.ok) throw new Error('Não foi possível falar com o servidor. Tente de novo em instantes.');
    const json = await res.json();
    if (!json.ok) throw new Error(json.error || 'Algo deu errado. Tente de novo.');
    return json.data;
  }

  const live = {
    servicos: () => call('servicos'),
    dias: mes => call('dias', { mes }),
    horarios: data => call('horarios', { data }),
    cupom: (codigo, servico) => call('cupom', { codigo, servico }),
    fidelidade: whatsapp => call('fidelidade', { whatsapp }),
    reservar: r => call('reservar', {}, r),
    status: id => call('status', { id }),
    gerenciar: t => call('gerenciar', { t }),
    remarcar: (t, data, hora) => call('remarcar', {}, { t, data, hora }),
    cancelar: t => call('cancelar', {}, { t })
  };

  // ---------- MOCK ----------
  const SERVICOS = [
    { id: 'volume-brasileiro', foto_url: 'assets/img/modelos/volume-brasileiro.jpg', foto_pos: '50% 58%', nome: 'Volume Brasileiro', tipo: 'aplicacao', preco: 130,
      descricao: 'Fios em formato de Y que dão volume cheio e escuro com acabamento leve. Marcante sem pesar.' },
    { id: 'esquilo', nome: 'Esquilo', tipo: 'aplicacao', preco: 130,
      descricao: 'Os fios crescem até perto do fim do olho e diminuem no cantinho. Alonga e levanta o olhar.' },
    { id: 'boneca', foto_url: 'assets/img/modelos/boneca.jpg', foto_pos: '50% 42%', nome: 'Boneca', tipo: 'aplicacao', preco: 130,
      descricao: 'Fios mais longos no centro do olho. Deixa o olhar aberto, redondo e iluminado.' },
    { id: 'gatinho', foto_url: 'assets/img/modelos/gatinho.jpg', foto_pos: '58% 55%', nome: 'Gatinho', tipo: 'aplicacao', preco: 130,
      descricao: 'Os fios aumentam do canto interno até o externo, como um delineado. Efeito puxado.' },
    { id: 'personalizado', foto_url: 'assets/img/modelos/personalizado.jpg', foto_pos: '55% 52%', nome: 'Personalizado', tipo: 'aplicacao', preco: 150,
      descricao: 'Não sabe qual escolher? A Ester avalia seus olhos e seu rosto e desenha o mapeamento ideal pra você.' },
    { id: 'manutencao', nome: 'Manutenção', tipo: 'manutencao', preco_min: 80, preco_max: 90,
      descricao: 'Reposição dos fios a cada 20 dias, em média. Só para quem já fez a aplicação com a Ester.' }
  ];
  const HORARIOS = { 1: ['08:00', '10:00', '13:30', '15:30'], 2: ['08:00', '10:00', '13:30', '15:30'],
    3: ['08:00', '10:00', '13:30', '15:30'], 4: ['08:00', '10:00', '13:30', '15:30'],
    5: ['08:00', '10:00', '13:30', '15:30'], 6: ['08:00', '10:00'] };
  const store = {};
  const wait = (ms = 350) => new Promise(r => setTimeout(r, ms));
  const pad = n => String(n).padStart(2, '0');
  const ymd = d => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
  const parse = s => { const [y, m, d] = s.split('-').map(Number); return new Date(y, m - 1, d); };
  const hash = s => { let h = 7; for (const ch of s) h = (h * 31 + ch.charCodeAt(0)) >>> 0; return h; };
  const taken = new Set();
  const ocupado = (data, hora) => taken.has(data + hora) || hash(data + hora) % 10 < 4;
  const rnd = n => Array.from({ length: n }, () => 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'[Math.floor(Math.random() * 32)]).join('');

  function slotsDe(data) {
    const d = parse(data);
    const hoje = new Date(); hoje.setHours(0, 0, 0, 0);
    const lim = new Date(hoje); lim.setDate(lim.getDate() + 60);
    if (d <= hoje || d > lim) return [];
    return (HORARIOS[d.getDay()] || []).map(h => ({ hora: h, livre: !ocupado(data, h) }));
  }
  const brl = v => 'R$ ' + v.toFixed(2).replace('.', ',').replace(',00', '');

  /*
    Regra de valores (igual à do back-end, Agendamentos.gs → valores_):
    - cupom de aniversário (10%) só em aplicação; cartão fidelidade (15%) em qualquer serviço;
    - os descontos NÃO se somam: vale o maior; o sinal é sempre fixo e sai do total.
  */
  function calcular(s, { cupom, fidelidade, sinal = C.SINAL } = {}) {
    const opc = [];
    if (cupom && cupom.percentual && s.tipo !== 'manutencao') opc.push({ tipo: 'cupom', pct: cupom.percentual });
    if (fidelidade && fidelidade.disponivel) opc.push({ tipo: 'fidelidade', pct: fidelidade.percentual || 15 });
    const d = opc.sort((a, b) => b.pct - a.pct)[0] || { tipo: '', pct: 0 };
    const f = v => Math.round(v * (100 - d.pct)) / 100;
    if (s.tipo === 'manutencao') {
      const mn = f(s.preco_min), mx = f(s.preco_max);
      return { total: null, desconto: 0, desconto_tipo: d.tipo, pct: d.pct, sinal,
        total_texto: `${brl(mn)} a ${brl(mx).replace('R$ ', '')}`, restante_texto: `${brl(mn - sinal)} a ${brl(mx - sinal).replace('R$ ', '')}` };
    }
    const total = f(s.preco);
    return { total, desconto: s.preco - total, desconto_tipo: d.tipo, pct: d.pct, sinal, total_texto: brl(total), restante_texto: brl(total - sinal) };
  }

  // cartão fidelidade de demonstração: final 4444 = cartão completo; os demais têm de 0 a 3 selos
  function fidelidadeInfo(whatsapp) {
    const d = String(whatsapp || '').replace(/D/g, '');
    const pontos = d.endsWith('4444') ? 4 : (d.length >= 10 ? hash(d) % 4 : 0);
    return { pontos, meta: 4, percentual: 15, disponivel: pontos >= 4 };
  }

  function cupomInfo(codigo, servicoId) {
    const s = SERVICOS.find(x => x.id === servicoId);
    if (!/^NIVER-[A-Z]+-\d{4}$/i.test(codigo || '')) return { valido: false, mensagem: 'Cupom não encontrado. Confira se digitou igual à mensagem.' };
    if (s && s.tipo === 'manutencao') return { valido: false, mensagem: 'O cupom de aniversário vale para aplicação completa, não para manutenção.' };
    return { valido: true, percentual: 10, mensagem: 'Cupom de aniversário aplicado: 10% de desconto.' };
  }

  const mock = {
    async servicos() { await wait(200); return { servicos: SERVICOS, config: { sinal: C.SINAL, pix_minutos: C.PIX_MINUTOS, horarios: HORARIOS } }; },
    async dias(mes) {
      await wait();
      const [y, m] = mes.split('-').map(Number);
      const out = [];
      for (let d = 1; d <= new Date(y, m, 0).getDate(); d++) {
        const s = `${y}-${pad(m)}-${pad(d)}`;
        if (slotsDe(s).some(x => x.livre)) out.push(s);
      }
      return { dias: out };
    },
    async horarios(data) { await wait(250); return { horarios: slotsDe(data) }; },
    async cupom(codigo, servico) { await wait(300); return cupomInfo(codigo, servico); },
    async fidelidade(whatsapp) { await wait(250); return fidelidadeInfo(whatsapp); },
    async reservar(r) {
      await wait(700);
      const s = SERVICOS.find(x => x.id === r.servico_id);
      if (!s) throw new Error('Escolha um serviço.');
      const slot = slotsDe(r.data).find(x => x.hora === r.hora);
      if (!slot || !slot.livre) throw new Error('Esse horário acabou de ser reservado por outra cliente. Escolha outro, por favor.');
      taken.add(r.data + r.hora);
      const cup = r.cupom ? cupomInfo(r.cupom, s.id) : { valido: false };
      const v = calcular(s, { cupom: cup.valido ? cup : null, fidelidade: fidelidadeInfo(r.whatsapp) });
      const total = v.total, desconto = v.desconto;
      const id = 'AG-' + rnd(5);
      const ag = {
        id, token: rnd(32), status: 'PRE_RESERVA', servico: s.nome, servico_id: s.id, data: r.data, hora: r.hora,
        nome: r.nome, total, desconto, desconto_tipo: v.desconto_tipo, sinal: C.SINAL,
        total_texto: v.total_texto, restante_texto: v.restante_texto,
        pix: {
          qr_code: `00020101021226820014br.gov.bcb.pix2560pix.exemplo.com/qr/v2/${rnd(26).toLowerCase()}5204000053039865405${C.SINAL}.005802BR5913GLAMLASH DEMO6017CONCEICAO DA BARR62070503***6304${rnd(4)}`,
          qr_base64: null, ticket_url: '#',
          expira_em: new Date(Date.now() + C.PIX_MINUTOS * 60000).toISOString()
        }
      };
      store[id] = ag; store[ag.token] = ag;
      return ag;
    },
    async status(id) {
      await wait(150);
      const ag = store[id];
      if (!ag) throw new Error('Agendamento não encontrado.');
      if (ag.status === 'PRE_RESERVA' && Date.now() > Date.parse(ag.pix.expira_em)) { ag.status = 'EXPIRADO'; taken.delete(ag.data + ag.hora); }
      return { status: ag.status, expira_em: ag.pix.expira_em };
    },
    // só existe no modo demonstração: simula o Mercado Pago aprovando o Pix
    async simularPagamento(id) { await wait(400); store[id].status = 'CONFIRMADO'; return { status: 'CONFIRMADO' }; },
    async gerenciar(t) {
      await wait();
      if (store[t]) return { agendamento: store[t] };
      // agendamento de exemplo para a página de demonstração
      const d = new Date(); d.setDate(d.getDate() + 6); if (d.getDay() === 0) d.setDate(d.getDate() + 1);
      const ex = { id: 'AG-DEMO1', token: t || 'demo', status: 'CONFIRMADO', servico: 'Boneca', servico_id: 'boneca',
        data: ymd(d), hora: '10:00', nome: 'Juliana Alves', total_texto: 'R$ 130', restante_texto: 'R$ 100', sinal: C.SINAL };
      store[ex.token] = ex;
      return { agendamento: ex };
    },
    async remarcar(t, data, hora) {
      await wait(600);
      const ag = store[t];
      if (!ok24h(ag)) throw new Error('Faltam menos de 24 horas para o horário. Para remarcar, fale com a Ester no WhatsApp.');
      const slot = slotsDe(data).find(x => x.hora === hora);
      if (!slot || !slot.livre) throw new Error('Esse horário não está mais livre. Escolha outro.');
      taken.add(data + hora);
      Object.assign(ag, { data, hora, remarcado: true });
      return { agendamento: ag };
    },
    async cancelar(t) { await wait(500); const ag = store[t]; ag.status = 'CANCELADO'; return { agendamento: ag }; }
  };

  function ok24h(ag) {
    const [y, m, d] = ag.data.split('-').map(Number);
    const [hh, mm] = ag.hora.split(':').map(Number);
    return new Date(y, m - 1, d, hh, mm) - Date.now() >= 24 * 3600 * 1000;
  }

  window.GlamAPI = C.MODE === 'live' ? live : mock;
  window.GlamAPI.pode24h = ok24h;
  window.GlamAPI.calcular = calcular;
  window.GlamAPI.isMock = C.MODE !== 'live';
})();
