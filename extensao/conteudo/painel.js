// Interface da extensão dentro da página. Usa as cores, os raios e a fonte do próprio Suno.
(() => {
  const G = (globalThis.GravadorSuno ??= {});

  const ESTILO = `
    :host {
      all: initial;
      --fundo: #1c1c1f;
      --fundo-alto: #252529;
      --fundo-realce: #38383e;
      --texto: #f7f4ef;
      --texto-2: #a3a3a3;
      --borda: #ffffff1a;
      --tinta: #101012;
      --rosa: #fd429c;
      --erro: #ff7a5c;
      --fonte: "Neue Montreal", system-ui, -apple-system, "Segoe UI", Roboto, sans-serif;
      --mono: "Input Sans", ui-monospace, Consolas, monospace;
      position: fixed;
      right: 16px;
      bottom: 96px;
      z-index: 100001;
      color-scheme: dark;
    }
    :host([hidden]) { display: none; }
    * { box-sizing: border-box; margin: 0; }
    .caixa {
      width: min(328px, calc(100vw - 32px));
      max-height: calc(100vh - 128px);
      overflow-y: auto;
      padding: 16px;
      border-radius: 20px;
      background: var(--fundo);
      border: 1px solid var(--borda);
      box-shadow: 0 16px 48px #00000080;
      color: var(--texto);
      font: 400 14px/20px var(--fonte);
      scrollbar-width: thin;
      scrollbar-color: var(--fundo-realce) transparent;
    }
    .topo { display: flex; align-items: center; gap: 10px; min-height: 28px; margin: -16px -16px 0; padding: 16px 16px 0; cursor: grab; user-select: none; touch-action: none; }
    .arrastando, .arrastando * { cursor: grabbing !important; }
    h2 { flex: 1; min-width: 0; font: 500 16px/24px var(--fonte); }
    p { margin-top: 4px; color: var(--texto-2); }
    .faixa { color: var(--texto); font-weight: 500; }
    .corta { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
    .tempo { font: 400 13px/20px var(--mono); font-variant-numeric: tabular-nums; }
    /* O ícone do Suno como um disco: gira com um anel e um brilho nas cores dele. */
    .disco { position: relative; flex: none; width: 34px; height: 34px; margin: -3px 2px -3px 0; --cores: conic-gradient(#ffb10000 4%, #ffb100 22%, #ff4b22 52%, #ff3d8e 86%, #ff3d8e00 98%); }
    .disco img { position: absolute; inset: 4px; width: 26px; height: 26px; border-radius: 50%; }
    .disco::before, .disco::after { content: ""; position: absolute; inset: 0; border-radius: 50%; }
    .disco::before { inset: -3px; background: var(--cores); filter: blur(5px); opacity: .85; scale: calc(.92 + var(--nivel, 0) * .3); transition: scale .12s linear; }
    .disco::after { background: var(--cores); mask: radial-gradient(closest-side, #0000 calc(100% - 3px), #000 calc(100% - 2.4px)); }
    .disco.gira img { animation: gira 4s linear infinite; animation-delay: var(--fase); }
    .disco.gira::before, .disco.gira::after { animation: gira 1.6s linear infinite; animation-delay: var(--fase); }
    .disco:not(.gira) img { filter: grayscale(1); opacity: .6; }
    .disco:not(.gira)::before { display: none; }
    .disco:not(.gira)::after { background: var(--texto-2); opacity: .5; }
    @keyframes gira { to { transform: rotate(1turn); } }
    .botoes { display: flex; gap: 8px; margin-top: 16px; }
    .chave { display: flex; align-items: center; gap: 12px; margin-top: 16px; padding-top: 14px; border-top: 1px solid var(--borda); cursor: pointer; }
    .chave span { flex: 1; }
    .chave input { flex: none; appearance: none; width: 40px; height: 24px; border-radius: 9999px; background: var(--fundo-realce); cursor: pointer; transition: background-color .2s cubic-bezier(.4,0,.2,1); }
    .chave input::before { content: ""; display: block; width: 18px; height: 18px; margin: 3px; border-radius: 50%; background: var(--texto); transition: transform .2s cubic-bezier(.4,0,.2,1); }
    .chave input:checked { background: var(--rosa); }
    .chave input:checked::before { transform: translateX(16px); }
    .chave input:focus-visible { outline: 2px solid var(--rosa); outline-offset: 2px; }
    button {
      font: 500 15px/20px var(--fonte);
      color: var(--texto);
      background: var(--fundo-alto);
      border: 0;
      border-radius: 9999px;
      height: 40px;
      padding: 0 16px;
      cursor: pointer;
      white-space: nowrap;
      transition: background-color .2s cubic-bezier(.4,0,.2,1);
    }
    button:hover { background: var(--fundo-realce); }
    button.forte { background: var(--texto); color: var(--tinta); }
    button.forte:hover { background: #fff; }
    button:focus-visible { outline: 2px solid var(--rosa); outline-offset: 2px; }
    button:disabled { cursor: default; background: var(--fundo-alto); color: var(--texto-2); }
    .botoes button { flex: 1; }
    button.icone { flex: none; width: 32px; height: 32px; padding: 0; display: grid; place-items: center; background: transparent; color: var(--texto-2); }
    button.icone:hover { background: var(--fundo-alto); color: var(--texto); }
    button.elo { height: auto; padding: 4px 0; background: none; font-size: 14px; text-decoration: underline; text-underline-offset: 3px; text-decoration-color: #ffffff4d; border-radius: 4px; }
    button.elo:hover { text-decoration-color: currentColor; }
    svg { display: block; width: 18px; height: 18px; fill: none; stroke: currentColor; stroke-width: 1.75; stroke-linecap: round; stroke-linejoin: round; }
    canvas { display: block; width: 100%; height: 36px; margin-top: 12px; }
    .barra { height: 4px; margin-top: 16px; border-radius: 9999px; background: var(--fundo-realce); overflow: hidden; }
    .barra i { display: block; height: 100%; width: 100%; background: var(--texto); transform-origin: left; transition: transform .2s ease-out; }
    ul { list-style: none; padding: 0; margin-top: 12px; display: grid; grid-template-columns: minmax(0, 1fr); gap: 8px; }
    li { padding: 12px; border-radius: 12px; background: #ffffff0a; }
    .linha { display: flex; align-items: center; gap: 12px; }
    .linha > div { flex: 1; min-width: 0; }
    .linha p { margin-top: 0; }
    button.capa { flex: none; display: grid; place-items: center; width: 56px; height: 56px !important; padding: 0; border-radius: 8px; overflow: hidden; color: var(--texto-2); }
    button.capa canvas { width: 56px; height: 56px; margin: 0; }
    li .botoes { margin-top: 12px; }
    li .botoes button { padding: 0 8px; }
    li button:not(.icone) { height: 36px; font-size: 14px; }
    li button:not(.icone, .forte) { background: var(--fundo-realce); }
    li button:not(.icone, .forte):hover { background: #4e4d55; }
    .aviso { margin-top: 8px; color: var(--texto); }
    .aviso.erro { color: var(--erro); }
    .destino { display: flex; align-items: center; gap: 8px; margin-top: 12px; color: var(--texto-2); }
    .destino span { flex: 1; min-width: 0; }
    .liberar { margin-top: 14px; padding-top: 14px; border-top: 1px solid var(--borda); }
    h3 { font: 500 14px/20px var(--fonte); }
    ol { margin-top: 10px; padding-left: 20px; color: var(--texto-2); }
    ol li { margin-top: 6px; padding: 0 0 0 4px; background: none; border-radius: 0; }
    b { color: var(--texto); font-weight: 500; }
    .liberar > p:last-child { margin-top: 12px; }
    .subpasta { margin-top: 12px; }
    .subpasta label { display: block; color: var(--texto-2); }
    .subpasta input { display: block; width: 100%; height: 40px; margin-top: 6px; padding: 0 12px; border: 1px solid var(--borda); border-radius: 12px; background: var(--fundo-alto); color: var(--texto); font: 400 14px/20px var(--fonte); }
    .subpasta input:focus-visible { outline: 2px solid var(--rosa); outline-offset: 1px; }
    .subpasta .erro { margin-top: 6px; color: var(--erro); }
    .subpasta .erro:empty { display: none; }
    .subpasta .botoes { margin-top: 10px; }
    .subpasta p { margin-top: 12px; }
    button.pilula { touch-action: none; display: flex; align-items: center; gap: 10px; height: 44px; background: var(--fundo); border: 1px solid var(--borda); box-shadow: 0 8px 24px #00000080; font-size: 14px; }
    button.pilula:hover { background: var(--fundo-alto); }
    .so-leitor { position: absolute; width: 1px; height: 1px; overflow: hidden; clip-path: inset(50%); }
    @media (prefers-reduced-motion: reduce) { *, ::before, ::after { animation: none !important; transition: none !important; } }
  `;

  const ICONES = {
    minimizar: 'M5 12h14',
    fechar: 'M6 6l12 12M18 6L6 18',
    imagem: 'M5 4h14a1 1 0 0 1 1 1v14a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V5a1 1 0 0 1 1-1zM4 16l4.5-4.5L16 19M13.5 16.5l2.5-2.5 4 4M15 8.5h.01',
    pasta: 'M3 7a2 2 0 0 1 2-2h4l2 2h8a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z',
  };

  function criar(tag, props = {}, ...filhos) {
    const no = document.createElement(tag);
    for (const [chave, valor] of Object.entries(props)) {
      if (chave === 'clique') no.addEventListener('click', valor);
      else if (chave in no) no[chave] = valor;
      else no.setAttribute(chave, valor);
    }
    no.append(...filhos.flat().filter((f) => f != null && f !== false));
    return no;
  }

  function icone(nome) {
    const NS = 'http://www.w3.org/2000/svg';
    const svg = document.createElementNS(NS, 'svg');
    svg.setAttribute('viewBox', '0 0 24 24');
    svg.setAttribute('aria-hidden', 'true');
    const traco = document.createElementNS(NS, 'path');
    traco.setAttribute('d', ICONES[nome]);
    svg.append(traco);
    return svg;
  }

  const relogio = (s) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;
  const tamanho = (b) => `${(b / 1048576).toLocaleString('pt-BR', { maximumFractionDigits: 1, minimumFractionDigits: 1 })} MB`;

  const MARGEM = 8; // distância mínima até a borda da tela

  G.Painel = class {
    #acoes;
    #raiz;
    #palco = criar('div');
    #anuncio = criar('div', { className: 'so-leitor', role: 'status' });
    #editor = null;
    #disco = null;
    #logo = chrome.runtime.getURL('icones/suno.png');
    #apertado = false;
    #pendente = null;
    #relogio = null;
    #tela = null;
    #niveis = [];
    #lugar = null; // distância até os cantos mais próximos, ou null para o canto padrão

    constructor(acoes) {
      this.#acoes = acoes;
      this.hospede = criar('div', { id: 'gravador-para-suno', hidden: true });
      this.#raiz = this.hospede.attachShadow({ mode: 'closed' });
      this.#raiz.append(criar('style', {}, ESTILO), this.#palco, this.#anuncio);
      // Espaço em um botão daqui não pode acionar o play/pause do Suno.
      for (const tipo of ['keydown', 'keyup', 'keypress']) {
        this.hospede.addEventListener(tipo, (e) => e.stopPropagation());
      }
      this.#palco.addEventListener('pointerdown', (e) => {
        this.#segurarDesenho();
        this.#arrastar(e);
      });
      // No clique o botão já cumpriu o papel dele, e o que ele fizer pode aparecer na hora.
      this.#palco.addEventListener('click', () => (this.#apertado = false), true);
      // O painel muda de tamanho a cada etapa, e a janela também. Nos dois casos ele continua à vista.
      new ResizeObserver(() => this.#acomodar()).observe(this.hospede);
      new ResizeObserver(() => this.#acomodar()).observe(document.documentElement);
    }

    #segurarDesenho() {
      this.#apertado = true;
      const fim = new AbortController();
      const soltar = () => {
        fim.abort();
        setTimeout(() => { // depois do clique, se houver
          this.#apertado = false;
          const m = this.#pendente;
          this.#pendente = null;
          if (m) this.desenhar(m);
        });
      };
      for (const tipo of ['pointerup', 'pointercancel', 'blur']) {
        addEventListener(tipo, (e) => (tipo !== 'blur' || e.target === window) && soltar(), { capture: true, signal: fim.signal });
      }
    }

    // Arrasta pelo topo do painel aberto ou pela pílula inteira.
    #arrastar(inicio) {
      const alca = inicio.target.closest('.topo, .pilula');
      if (!alca || inicio.button || inicio.target.closest('.icone')) return;
      const { left, top } = this.hospede.getBoundingClientRect();
      const fim = new AbortController();
      let moveu = false;
      const ouvir = (tipo, acao) => addEventListener(tipo, (e) => e.pointerId === inicio.pointerId && acao(e), { capture: true, signal: fim.signal });
      ouvir('pointermove', (e) => {
        const dx = e.clientX - inicio.clientX;
        const dy = e.clientY - inicio.clientY;
        if (!moveu) {
          if (Math.hypot(dx, dy) < 5) return; // ainda pode ser só um clique
          moveu = true;
          // A partir daqui os eventos vêm para o painel, e soltar não conta como clique na pílula.
          this.hospede.setPointerCapture(e.pointerId);
          this.#palco.classList.add('arrastando');
        }
        this.#lugar = this.#ancorar(left + dx, top + dy);
        this.#acomodar();
      });
      const soltar = () => {
        fim.abort();
        this.#palco.classList.remove('arrastando');
        if (moveu) this.#acoes.mover(this.#lugar);
      };
      ouvir('pointerup', soltar);
      ouvir('pointercancel', soltar);
    }

    // Guarda a posição a partir dos cantos mais próximos: assim o painel cresce para dentro da tela.
    #ancorar(x, y) {
      const { clientWidth: L, clientHeight: A } = document.documentElement;
      const { offsetWidth: l, offsetHeight: a } = this.hospede;
      const limitar = (v, max) => Math.round(Math.max(MARGEM, Math.min(v, max - MARGEM)));
      x = limitar(x, L - l);
      y = limitar(y, A - a);
      return {
        ...(x + l / 2 < L / 2 ? { left: x } : { right: L - l - x }),
        ...(y + a / 2 < A / 2 ? { top: y } : { bottom: A - a - y }),
      };
    }

    #acomodar() {
      const { clientWidth: L, clientHeight: A } = document.documentElement;
      const { offsetWidth: l, offsetHeight: a, style } = this.hospede;
      if (!l) return;
      const lugar = this.#lugar || { right: 16, bottom: 96 };
      for (const lado of ['left', 'right', 'top', 'bottom']) {
        const sobra = lado === 'left' || lado === 'right' ? L - l : A - a;
        style[lado] = lado in lugar ? `${Math.max(MARGEM, Math.min(lugar[lado], sobra - MARGEM))}px` : 'auto';
      }
    }

    colocar(lugar) {
      this.#lugar = lugar;
      this.#acomodar();
    }

    get raiz() {
      return this.#raiz;
    }

    desenhar(m) {
      // Trocar o botão entre apertar e soltar o mouse faria o clique se perder.
      if (this.#apertado) {
        this.#pendente = m;
        return;
      }
      this.hospede.hidden = m.vista === 'oculto';
      this.#relogio = this.#tela = null;
      const editava = !this.#editor || this.#raiz.activeElement === this.#editor.campo;
      if (m.editandoPasta !== 'digitar') this.#editor = null;
      this.#palco.replaceChildren(m.compacto ? this.#pilula(m) : this.#caixa(m));
      if (this.#editor && editava) this.#editor.campo.focus();
      const anuncio = this.#titulo(m);
      if (this.#anuncio.textContent !== anuncio) this.#anuncio.textContent = anuncio;
      if (m.vista !== 'gravando') this.#niveis = [];
    }

    // Chamado várias vezes por segundo, então mexe só no relógio e no medidor.
    medir(segundos, nivel) {
      if (this.#relogio) this.#relogio.textContent = relogio(segundos);
      this.#disco?.style.setProperty('--nivel', Math.min(1, nivel).toFixed(2)); // o brilho cresce com o som
      this.#niveis.push(nivel);
      if (this.#niveis.length > 60) this.#niveis.shift();
      this.#pintar();
    }

    progredir(valor) {
      const barra = this.#raiz.querySelector('.barra i');
      if (barra) barra.style.transform = `scaleX(${valor})`;
    }

    #pintar() {
      const tela = this.#tela;
      if (!tela?.clientWidth) return;
      const escala = devicePixelRatio || 1;
      const largura = Math.round(tela.clientWidth * escala);
      const altura = Math.round(tela.clientHeight * escala);
      if (tela.width !== largura) Object.assign(tela, { width: largura, height: altura });
      const lapis = tela.getContext('2d');
      lapis.clearRect(0, 0, largura, altura);
      lapis.fillStyle = '#f7f4ef';
      const passo = largura / 60;
      const inicio = 60 - this.#niveis.length;
      this.#niveis.forEach((nivel, i) => {
        const h = Math.max(2 * escala, Math.min(1, nivel) * altura);
        lapis.fillRect((inicio + i) * passo, (altura - h) / 2, Math.max(1, passo * 0.55), h);
      });
    }

    #titulo(m) {
      if (m.vista === 'perguntar') return 'Deseja gravar?';
      if (m.vista === 'armado') return 'Esperando o play';
      if (m.vista === 'gravando') return 'Gravando';
      if (m.vista === 'processando') return 'Preparando o MP3';
      if (m.recarregar) return 'Extensão atualizada';
      if (m.problema) return 'Não deu para gravar';
      return m.gravacoes.length > 1 ? 'Gravações prontas' : 'Gravação pronta';
    }

    #sinal(m) {
      this.#disco = null;
      if (m.vista !== 'armado' && m.vista !== 'gravando') return null;
      const gravando = m.vista === 'gravando';
      this.#disco = criar('i', { className: gravando ? 'disco gira' : 'disco' }, criar('img', { src: this.#logo, alt: '', draggable: false }));
      // Cada desenho cria o disco de novo. A fase faz o giro continuar de onde estava.
      this.#disco.style.setProperty('--fase', `-${performance.now() % 8000}ms`);
      return this.#disco;
    }

    #cronometro() {
      this.#relogio = criar('span', { className: 'tempo' }, '0:00');
      return this.#relogio;
    }

    #pilula(m) {
      return criar(
        'button',
        { className: 'pilula', type: 'button', 'aria-label': `${this.#titulo(m)}. Abrir painel`, clique: () => this.#acoes.compactar(false) },
        this.#sinal(m),
        this.#titulo(m),
        m.vista === 'gravando' && this.#cronometro(),
      );
    }

    #caixa(m) {
      const a = this.#acoes;
      const botao = (texto, clique, className = '') => criar('button', { type: 'button', className, clique }, texto);
      const botaoIcone = (nome, rotulo, clique) =>
        criar('button', { type: 'button', className: 'icone', 'aria-label': rotulo, title: rotulo, clique }, icone(nome));

      const topo = criar(
        'div',
        { className: 'topo' },
        this.#sinal(m),
        criar('h2', {}, this.#titulo(m)),
        m.vista === 'gravando' && this.#cronometro(),
        m.vista !== 'perguntar' && botaoIcone('minimizar', 'Minimizar', () => a.compactar(true)),
        m.vista === 'lista' && botaoIcone('fechar', 'Fechar', a.fechar),
      );

      const corpo = [];
      if (m.vista === 'perguntar') {
        corpo.push(
          criar('p', {}, 'A gravação começa no próximo play e termina quando você pausar.'),
          criar('div', { className: 'botoes' }, botao('Não', a.recusar), botao('Sim', a.armar, 'forte')),
        );
      } else if (m.vista === 'armado') {
        corpo.push(
          criar('p', {}, m.jaTocando
            ? 'A música que já está tocando não entra. A gravação começa no próximo play.'
            : 'Dê play na música que você quer gravar.'),
          criar(
            'div',
            { className: 'botoes' },
            botao('Cancelar', a.cancelar),
            m.jaTocando && botao('Gravar do início', a.gravarDoInicio, 'forte'),
          ),
        );
      } else if (m.vista === 'gravando') {
        this.#tela = criar('canvas', { 'aria-hidden': 'true' });
        corpo.push(
          criar('p', { className: 'faixa corta', title: m.faixa.titulo }, m.faixa.titulo || 'Música sem título'),
          this.#tela,
          criar('p', {}, m.comecouEm > 1
            ? `Começou em ${relogio(m.comecouEm)} da música. Pause para terminar.`
            : 'Pause a música para terminar.'),
          criar(
            'div',
            { className: 'botoes' },
            botao('Descartar', a.descartarAtual),
            m.comecouEm > 1 && botao('Gravar do início', a.gravarDoInicio, 'forte'),
          ),
        );
      } else if (m.vista === 'processando') {
        corpo.push(
          criar('p', { className: 'faixa corta', title: m.faixa.titulo }, m.faixa.titulo || 'Música sem título'),
          criar('div', { className: 'barra' }, criar('i', { style: 'transform: scaleX(0)' })),
        );
      } else if (m.problema) {
        corpo.push(criar('p', {}, m.problema));
      }

      if (['perguntar', 'armado', 'gravando'].includes(m.vista)) {
        const chave = criar('input', { type: 'checkbox', role: 'switch', checked: m.pausarNoFim });
        chave.addEventListener('change', () => a.pausarNoFim(chave.checked));
        corpo.push(criar('label', { className: 'chave' }, criar('span', {}, 'Pausar o Suno quando a música terminar'), chave));
      }
      if (m.gravacoes.length) {
        corpo.push(criar('ul', {}, m.gravacoes.map((g) => this.#gravacao(g, botao, botaoIcone))));
      }
      if (!m.recarregar) {
        corpo.push(
          m.editandoPasta === 'liberar' ? this.#liberarNoBrave(m, botao)
          : m.editandoPasta === 'digitar' ? this.#pastaPorNome(m, botao)
          : criar(
            'div',
            { className: 'destino' },
            icone('pasta'),
            criar('span', { className: 'corta' }, m.pasta.escolhida ? m.pasta.nome : `Downloads › ${m.pasta.nome}`),
            botao('Trocar pasta', a.escolherPasta, 'elo'),
          ),
        );
        if (m.problemaDaPasta && !m.editandoPasta) corpo.push(criar('p', { className: 'aviso erro' }, m.problemaDaPasta));
      }
      if (m.vista === 'lista') {
        corpo.push(
          criar(
            'div',
            { className: 'botoes' },
            m.recarregar
              ? botao('Recarregar página', a.recarregar, 'forte')
              : botao(m.problema ? 'Tentar de novo' : 'Gravar outra', a.armar, m.problema ? 'forte' : ''),
          ),
        );
      }
      return criar('section', { className: 'caixa', 'aria-label': 'Gravador para Suno' }, topo, corpo);
    }

    #liberarNoBrave(m, botao) {
      const a = this.#acoes;
      const forte = (texto) => criar('b', {}, texto);
      return criar(
        'div',
        { className: 'liberar' },
        criar('h3', {}, 'Libere a escolha de pasta no Brave'),
        criar('p', {}, 'O Brave bloqueia a janela que escolhe pastas do PC. É só liberar uma vez:'),
        criar(
          'ol',
          {},
          m.gravacoes.some((g) => g.estado !== 'salva') && criar('li', {}, 'Baixe antes a música que está aqui, porque o Brave vai reiniciar.'),
          criar('li', {}, 'Abra a opção e troque ', forte('Default'), ' por ', forte('Enabled'), '.'),
          criar('li', {}, 'Clique em ', forte('Reiniciar'), ', no rodapé da página.'),
          criar('li', {}, 'Volte aqui e clique em ', forte('Trocar pasta'), '.'),
        ),
        criar('div', { className: 'botoes' }, botao('Cancelar', a.cancelarPasta), botao('Abrir a opção', () => a.abrirAjuste('escolha-de-pasta'), 'forte')),
        criar('p', {}, 'Não quer mexer no Brave? ', botao('Usar uma pasta de Downloads', a.digitarPasta, 'elo')),
      );
    }

    // O formulário é mantido entre um desenho e outro, para não apagar o que a pessoa está digitando.
    #pastaPorNome(m, botao) {
      if (this.#editor) {
        this.#editor.erro.textContent = m.problemaDaPasta || '';
        return this.#editor;
      }
      const a = this.#acoes;
      const erro = criar('div', { className: 'erro', role: 'alert' });
      const campo = criar('input', { type: 'text', value: m.pasta.escolhida ? 'Suno' : m.pasta.nome.replaceAll(' › ', '/'), autocomplete: 'off', spellcheck: false });
      this.#editor = criar(
        'form',
        { className: 'subpasta' },
        criar('label', {}, 'Pasta dentro de Downloads', campo),
        erro,
        criar('div', { className: 'botoes' }, botao('Cancelar', a.cancelarPasta), criar('button', { type: 'submit', className: 'forte' }, 'Usar esta pasta')),
        criar('p', {}, 'O navegador pergunta onde salvar cada música? ', botao('Desligar a pergunta', () => a.abrirAjuste('perguntar-onde-salvar'), 'elo')),
      );
      Object.assign(this.#editor, { campo, erro });
      this.#editor.addEventListener('submit', (e) => {
        e.preventDefault();
        a.guardarSubpasta(campo.value);
      });
      campo.addEventListener('keydown', (e) => e.key === 'Escape' && a.cancelarPasta());
      return this.#editor;
    }

    #gravacao(g, botao, botaoIcone) {
      const a = this.#acoes;
      const rotulo = { pronta: 'Baixar', salvando: 'Salvando…', salva: 'Baixar de novo', erro: 'Tentar de novo' }[g.estado];
      const baixar = botao(rotulo, () => a.baixar(g.id), g.estado === 'salva' ? '' : 'forte');
      baixar.disabled = g.estado === 'salvando';
      baixar.setAttribute('aria-label', `${rotulo}: ${g.titulo}`);
      const avisos = {
        bloqueada: `Foi para ${g.onde}, porque o acesso à pasta ${g.pasta} não foi liberado.`,
        indisponivel: `Foi para ${g.onde}, porque a pasta ${g.pasta} não está acessível.`,
      };
      const rotuloCapa = g.capa ? 'Trocar capa' : 'Adicionar capa';
      const escolherCapa = () => a.escolherCapa(g.id);
      const capa = botao('', escolherCapa, 'capa');
      capa.setAttribute('aria-label', `${rotuloCapa}: ${g.titulo}`);
      capa.title = rotuloCapa;
      if (g.capa) {
        const tela = criar('canvas', { width: g.capa.width, height: g.capa.height });
        tela.getContext('2d').putImageData(g.capa, 0, 0);
        capa.append(tela);
      } else {
        capa.append(icone('imagem'));
      }
      const textoCapa = botao(rotuloCapa, escolherCapa);
      for (const b of [capa, textoCapa]) b.disabled = g.estado === 'salvando';
      return criar(
        'li',
        {},
        criar(
          'div',
          { className: 'linha' },
          capa,
          criar(
            'div',
            {},
            criar('p', { className: 'faixa corta', title: g.titulo }, g.titulo),
            criar('p', { className: 'corta' }, `${relogio(g.duracao)} · ${tamanho(g.bytes)}`),
          ),
          botaoIcone('fechar', `Descartar ${g.titulo}`, () => a.descartar(g.id)),
        ),
        criar('div', { className: 'botoes' }, textoCapa, baixar),
        g.capaRecusada && criar('p', { className: 'aviso erro' }, 'Não consegui abrir essa imagem. Use JPG, PNG ou WebP.'),
        g.estado === 'salva' && criar('p', { className: 'aviso' }, avisos[g.aviso] || `Salva em ${g.onde}`),
        g.estado === 'erro' && criar('p', { className: 'aviso erro' }, `O arquivo não foi salvo. ${g.detalhe}`),
      );
    }
  };
})();
