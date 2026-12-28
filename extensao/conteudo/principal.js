// Decide quando perguntar, quando gravar e quando parar.
(() => {
  const G = globalThis.GravadorSuno;

  // Quando a extensão é recarregada com a aba aberta, o script antigo continua na página, sem
  // acesso à extensão. O evento o encerra, e o remove() cobre a versão 1.0, que não o escutava.
  const ENCERRAR = 'gravador-para-suno:encerrar';
  document.dispatchEvent(new Event(ENCERRAR));
  document.getElementById('gravador-para-suno')?.remove();
  const conectada = () => !!globalThis.chrome?.runtime?.id;

  const naCriacao = () => /^\/create(\/|$)/.test(location.pathname);
  const fim = new AbortController();
  const ouvir = (alvo, tipo, acao, captura = false) =>
    alvo.addEventListener(tipo, acao, { capture: captura, signal: fim.signal });

  const m = {
    vista: 'oculto',
    compacto: false,
    faixa: { titulo: '', artista: '' },
    comecouEm: 0,
    jaTocando: false,
    problema: null,
    recarregar: false,
    pausarNoFim: false,
    gravacoes: [],
    pasta: { nome: 'Suno', escolhida: false },
    problemaDaPasta: null,
    editandoPasta: null, // 'liberar' (passo a passo do Brave) ou 'digitar'
  };
  let respondeu = false;
  // Um campo só, sempre guardado aqui: se fosse criado a cada clique, o navegador poderia limpá-lo da
  // memória com a janela de escolha aberta, e a imagem escolhida se perderia.
  const campoDaCapa = Object.assign(document.createElement('input'), { type: 'file', accept: 'image/*' });

  const mudar = (novo) => {
    Object.assign(m, novo);
    painel.desenhar(m);
  };

  // ---------------------------------------------------------------- motor (página da extensão)

  let motor = null;

  function ligarMotor() {
    motor ??= (async () => {
      const quadro = document.createElement('iframe');
      quadro.src = chrome.runtime.getURL('motor/motor.html');
      quadro.style.display = 'none';
      quadro.setAttribute('aria-hidden', 'true');
      const carregou = new Promise((ok) => quadro.addEventListener('load', ok, { once: true }));
      painel.raiz.append(quadro);
      await carregou;

      const senha = crypto.randomUUID();
      await chrome.runtime.sendMessage({ tipo: 'senha-do-motor', senha });
      const { port1, port2 } = new MessageChannel();
      const ligado = new Promise((ok, erro) => {
        port1.onmessage = ({ data }) => (data.t === 'ligado' ? ok() : doMotor(data));
        setTimeout(() => erro(new Error('O motor de gravação não respondeu')), 8000);
      });
      quadro.contentWindow.postMessage({ senha }, new URL(quadro.src).origin, [port2]);
      await ligado;
      return port1;
    })();
    motor.catch(() => (motor = null));
    return motor;
  }

  const pedir = async (mensagem, transferir = []) => (await motor)?.postMessage(mensagem, transferir);

  function doMotor(r) {
    const alvo = m.gravacoes.find((g) => g.id === r.id);
    if (r.t === 'arquivo' && alvo) {
      salvarPeloPainel(r);
    } else if (r.t === 'progresso') {
      if (r.id === rec?.id) painel.progredir(r.valor);
    } else if (r.t === 'pronto' && r.id === rec?.id) {
      const nova = {
        id: r.id,
        titulo: rec.faixa.titulo || 'Música sem título',
        duracao: r.duracao,
        bytes: r.bytes,
        estado: 'pronta',
      };
      rec = null;
      mudar({ vista: 'lista', compacto: false, problema: null, gravacoes: [nova, ...m.gravacoes] });
    } else if (r.t === 'falha' && r.id === rec?.id) {
      rec = null;
      mudar({
        vista: 'lista',
        compacto: false,
        problema: r.motivo === 'silencio'
          ? 'Só veio silêncio do player. Dê play em outra música ou recarregue a página.'
          : `O MP3 não pôde ser criado. ${r.detalhe}`,
      });
    } else if (r.t === 'capa' && alvo) {
      // Se já tinha sido salva, o arquivo no disco ficou sem esta capa: volta a oferecer Baixar.
      Object.assign(alvo, { capa: r.miniatura, bytes: r.bytes, capaRecusada: false, estado: 'pronta' });
      mudar({});
    } else if (r.t === 'capa-recusada' && alvo) {
      alvo.capaRecusada = true;
      mudar({});
    } else if (r.t === 'salvo' && alvo) {
      Object.assign(alvo, { estado: 'salva', onde: r.onde, aviso: r.aviso, pasta: r.pasta });
      mudar({});
      if (semPendencias()) segurarAba(false);
    } else if (r.t === 'nao-salvo' && alvo) {
      // Com "Perguntar onde salvar" ligado no Chrome, a pessoa pode fechar a janela sem salvar.
      Object.assign(alvo, { estado: r.cancelado ? 'pronta' : 'erro', detalhe: r.detalhe });
      mudar({});
    }
  }

  // ---------------------------------------------------------------- pasta

  const pastas = () => import(chrome.runtime.getURL('motor/pasta.js'));

  // Roda ao abrir a página e sempre que a escolha muda, aqui ou em outra aba.
  async function conferirPasta() {
    try {
      const pasta = await (await pastas()).destino();
      if (pasta.nome !== m.pasta.nome || pasta.escolhida !== m.pasta.escolhida) mudar({ pasta });
    } catch (erro) {
      if (conectada()) throw erro; // desligada no meio do caminho: o próximo clique avisa
    }
  }

  async function escolherPasta() {
    if (!conectada()) return avisarDesconexao();
    if (!globalThis.showDirectoryPicker) {
      // O Brave vem com a escolha de pasta desligada, e só a pessoa pode ligar.
      const brave = navigator.userAgentData?.brands.some((b) => b.brand === 'Brave');
      return mudar({ editandoPasta: brave ? 'liberar' : 'digitar', problemaDaPasta: null });
    }
    let problemaDaPasta = null;
    try {
      const pasta = await showDirectoryPicker({ id: 'musicas', mode: 'readwrite', startIn: 'music' });
      await (await pastas()).guardarPasta(pasta);
    } catch (erro) {
      // AbortError: a pessoa fechou a escolha ou não deu a permissão. Fica valendo a pasta anterior.
      if (erro.name !== 'AbortError') problemaDaPasta = `O navegador não abriu a escolha de pasta. ${erro.message}`;
    }
    mudar({ problemaDaPasta, editandoPasta: null });
  }

  async function guardarSubpasta(texto) {
    if (!conectada()) return avisarDesconexao();
    try {
      await (await pastas()).guardarSubpasta(texto);
      mudar({ editandoPasta: null, problemaDaPasta: null });
    } catch (erro) {
      mudar({ problemaDaPasta: erro.message });
    }
  }

  async function salvarPeloPainel({ id, nome, mp3 }) {
    const { nome: pasta } = m.pasta;
    try {
      await (await pastas()).salvarNaPasta(nome, mp3);
      doMotor({ t: 'salvo', id, onde: pasta, aviso: null });
    } catch {
      pedir({ t: 'salvar', id, aviso: 'indisponivel', pasta });
    }
  }

  // ---------------------------------------------------------------- gravação

  const BLOCO = 24000;
  let rec = null;

  const captura = new G.Captura((som) => {
    if (!rec || rec.fechada) return;
    rec.taxa ??= som.sampleRate;
    rec.canais ??= Math.min(2, som.numberOfChannels);
    if (som.sampleRate !== rec.taxa || som.numberOfChannels < rec.canais) {
      concluir();
      return;
    }
    const n = som.numberOfFrames;
    if (rec.usado + n > BLOCO) despachar();
    rec.bloco ??= Array.from({ length: rec.canais }, () => new Float32Array(Math.max(BLOCO, n)));
    for (let c = 0; c < rec.canais; c++) {
      const destino = rec.bloco[c].subarray(rec.usado, rec.usado + n);
      som.copyTo(destino, { planeIndex: c, format: 'f32-planar' });
      if (c === 0) for (const v of destino) rec.nivel = Math.max(rec.nivel, Math.abs(v));
    }
    rec.usado += n;
    rec.total += n;
    rec.desdeMedida += n;
    if (rec.desdeMedida >= rec.taxa / 12) {
      if (m.vista === 'gravando') painel.medir(rec.total / rec.taxa, rec.nivel);
      rec.desdeMedida = rec.nivel = 0;
    }
  });

  function despachar() {
    if (!rec.usado) return;
    const canais = rec.bloco.map((c) => (rec.usado === c.length ? c : c.slice(0, rec.usado)));
    pedir({ t: 'bloco', id: rec.id, taxa: rec.taxa, canais }, canais.map((c) => c.buffer));
    rec.bloco = null;
    rec.usado = 0;
  }

  function avisarDesconexao() {
    mudar({
      vista: 'lista',
      compacto: false,
      recarregar: true,
      problema: 'A extensão foi atualizada com esta aba aberta. Recarregue a página para continuar.',
    });
  }

  async function armar() {
    respondeu = true;
    if (!conectada()) return avisarDesconexao();
    try {
      await ligarMotor();
    } catch (erro) {
      mudar({ vista: 'lista', problema: `A extensão não conseguiu iniciar. Recarregue a página. ${erro.message}` });
      return;
    }
    const player = G.acharPlayer();
    if (player) captura.ligar(player);
    segurarAba(true);
    mudar({ vista: 'armado', compacto: false, problema: null, jaTocando: !!player && !player.paused });
  }

  // Sem isto, o Chrome poderia descartar a aba para economizar memória e levar o MP3 junto.
  function segurarAba(segurar) {
    if (conectada()) chrome.runtime.sendMessage({ tipo: 'segurar-aba', segurar }).catch(() => {});
  }
  const semPendencias = () => !rec && m.vista !== 'armado' && m.gravacoes.every((g) => g.estado === 'salva');

  function comecar(player) {
    captura.ligar(player); // não faz nada se este player já estiver ligado
    rec = {
      id: crypto.randomUUID(),
      faixa: G.lerFaixa(),
      total: 0,
      usado: 0,
      desdeMedida: 0,
      nivel: 0,
      bloco: null,
      fechada: false,
      ultimoTempo: 0,
    };
    pedir({ t: 'iniciar', id: rec.id });
    mudar({ vista: 'gravando', faixa: rec.faixa, comecouEm: 0 });
  }

  // O que já saiu do player ainda leva alguns milissegundos para chegar aqui.
  function parar() {
    if (!rec || rec.fechada || rec.parando) return;
    if (!rec.total) {
      // Pausou antes de sair qualquer som: continua esperando o próximo play.
      pedir({ t: 'descartar', id: rec.id });
      rec = null;
      mudar({ vista: 'armado', jaTocando: false });
      return;
    }
    rec.parando = setTimeout(concluir, 250);
  }

  function concluir() {
    if (!rec || rec.fechada) return;
    clearTimeout(rec.parando);
    despachar();
    rec.fechada = true;
    captura.desligar();
    if (!conectada()) {
      rec = null;
      return avisarDesconexao();
    }
    pedir({ t: 'terminar', id: rec.id, ...rec.faixa });
    mudar({ vista: 'processando' });
  }

  function soltar() {
    if (rec) pedir({ t: 'descartar', id: rec.id });
    clearTimeout(rec?.parando);
    rec = null;
  }

  // Joga fora o que foi gravado e continua esperando, para a pessoa poder tentar de novo.
  function descartarAtual() {
    soltar();
    mudar({ vista: 'armado', jaTocando: !!captura.player && !captura.player.paused });
  }

  function cancelar() {
    soltar();
    captura.desligar();
    mudar({ vista: m.gravacoes.length ? 'lista' : 'oculto', compacto: false, problema: null });
    if (semPendencias()) segurarAba(false);
  }

  async function gravarDoInicio() {
    const { player } = captura;
    soltar();
    mudar({ vista: 'armado', jaTocando: false });
    player.pause();
    await new Promise((ok) => setTimeout(ok, 300)); // deixa escoar o som do ponto antigo
    if (m.vista !== 'armado' || captura.player !== player) return;
    player.currentTime = 0;
    player.play().catch(() => {}); // se o navegador recusar, o painel segue esperando o play
  }

  // Com a opção ligada, a próxima música da fila é pausada assim que entra.
  let seguraAte = 0;

  function pausarSuno(player) {
    seguraAte = 0;
    const botao = document.querySelector('[aria-label="Playbar: Pause button"]');
    if (botao) botao.click();
    else player.pause();
    setTimeout(() => !player.paused && player.pause(), 400);
  }
  for (const tipo of ['pointerdown', 'keydown']) {
    // Se a pessoa voltou e mexeu na página, o próximo play é dela.
    ouvir(document, tipo, (e) => e.isTrusted && (seguraAte = 0), true);
  }

  const doPlayer = (acao) => (e) => G.ehPlayer(e.target) && acao(e.target);

  ouvir(document, 'play', doPlayer((player) => {
    if (rec?.parando) concluir();
    else if (m.vista === 'armado') comecar(player);
  }), true);

  ouvir(document, 'playing', doPlayer((player) => {
    // Um instante depois, para o play() do Suno terminar bem antes de ser desfeito.
    if (Date.now() < seguraAte) setTimeout(pausarSuno, 0, player);
    if (!rec || rec.tocou || rec.parando) return;
    rec.tocou = true;
    // Aqui a barra do Suno com certeza já mostra a música que está saindo.
    const faixa = G.lerFaixa();
    if (faixa.titulo) rec.faixa = faixa;
    mudar({ faixa: rec.faixa, comecouEm: player.currentTime });
  }), true);

  ouvir(document, 'pause', doPlayer(() => {
    if (m.vista === 'armado' && m.jaTocando) mudar({ jaTocando: false });
    parar();
  }), true);
  ouvir(document, 'ended', doPlayer(() => {
    if (rec && m.pausarNoFim) seguraAte = Date.now() + 30000;
    parar();
  }), true);
  ouvir(document, 'emptied', doPlayer(() => rec?.total && concluir()), true);

  // Com "repetir" ligado, a música volta ao início sem avisar que terminou.
  ouvir(document, 'timeupdate', doPlayer((player) => {
    if (rec) rec.ultimoTempo = player.currentTime;
  }), true);
  ouvir(document, 'seeking', doPlayer((player) => {
    // Se já terminou, quem voltou para 0:00 foi o Suno, com o player parado.
    if (!rec?.total || rec.parando || player.currentTime >= 1 || rec.ultimoTempo <= player.duration - 1) return;
    concluir();
    if (m.pausarNoFim) pausarSuno(player);
  }), true);

  // ---------------------------------------------------------------- painel e página

  const painel = new G.Painel({
    armar,
    cancelar,
    descartarAtual,
    gravarDoInicio,
    recarregar: () => location.reload(),
    pausarNoFim: (valor) => {
      if (!conectada()) return avisarDesconexao();
      m.pausarNoFim = valor;
      chrome.storage.local.set({ pausarNoFim: valor });
    },
    compactar: (compacto) => mudar({ compacto }),
    mover: (lugar) => conectada() && chrome.storage.local.set({ lugar }),
    recusar: () => {
      respondeu = true;
      mudar({ vista: 'oculto' });
    },
    fechar: () => mudar({ vista: 'oculto' }),
    escolherPasta,
    guardarSubpasta,
    digitarPasta: () => mudar({ editandoPasta: 'digitar' }),
    cancelarPasta: () => mudar({ editandoPasta: null, problemaDaPasta: null }),
    abrirAjuste: (qual) => (conectada() ? chrome.runtime.sendMessage({ tipo: 'abrir-ajuste', qual }) : avisarDesconexao()),
    baixar: async (id) => {
      if (!conectada()) return avisarDesconexao();
      m.gravacoes.find((g) => g.id === id).estado = 'salvando';
      mudar({});
      const { nome, escolhida } = m.pasta;
      if (!escolhida) return pedir({ t: 'salvar', id });
      const aviso = await (await pastas()).liberarPasta();
      pedir(aviso ? { t: 'salvar', id, aviso, pasta: nome } : { t: 'arquivo', id });
    },
    escolherCapa: (id) => {
      campoDaCapa.value = ''; // para a mesma imagem poder ser escolhida de novo
      campoDaCapa.onchange = () => pedir({ t: 'capa', id, arquivo: campoDaCapa.files[0] });
      campoDaCapa.click();
    },
    descartar: (id) => {
      pedir({ t: 'descartar', id });
      const gravacoes = m.gravacoes.filter((g) => g.id !== id);
      const vazia = !gravacoes.length && m.vista === 'lista';
      mudar({ gravacoes, vista: vazia ? 'oculto' : m.vista });
      if (semPendencias()) segurarAba(false);
    },
  });
  document.documentElement.append(painel.hospede);

  const perguntar = () => mudar({ vista: 'perguntar', compacto: false });

  function conferirPagina() {
    if (naCriacao() && !respondeu && m.vista === 'oculto') perguntar();
    else if (!naCriacao() && m.vista === 'perguntar') mudar({ vista: 'oculto' });
  }
  ouvir(window.navigation, 'currententrychange', conferirPagina);
  conferirPagina();

  function mostrar() {
    if (m.vista !== 'oculto') mudar({ compacto: false });
    else if (m.gravacoes.length) mudar({ vista: 'lista', compacto: false });
    else perguntar();
  }

  // Pedidos da janela que abre no ícone da extensão.
  const aoReceber = ({ tipo }, _origem, responder) => {
    if (tipo === 'situacao') {
      responder({ vista: m.vista, titulo: m.faixa.titulo, prontas: m.gravacoes.length });
    } else if (tipo === 'gravar') {
      if (!rec && m.vista !== 'armado') armar();
      responder(true);
    } else if (tipo === 'mostrar') {
      mostrar();
      responder(true);
    } else if (tipo === 'escolher-pasta') {
      mostrar();
      // O clique dado na janela do ícone vale aqui por 5 s, tempo de a aba do Suno vir para a frente.
      if (document.hidden) document.addEventListener('visibilitychange', escolherPasta, { once: true, signal: fim.signal });
      else escolherPasta();
      responder(true);
    }
  };
  chrome.runtime.onMessage.addListener(aoReceber);

  const aoMudarOpcao = ({ pausarNoFim, pastaDaPagina, subpasta }) => {
    if (pastaDaPagina || subpasta) conferirPasta();
    const valor = !!pausarNoFim?.newValue;
    if (pausarNoFim && valor !== m.pausarNoFim) mudar({ pausarNoFim: valor });
  };
  chrome.storage.local.onChanged.addListener(aoMudarOpcao);
  conferirPasta();
  chrome.storage.local.get(['pausarNoFim', 'lugar']).then(({ pausarNoFim, lugar }) => {
    if (pausarNoFim) mudar({ pausarNoFim });
    if (lugar) painel.colocar(lugar);
  });

  ouvir(window, 'beforeunload', (e) => {
    if (conectada() && (rec || m.gravacoes.some((g) => g.estado !== 'salva'))) e.preventDefault();
  });

  ouvir(document, ENCERRAR, () => {
    fim.abort();
    captura.desligar();
    rec = null;
    painel.hospede.remove();
    if (!conectada()) return;
    chrome.runtime.onMessage.removeListener(aoReceber);
    chrome.storage.local.onChanged.removeListener(aoMudarOpcao);
  });
})();
