// Lê o som direto do player do Suno, antes do controle de volume e das caixas de som.
(() => {
  const G = (globalThis.GravadorSuno ??= {});

  G.ehPlayer = (alvo) =>
    alvo instanceof HTMLMediaElement &&
    alvo.id !== 'silent-audio' && // áudio mudo que o Suno toca para destravar o navegador
    (alvo.id === 'active-audio-play' || !document.getElementById('active-audio-play'));

  G.acharPlayer = () =>
    document.getElementById('active-audio-play') ||
    [...document.querySelectorAll('audio')].find(G.ehPlayer) ||
    null;

  G.lerFaixa = () => {
    const PREFIXO = 'Playbar: Title for ';
    const link = document.querySelector(`a[aria-label^="${PREFIXO}"]`);
    const dados = navigator.mediaSession?.metadata;
    return {
      titulo: link?.getAttribute('aria-label').slice(PREFIXO.length).trim() || dados?.title || '',
      artista:
        document.querySelector('a[aria-label^="Playbar: Artist for "]')?.textContent.trim() ||
        dados?.artist ||
        '',
    };
  };

  G.Captura = class {
    #aoReceber;
    #fluxo = null;
    #leitor = null;
    player = null;

    constructor(aoReceber) {
      this.#aoReceber = aoReceber;
    }

    // Precisa vir antes do play: assim o canal já existe quando sai a primeira amostra.
    ligar(player) {
      if (this.player === player && this.#fluxo) return;
      this.desligar();
      this.player = player;
      this.#fluxo = player.captureStream();
      this.#fluxo.addEventListener('addtrack', ({ track }) => this.#ler(track));
      const atual = this.#fluxo.getAudioTracks().filter((t) => t.readyState === 'live').at(-1);
      if (atual) this.#ler(atual);
    }

    desligar() {
      this.#leitor?.cancel().catch(() => {});
      this.#leitor = null;
      this.#fluxo?.getTracks().forEach((t) => t.stop());
      this.#fluxo = null;
      this.player = null;
    }

    // Cada música carregada cria um canal novo, e o antigo pode continuar aberto. Vale o último.
    async #ler(canal) {
      if (canal.kind !== 'audio' || !this.#fluxo) return;
      this.#leitor?.cancel().catch(() => {});
      const processador = new MediaStreamTrackProcessor({ track: canal, maxBufferSize: 8192 });
      const leitor = processador.readable.getReader();
      this.#leitor = leitor;
      try {
        for (;;) {
          const { done, value } = await leitor.read();
          if (done) return;
          if (leitor === this.#leitor) this.#aoReceber(value);
          value.close();
        }
      } catch {
        // canal encerrado pelo navegador no meio da leitura
      }
    }
  };
})();
